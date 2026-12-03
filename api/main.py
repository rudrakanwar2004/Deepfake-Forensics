import json
import hashlib
import asyncio
import time
import threading
import copy

from io import BytesIO
from collections import OrderedDict

from fastapi import (
    FastAPI,
    File,
    Form,
    HTTPException,
    UploadFile,
)

from fastapi.responses import StreamingResponse

from PIL import (
    Image,
    UnidentifiedImageError,
)

from src.inference.model_loader import model_loader
from src.classifier.predict import predict_both_classifiers
from src.localization.predict import predict_localization
from src.face_analysis.predict import predict_facial_regions

from src.identity.identity_matcher import process_identity
from src.identity.web_investigator import investigate_image

from src.explanation.generate import (
    examine_image,
    generate_explanation,
    examine_selected_region,
)

from config import (
    MAX_UPLOAD_MB,
    ENABLE_WEB_INVESTIGATION,
)


# ============================================================
# 1. FASTAPI CONFIGURATION
# ============================================================

app = FastAPI(
    title="VeriSight - Digital Image Forensics API",
    description=(
        "AI-assisted digital image forensics, manipulation analysis, "
        "face detection, celebrity recognition, facial-region analysis, "
        "and contextual verification."
    ),
    version="1.3.0",
)


ALLOWED_IMAGE_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp",
}


# ============================================================
# 2. CONTEXT VERIFICATION CACHE
# ============================================================

CONTEXT_CACHE_TTL = 24 * 60 * 60  # 24 hours
CONTEXT_CACHE_MAX_ITEMS = 100

_context_cache = OrderedDict()
_context_cache_lock = threading.Lock()
_context_key_locks = {}
_context_key_locks_guard = threading.Lock()


def get_context_lock(image_hash: str):
    """
    Get a per-image lock so simultaneous requests for the same
    image do not trigger duplicate Google Cloud Vision requests.
    """

    with _context_key_locks_guard:
        if image_hash not in _context_key_locks:
            _context_key_locks[image_hash] = threading.Lock()

        return _context_key_locks[image_hash]


def get_cached_context(image_hash: str):
    """Return a valid cached result, if one exists."""

    with _context_cache_lock:
        cached = _context_cache.get(image_hash)

        if cached is None:
            return None

        expires_at = cached["expires_at"]

        if time.time() >= expires_at:
            del _context_cache[image_hash]
            return None

        _context_cache.move_to_end(image_hash)

        return copy.deepcopy(cached["result"])


def save_context_cache(image_hash: str, result: dict):
    """Store a successful context-verification result."""

    with _context_cache_lock:
        _context_cache[image_hash] = {
            "result": copy.deepcopy(result),
            "expires_at": time.time() + CONTEXT_CACHE_TTL,
        }

        _context_cache.move_to_end(image_hash)

        while len(_context_cache) > CONTEXT_CACHE_MAX_ITEMS:
            _context_cache.popitem(last=False)


def run_context_verification(
    image_bytes: bytes,
    force_refresh: bool = False,
) -> dict:
    """
    Run Google Cloud Vision only when context verification
    is explicitly requested.

    Successful results are cached by the SHA-256 hash
    of the original uploaded image.
    """

    if not ENABLE_WEB_INVESTIGATION:
        return {
            "status": "disabled",
            "cached": False,
            "message": (
                "Context verification is disabled in the backend configuration."
            ),
        }

    image_hash = hashlib.sha256(image_bytes).hexdigest()

    image_lock = get_context_lock(image_hash)

    # Prevent duplicate cloud requests for the same image.
    with image_lock:

        if not force_refresh:
            cached_result = get_cached_context(image_hash)

            if cached_result is not None:
                cached_result["cached"] = True
                cached_result["image_hash"] = image_hash
                return cached_result

        try:
            result = investigate_image(image_bytes)

            if not isinstance(result, dict):
                raise ValueError(
                    "Invalid Google Cloud Vision response."
                )

            result["cached"] = False
            result["image_hash"] = image_hash

            # Cache successful results only.
            if result.get("status") == "success":
                save_context_cache(
                    image_hash,
                    result,
                )

            return result

        except Exception as exc:
            print(
                f"Context verification failed: {repr(exc)}"
            )

            return {
                "status": "error",
                "cached": False,
                "image_hash": image_hash,
                "provider": "Google Cloud Vision Web Detection",
                "message": (
                    "Context verification could not be completed. "
                    "Please try again later."
                ),
                "summary": {},
                "full_matching_images": [],
                "partial_matching_images": [],
                "matching_pages": [],
                "visually_similar_images": [],
                "web_entities": [],
                "best_guess_labels": [],
            }


# ============================================================
# 3. IMAGE VALIDATION UTILITIES
# ============================================================

async def read_uploaded_image(file: UploadFile):
    """
    Validate and decode an uploaded image.

    Returns:
        image: RGB PIL image
        image_bytes: Original uploaded bytes
    """

    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Only JPG, PNG and WEBP images are supported.",
        )

    max_bytes = MAX_UPLOAD_MB * 1024 * 1024

    image_bytes = await file.read(max_bytes + 1)

    if len(image_bytes) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"Image size exceeds {MAX_UPLOAD_MB} MB.",
        )

    if not image_bytes:
        raise HTTPException(
            status_code=400,
            detail="The uploaded image is empty.",
        )

    try:
        with Image.open(BytesIO(image_bytes)) as uploaded_image:
            uploaded_image.verify()

        with Image.open(BytesIO(image_bytes)) as uploaded_image:
            image = uploaded_image.convert("RGB")

    except (
        UnidentifiedImageError,
        OSError,
        Image.DecompressionBombError,
    ):
        raise HTTPException(
            status_code=400,
            detail="Invalid or corrupted image.",
        )

    return image, image_bytes


# ============================================================
# 4. FORENSIC RESULT UTILITIES
# ============================================================

def prepare_facial_summary(facial_regions: dict) -> dict:
    """Prepare facial segmentation results for the API response."""

    if not isinstance(facial_regions, dict):
        return {}

    return {
        name: {
            "detected": result.get("detected", False),
            "pixel_percentage": result.get("pixel_percentage", 0),
        }
        for name, result in facial_regions.items()
        if isinstance(result, dict)
    }


def prepare_localization_summary(
    localization_results: dict,
) -> dict:
    """Prepare CoCoGlide localization results for the API response."""

    if not isinstance(localization_results, dict):
        raise ValueError("Invalid localization model response.")

    return {
        "manipulation_detected": localization_results.get(
            "manipulation_detected",
            False,
        ),
        "manipulated_percentage": localization_results.get(
            "manipulated_percentage",
            0,
        ),
        "bounding_boxes": localization_results.get(
            "bounding_boxes",
            [],
        ),
    }


def create_analysis_response(
    filename: str,
    image: Image.Image,
    visual_findings: dict,
    classifier_results: dict,
    localization_summary: dict,
    facial_summary: dict,
    identity_results: dict,
    explanation: str,
) -> dict:
    """
    Construct the final normal-analysis response.

    Context verification is deliberately excluded.
    It has its own endpoint and runs only on demand.
    """

    public_information = {}

    if isinstance(identity_results, dict):
        public_figure = identity_results.get(
            "public_figure",
            {},
        )

        if isinstance(public_figure, dict):
            public_information = public_figure.get(
                "information",
                {},
            )

    return {
        "filename": filename,

        "image_dimensions": {
            "width": image.width,
            "height": image.height,
        },

        "image_type": visual_findings,

        "classifiers": classifier_results,

        "localization": localization_summary,

        "facial_regions": facial_summary,

        "identity": identity_results,

        "people": identity_results.get("people", []),

        "celebrities": identity_results.get("celebrities", []),

        "context": public_information,

        "explanation": {
            "provider": "ollama",
            "status": "success",
            "text": explanation,
        },
    }


# ============================================================
# 5. ROOT AND HEALTH ENDPOINTS
# ============================================================

@app.get("/")
def root():
    return {
        "message": "VeriSight API is running.",
        "docs": "/docs",
    }


@app.get("/health")
def health():
    return {
        "status": "ok",
        "explanation_provider": "ollama",
        "models_loaded": model_loader.get_status(),
        "identity_module": "available",
        "context_verification": (
            "enabled"
            if ENABLE_WEB_INVESTIGATION
            else "disabled"
        ),
    }


# ============================================================
# 6. UPLOAD VALIDATION ENDPOINT
# ============================================================

@app.post("/upload-check")
async def upload_check(
    file: UploadFile = File(...),
):
    """Validate an uploaded image without running detection."""

    image, image_bytes = await read_uploaded_image(file)

    return {
        "valid": True,
        "filename": file.filename,
        "format": file.content_type,
        "width": image.width,
        "height": image.height,
        "size_bytes": len(image_bytes),
        "sha256": hashlib.sha256(
            image_bytes
        ).hexdigest(),
    }


# ============================================================
# 7. NORMAL IMAGE ANALYSIS
# ============================================================

@app.post("/analyze")
async def analyze_image(
    file: UploadFile = File(...),
):
    """
    Perform normal VeriSight forensic analysis.
    Google Cloud Vision is NOT called here.

    Pipeline:
        1. Vision examination.
        2. CIFAKE and StyleGAN classification.
        3. CoCoGlide manipulation localization.
        4. Facial-region analysis.
        5. Face detection and celebrity recognition.
        6. Final Ollama explanation.
    """

    image, image_bytes = await read_uploaded_image(file)

    try:
        # ----------------------------------------------------
        # STAGE 1: VISION EXAMINATION
        # ----------------------------------------------------
        print("Stage 1: Starting visual examination...")

        visual_findings = await asyncio.to_thread(
            examine_image,
            image,
        )

        print("Stage 1: Visual examination completed.")

        # ----------------------------------------------------
        # STAGE 2: FORENSIC CLASSIFIERS
        # ----------------------------------------------------
        print("Stage 2: Running CIFAKE and StyleGAN...")

        classifier_results = await asyncio.to_thread(
            predict_both_classifiers,
            image,
        )

        print("Stage 2: Classification completed.")

        # ----------------------------------------------------
        # STAGE 3: MANIPULATION LOCALIZATION
        # ----------------------------------------------------
        print("Stage 3: Running CoCoGlide localization...")

        localization_results = await asyncio.to_thread(
            predict_localization,
            image,
        )

        localization_summary = prepare_localization_summary(
            localization_results,
        )

        print("Stage 3: Localization completed.")

        # ----------------------------------------------------
        # STAGE 4: FACIAL REGION ANALYSIS
        # ----------------------------------------------------
        print("Stage 4: Running facial region analysis...")

        facial_regions = await asyncio.to_thread(
            predict_facial_regions,
            image,
        )

        facial_summary = prepare_facial_summary(
            facial_regions,
        )

        print("Stage 4: Facial analysis completed.")

        # ----------------------------------------------------
        # STAGE 5: FACE DETECTION & CELEBRITY RECOGNITION
        # ----------------------------------------------------
        print("Stage 5: Running face detection and celebrity recognition...")

        identity_results = await asyncio.to_thread(
            process_identity,
            image,
        )

        print("Stage 5: Face detection and celebrity recognition completed.")

        # ----------------------------------------------------
        # STAGE 6: FINAL EXPLANATION
        # ----------------------------------------------------
        print("Stage 6: Generating forensic explanation...")

        explanation = await asyncio.to_thread(
            generate_explanation,
            visual_findings=visual_findings,
            scores=classifier_results,
            boxes=localization_summary,
            facial_regions=facial_summary,
            identity=identity_results,
            context=None,
            robustness=None,
            image=image,
        )

        print("Stage 6: Explanation completed.")

        # ----------------------------------------------------
        # FINAL RESPONSE
        # ----------------------------------------------------
        return create_analysis_response(
            filename=file.filename,
            image=image,
            visual_findings=visual_findings,
            classifier_results=classifier_results,
            localization_summary=localization_summary,
            facial_summary=facial_summary,
            identity_results=identity_results,
            explanation=explanation,
        )

    except HTTPException:
        raise
    except Exception as exc:
        print(f"Analysis failed: {repr(exc)}")
        raise HTTPException(
            status_code=500,
            detail=f"Image analysis failed: {str(exc)}",
        ) from exc


# ============================================================
# 8. STREAMING IMAGE ANALYSIS
# ============================================================

@app.post("/analyze-stream")
async def analyze_image_stream(
    file: UploadFile = File(...),
):
    """
    Perform normal forensic analysis with Server-Sent Events.
    Google Cloud Vision is NOT called here.
    """

    image, image_bytes = await read_uploaded_image(file)

    async def event_stream():
        def send_event(data: dict):
            return (
                f"data: {json.dumps(data, ensure_ascii=False, default=str)}"
                "\n\n"
            )

        try:
            # ------------------------------------------------
            # STAGE 1: VISION EXAMINATION
            # ------------------------------------------------
            yield send_event({
                "stage": 1,
                "status": "running",
                "message": "Examining the original image",
            })

            visual_findings = await asyncio.to_thread(
                examine_image,
                image,
            )

            yield send_event({
                "stage": 1,
                "status": "completed",
                "message": "Visual examination completed",
            })

            # ------------------------------------------------
            # STAGE 2: CLASSIFIERS
            # ------------------------------------------------
            yield send_event({
                "stage": 2,
                "status": "running",
                "message": "Running CIFAKE and StyleGAN classifiers",
            })

            classifier_results = await asyncio.to_thread(
                predict_both_classifiers,
                image,
            )

            yield send_event({
                "stage": 2,
                "status": "completed",
                "message": "AI classification completed",
            })

            # ------------------------------------------------
            # STAGE 3: LOCALIZATION
            # ------------------------------------------------
            yield send_event({
                "stage": 3,
                "status": "running",
                "message": "Inspecting potential manipulation regions",
            })

            localization_results = await asyncio.to_thread(
                predict_localization,
                image,
            )

            localization_summary = prepare_localization_summary(
                localization_results,
            )

            yield send_event({
                "stage": 3,
                "status": "completed",
                "message": "Manipulation inspection completed",
            })

            # ------------------------------------------------
            # STAGE 4: FACIAL ANALYSIS
            # ------------------------------------------------
            yield send_event({
                "stage": 4,
                "status": "running",
                "message": "Analysing facial regions",
            })

            facial_regions = await asyncio.to_thread(
                predict_facial_regions,
                image,
            )

            facial_summary = prepare_facial_summary(
                facial_regions,
            )

            yield send_event({
                "stage": 4,
                "status": "completed",
                "message": "Facial region analysis completed",
            })

            # ------------------------------------------------
            # STAGE 5: FACE DETECTION & CELEBRITY RECOGNITION
            # ------------------------------------------------
            yield send_event({
                "stage": 5,
                "status": "running",
                "message": "Detecting faces and recognizing celebrities",
            })

            identity_results = await asyncio.to_thread(
                process_identity,
                image,
            )

            summary = identity_results.get("summary", {})

            yield send_event({
                "stage": 5,
                "status": "completed",
                "message": "Face detection and celebrity recognition completed",
                "face_count": summary.get(
                    "face_count",
                    0,
                ),
                "celebrity_count": summary.get(
                    "celebrity_count",
                    0,
                ),
            })

            # ------------------------------------------------
            # STAGE 6: FINAL EXPLANATION
            # ------------------------------------------------
            yield send_event({
                "stage": 6,
                "status": "running",
                "message": "Generating final forensic explanation",
            })

            explanation = await asyncio.to_thread(
                generate_explanation,
                visual_findings=visual_findings,
                scores=classifier_results,
                boxes=localization_summary,
                facial_regions=facial_summary,
                identity=identity_results,
                context=None,
                robustness=None,
                image=image,
            )

            yield send_event({
                "stage": 6,
                "status": "completed",
                "message": "Forensic report generated",
            })

            # ------------------------------------------------
            # FINAL RESULT
            # ------------------------------------------------
            final_result = create_analysis_response(
                filename=file.filename,
                image=image,
                visual_findings=visual_findings,
                classifier_results=classifier_results,
                localization_summary=localization_summary,
                facial_summary=facial_summary,
                identity_results=identity_results,
                explanation=explanation,
            )

            yield send_event({
                "status": "complete",
                "result": final_result,
            })

        except Exception as exc:
            print(
                f"Streaming analysis failed: {repr(exc)}"
            )

            yield send_event({
                "status": "error",
                "message": str(exc),
            })

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


# ============================================================
# 9. ON-DEMAND CONTEXT VERIFICATION
# ============================================================

@app.post("/verify-context")
async def verify_context(
    file: UploadFile = File(...),
    force_refresh: bool = Form(False),
):
    """
    Run Google Cloud Vision Web Detection only when the
    frontend explicitly requests context verification.

    The original uploaded image is used for web detection.

    Successful results are cached for 24 hours using
    the SHA-256 hash of the original image.
    """

    if not ENABLE_WEB_INVESTIGATION:
        raise HTTPException(
            status_code=503,
            detail=(
                "Context verification is disabled. "
                "Enable ENABLE_WEB_INVESTIGATION in .env."
            ),
        )

    image, image_bytes = await read_uploaded_image(file)

    print(
        "Context verification requested. "
        f"Force refresh: {force_refresh}"
    )

    result = await asyncio.to_thread(
        run_context_verification,
        image_bytes,
        force_refresh,
    )

    if result.get("status") == "error":
        raise HTTPException(
            status_code=502,
            detail=result.get(
                "message",
                "Context verification failed.",
            ),
        )

    return result


# ============================================================
# 10. SELECTED REGION EXAMINATION
# ============================================================

@app.post("/analyze-region")
async def analyze_selected_region(
    file: UploadFile = File(...),
    x: int = Form(...),
    y: int = Form(...),
    width: int = Form(...),
    height: int = Form(...),
    localization_score: float = Form(...),
    priority: str = Form(...),
    priority_number: int = Form(...),
):
    """
    Examine a selected CoCoGlide localization region
    using the original image and its cropped region.
    """

    image, image_bytes = await read_uploaded_image(file)

    # --------------------------------------------------------
    # Validate bounding box.
    # --------------------------------------------------------
    if (
        x < 0
        or y < 0
        or width <= 0
        or height <= 0
        or x + width > image.width
        or y + height > image.height
    ):
        raise HTTPException(
            status_code=400,
            detail="Invalid bounding-box coordinates.",
        )

    # --------------------------------------------------------
    # Validate localization score.
    # --------------------------------------------------------
    if not 0 <= localization_score <= 1:
        raise HTTPException(
            status_code=400,
            detail="Invalid localization score.",
        )

    # --------------------------------------------------------
    # Validate priority.
    # --------------------------------------------------------
    if priority not in {
        "High",
        "Medium",
        "Low",
    }:
        raise HTTPException(
            status_code=400,
            detail="Invalid priority.",
        )

    if priority_number < 1:
        raise HTTPException(
            status_code=400,
            detail="Invalid region number.",
        )

    try:
        region = {
            "x": x,
            "y": y,
            "width": width,
            "height": height,
        }

        explanation = await asyncio.to_thread(
            examine_selected_region,
            image,
            region,
            localization_score,
            priority,
            priority_number,
        )

        return {
            "region_number": priority_number,
            "localization_score": localization_score,
            "priority": priority,
            "explanation": explanation,
        }

    except Exception as exc:
        print(
            f"Region examination failed: {repr(exc)}"
        )

        raise HTTPException(
            status_code=500,
            detail=f"Region examination failed: {str(exc)}",
        ) from exc
    
# import json
# import hashlib
# import asyncio
# import time
# import threading
# import copy

# from io import BytesIO
# from collections import OrderedDict

# from fastapi import (
#     FastAPI,
#     File,
#     Form,
#     HTTPException,
#     UploadFile,
# )

# from fastapi.responses import StreamingResponse

# from PIL import (
#     Image,
#     UnidentifiedImageError,
# )

# from src.inference.model_loader import model_loader
# from src.classifier.predict import predict_both_classifiers
# from src.localization.predict import predict_localization
# from src.face_analysis.predict import predict_facial_regions

# from src.identity.identity_matcher import process_identity
# from src.identity.web_investigator import investigate_image

# from src.explanation.generate import (
#     examine_image,
#     generate_explanation,
#     examine_selected_region,
# )

# from config import (
#     MAX_UPLOAD_MB,
#     ENABLE_WEB_INVESTIGATION,
# )


# # ============================================================
# # 1. FASTAPI CONFIGURATION
# # ============================================================

# app = FastAPI(
#     title="VeriSight - Digital Image Forensics API",
#     description=(
#         "AI-assisted digital image forensics, manipulation analysis, "
#         "face detection, facial-region analysis, and contextual verification."
#     ),
#     version="1.3.0",
# )


# ALLOWED_IMAGE_TYPES = {
#     "image/jpeg",
#     "image/png",
#     "image/webp",
# }


# # ============================================================
# # 2. CONTEXT VERIFICATION CACHE
# # ============================================================

# CONTEXT_CACHE_TTL = 24 * 60 * 60  # 24 hours
# CONTEXT_CACHE_MAX_ITEMS = 100

# _context_cache = OrderedDict()
# _context_cache_lock = threading.Lock()
# _context_key_locks = {}
# _context_key_locks_guard = threading.Lock()


# def get_context_lock(image_hash: str):
#     """
#     Get a per-image lock so simultaneous requests for the same
#     image do not trigger duplicate Google Cloud Vision requests.
#     """

#     with _context_key_locks_guard:
#         if image_hash not in _context_key_locks:
#             _context_key_locks[image_hash] = threading.Lock()

#         return _context_key_locks[image_hash]


# def get_cached_context(image_hash: str):
#     """Return a valid cached result, if one exists."""

#     with _context_cache_lock:
#         cached = _context_cache.get(image_hash)

#         if cached is None:
#             return None

#         expires_at = cached["expires_at"]

#         if time.time() >= expires_at:
#             del _context_cache[image_hash]
#             return None

#         _context_cache.move_to_end(image_hash)

#         return copy.deepcopy(cached["result"])


# def save_context_cache(image_hash: str, result: dict):
#     """Store a successful context-verification result."""

#     with _context_cache_lock:
#         _context_cache[image_hash] = {
#             "result": copy.deepcopy(result),
#             "expires_at": time.time() + CONTEXT_CACHE_TTL,
#         }

#         _context_cache.move_to_end(image_hash)

#         while len(_context_cache) > CONTEXT_CACHE_MAX_ITEMS:
#             _context_cache.popitem(last=False)


# def run_context_verification(
#     image_bytes: bytes,
#     force_refresh: bool = False,
# ) -> dict:
#     """
#     Run Google Cloud Vision only when context verification
#     is explicitly requested.

#     Successful results are cached by the SHA-256 hash
#     of the original uploaded image.
#     """

#     if not ENABLE_WEB_INVESTIGATION:
#         return {
#             "status": "disabled",
#             "cached": False,
#             "message": (
#                 "Context verification is disabled in the backend configuration."
#             ),
#         }

#     image_hash = hashlib.sha256(image_bytes).hexdigest()

#     image_lock = get_context_lock(image_hash)

#     # Prevent duplicate cloud requests for the same image.
#     with image_lock:

#         if not force_refresh:
#             cached_result = get_cached_context(image_hash)

#             if cached_result is not None:
#                 cached_result["cached"] = True
#                 cached_result["image_hash"] = image_hash
#                 return cached_result

#         try:
#             result = investigate_image(image_bytes)

#             if not isinstance(result, dict):
#                 raise ValueError(
#                     "Invalid Google Cloud Vision response."
#                 )

#             result["cached"] = False
#             result["image_hash"] = image_hash

#             # Cache successful results only.
#             if result.get("status") == "success":
#                 save_context_cache(
#                     image_hash,
#                     result,
#                 )

#             return result

#         except Exception as exc:
#             print(
#                 f"Context verification failed: {repr(exc)}"
#             )

#             return {
#                 "status": "error",
#                 "cached": False,
#                 "image_hash": image_hash,
#                 "provider": "Google Cloud Vision Web Detection",
#                 "message": (
#                     "Context verification could not be completed. "
#                     "Please try again later."
#                 ),
#                 "summary": {},
#                 "full_matching_images": [],
#                 "partial_matching_images": [],
#                 "matching_pages": [],
#                 "visually_similar_images": [],
#                 "web_entities": [],
#                 "best_guess_labels": [],
#             }


# # ============================================================
# # 3. IMAGE VALIDATION UTILITIES
# # ============================================================

# async def read_uploaded_image(file: UploadFile):
#     """
#     Validate and decode an uploaded image.

#     Returns:
#         image: RGB PIL image
#         image_bytes: Original uploaded bytes
#     """

#     if file.content_type not in ALLOWED_IMAGE_TYPES:
#         raise HTTPException(
#             status_code=400,
#             detail="Only JPG, PNG and WEBP images are supported.",
#         )

#     max_bytes = MAX_UPLOAD_MB * 1024 * 1024

#     image_bytes = await file.read(max_bytes + 1)

#     if len(image_bytes) > max_bytes:
#         raise HTTPException(
#             status_code=413,
#             detail=f"Image size exceeds {MAX_UPLOAD_MB} MB.",
#         )

#     if not image_bytes:
#         raise HTTPException(
#             status_code=400,
#             detail="The uploaded image is empty.",
#         )

#     try:
#         with Image.open(BytesIO(image_bytes)) as uploaded_image:
#             uploaded_image.verify()

#         with Image.open(BytesIO(image_bytes)) as uploaded_image:
#             image = uploaded_image.convert("RGB")

#     except (
#         UnidentifiedImageError,
#         OSError,
#         Image.DecompressionBombError,
#     ):
#         raise HTTPException(
#             status_code=400,
#             detail="Invalid or corrupted image.",
#         )

#     return image, image_bytes


# # ============================================================
# # 4. FORENSIC RESULT UTILITIES
# # ============================================================

# def prepare_facial_summary(facial_regions: dict) -> dict:
#     """Prepare facial segmentation results for the API response."""

#     if not isinstance(facial_regions, dict):
#         return {}

#     return {
#         name: {
#             "detected": result.get("detected", False),
#             "pixel_percentage": result.get("pixel_percentage", 0),
#         }
#         for name, result in facial_regions.items()
#         if isinstance(result, dict)
#     }


# def prepare_localization_summary(
#     localization_results: dict,
# ) -> dict:
#     """Prepare CoCoGlide localization results for the API response."""

#     if not isinstance(localization_results, dict):
#         raise ValueError("Invalid localization model response.")

#     return {
#         "manipulation_detected": localization_results.get(
#             "manipulation_detected",
#             False,
#         ),
#         "manipulated_percentage": localization_results.get(
#             "manipulated_percentage",
#             0,
#         ),
#         "bounding_boxes": localization_results.get(
#             "bounding_boxes",
#             [],
#         ),
#     }


# def create_analysis_response(
#     filename: str,
#     image: Image.Image,
#     visual_findings: dict,
#     classifier_results: dict,
#     localization_summary: dict,
#     facial_summary: dict,
#     identity_results: dict,
#     explanation: str,
# ) -> dict:
#     """
#     Construct the final normal-analysis response.

#     Context verification is deliberately excluded.
#     It has its own endpoint and runs only on demand.
#     """

#     public_information = {}

#     if isinstance(identity_results, dict):
#         public_figure = identity_results.get(
#             "public_figure",
#             {},
#         )

#         if isinstance(public_figure, dict):
#             public_information = public_figure.get(
#                 "information",
#                 {},
#             )

#     return {
#         "filename": filename,

#         "image_dimensions": {
#             "width": image.width,
#             "height": image.height,
#         },

#         "image_type": visual_findings,

#         "classifiers": classifier_results,

#         "localization": localization_summary,

#         "facial_regions": facial_summary,

#         "identity": identity_results,

#         "people": identity_results.get("people", []),

#         "context": public_information,

#         "explanation": {
#             "provider": "ollama",
#             "status": "success",
#             "text": explanation,
#         },
#     }


# # ============================================================
# # 5. ROOT AND HEALTH ENDPOINTS
# # ============================================================

# @app.get("/")
# def root():
#     return {
#         "message": "VeriSight API is running.",
#         "docs": "/docs",
#     }


# @app.get("/health")
# def health():
#     return {
#         "status": "ok",
#         "explanation_provider": "ollama",
#         "models_loaded": model_loader.get_status(),
#         "identity_module": "available",
#         "context_verification": (
#             "enabled"
#             if ENABLE_WEB_INVESTIGATION
#             else "disabled"
#         ),
#     }


# # ============================================================
# # 6. UPLOAD VALIDATION ENDPOINT
# # ============================================================

# @app.post("/upload-check")
# async def upload_check(
#     file: UploadFile = File(...),
# ):
#     """Validate an uploaded image without running detection."""

#     image, image_bytes = await read_uploaded_image(file)

#     return {
#         "valid": True,
#         "filename": file.filename,
#         "format": file.content_type,
#         "width": image.width,
#         "height": image.height,
#         "size_bytes": len(image_bytes),
#         "sha256": hashlib.sha256(
#             image_bytes
#         ).hexdigest(),
#     }


# # ============================================================
# # 7. NORMAL IMAGE ANALYSIS
# # ============================================================

# @app.post("/analyze")
# async def analyze_image(
#     file: UploadFile = File(...),
# ):
#     """
#     Perform normal VeriSight forensic analysis.

#     Google Cloud Vision is NOT called here.

#     Pipeline:

#     1. Vision examination.
#     2. CIFAKE and StyleGAN classification.
#     3. CoCoGlide manipulation localization.
#     4. Facial-region analysis.
#     5. Face detection.
#     6. Final Ollama explanation.
#     """

#     image, image_bytes = await read_uploaded_image(file)

#     try:

#         # ----------------------------------------------------
#         # STAGE 1: VISION EXAMINATION
#         # ----------------------------------------------------

#         print("Stage 1: Starting visual examination...")

#         visual_findings = await asyncio.to_thread(
#             examine_image,
#             image,
#         )

#         print("Stage 1: Visual examination completed.")

#         # ----------------------------------------------------
#         # STAGE 2: FORENSIC CLASSIFIERS
#         # ----------------------------------------------------

#         print("Stage 2: Running CIFAKE and StyleGAN...")

#         classifier_results = await asyncio.to_thread(
#             predict_both_classifiers,
#             image,
#         )

#         print("Stage 2: Classification completed.")

#         # ----------------------------------------------------
#         # STAGE 3: MANIPULATION LOCALIZATION
#         # ----------------------------------------------------

#         print("Stage 3: Running CoCoGlide localization...")

#         localization_results = await asyncio.to_thread(
#             predict_localization,
#             image,
#         )

#         localization_summary = prepare_localization_summary(
#             localization_results,
#         )

#         print("Stage 3: Localization completed.")

#         # ----------------------------------------------------
#         # STAGE 4: FACIAL REGION ANALYSIS
#         # ----------------------------------------------------

#         print("Stage 4: Running facial region analysis...")

#         facial_regions = await asyncio.to_thread(
#             predict_facial_regions,
#             image,
#         )

#         facial_summary = prepare_facial_summary(
#             facial_regions,
#         )

#         print("Stage 4: Facial analysis completed.")

#         # ----------------------------------------------------
#         # STAGE 5: FACE DETECTION
#         # ----------------------------------------------------

#         print("Stage 5: Running face detection...")

#         # No manually entered public figure name.
#         # This preserves face detection without requesting
#         # a name or performing face identity matching.
#         identity_results = await asyncio.to_thread(
#             process_identity,
#             image,
#         )

#         print("Stage 5: Face detection completed.")

#         # ----------------------------------------------------
#         # STAGE 6: FINAL EXPLANATION
#         # ----------------------------------------------------

#         print("Stage 6: Generating forensic explanation...")

#         explanation = await asyncio.to_thread(
#             generate_explanation,

#             visual_findings=visual_findings,

#             scores=classifier_results,

#             boxes=localization_summary,

#             facial_regions=facial_summary,

#             identity=identity_results,

#             context=None,

#             robustness=None,
#         )

#         print("Stage 6: Explanation completed.")

#         # ----------------------------------------------------
#         # FINAL RESPONSE
#         # ----------------------------------------------------

#         return create_analysis_response(
#             filename=file.filename,
#             image=image,
#             visual_findings=visual_findings,
#             classifier_results=classifier_results,
#             localization_summary=localization_summary,
#             facial_summary=facial_summary,
#             identity_results=identity_results,
#             explanation=explanation,
#         )

#     except HTTPException:
#         raise

#     except Exception as exc:

#         print(f"Analysis failed: {repr(exc)}")

#         raise HTTPException(
#             status_code=500,
#             detail=f"Image analysis failed: {str(exc)}",
#         ) from exc


# # ============================================================
# # 8. STREAMING IMAGE ANALYSIS
# # ============================================================

# @app.post("/analyze-stream")
# async def analyze_image_stream(
#     file: UploadFile = File(...),
# ):
#     """
#     Perform normal forensic analysis with Server-Sent Events.

#     Google Cloud Vision is NOT called here.
#     """

#     image, image_bytes = await read_uploaded_image(file)

#     async def event_stream():

#         def send_event(data: dict):
#             return (
#                 f"data: {json.dumps(data, ensure_ascii=False, default=str)}"
#                 "\n\n"
#             )

#         try:

#             # ------------------------------------------------
#             # STAGE 1: VISION EXAMINATION
#             # ------------------------------------------------

#             yield send_event({
#                 "stage": 1,
#                 "status": "running",
#                 "message": "Examining the original image",
#             })

#             visual_findings = await asyncio.to_thread(
#                 examine_image,
#                 image,
#             )

#             yield send_event({
#                 "stage": 1,
#                 "status": "completed",
#                 "message": "Visual examination completed",
#             })

#             # ------------------------------------------------
#             # STAGE 2: CLASSIFIERS
#             # ------------------------------------------------

#             yield send_event({
#                 "stage": 2,
#                 "status": "running",
#                 "message": "Running CIFAKE and StyleGAN classifiers",
#             })

#             classifier_results = await asyncio.to_thread(
#                 predict_both_classifiers,
#                 image,
#             )

#             yield send_event({
#                 "stage": 2,
#                 "status": "completed",
#                 "message": "AI classification completed",
#             })

#             # ------------------------------------------------
#             # STAGE 3: LOCALIZATION
#             # ------------------------------------------------

#             yield send_event({
#                 "stage": 3,
#                 "status": "running",
#                 "message": "Inspecting potential manipulation regions",
#             })

#             localization_results = await asyncio.to_thread(
#                 predict_localization,
#                 image,
#             )

#             localization_summary = prepare_localization_summary(
#                 localization_results,
#             )

#             yield send_event({
#                 "stage": 3,
#                 "status": "completed",
#                 "message": "Manipulation inspection completed",
#             })

#             # ------------------------------------------------
#             # STAGE 4: FACIAL ANALYSIS
#             # ------------------------------------------------

#             yield send_event({
#                 "stage": 4,
#                 "status": "running",
#                 "message": "Analysing facial regions",
#             })

#             facial_regions = await asyncio.to_thread(
#                 predict_facial_regions,
#                 image,
#             )

#             facial_summary = prepare_facial_summary(
#                 facial_regions,
#             )

#             yield send_event({
#                 "stage": 4,
#                 "status": "completed",
#                 "message": "Facial region analysis completed",
#             })

#             # ------------------------------------------------
#             # STAGE 5: FACE DETECTION
#             # ------------------------------------------------

#             yield send_event({
#                 "stage": 5,
#                 "status": "running",
#                 "message": "Detecting faces in the image",
#             })

#             identity_results = await asyncio.to_thread(
#                 process_identity,
#                 image,
#             )

#             yield send_event({
#                 "stage": 5,
#                 "status": "completed",
#                 "message": "Face detection completed",
#                 "face_count": identity_results.get(
#                     "summary",
#                     {},
#                 ).get(
#                     "face_count",
#                     0,
#                 ),
#             })

#             # ------------------------------------------------
#             # STAGE 6: FINAL EXPLANATION
#             # ------------------------------------------------

#             yield send_event({
#                 "stage": 6,
#                 "status": "running",
#                 "message": "Generating final forensic explanation",
#             })

#             explanation = await asyncio.to_thread(
#                 generate_explanation,

#                 visual_findings=visual_findings,

#                 scores=classifier_results,

#                 boxes=localization_summary,

#                 facial_regions=facial_summary,

#                 identity=identity_results,

#                 context=None,

#                 robustness=None,
#             )

#             yield send_event({
#                 "stage": 6,
#                 "status": "completed",
#                 "message": "Forensic report generated",
#             })

#             # ------------------------------------------------
#             # FINAL RESULT
#             # ------------------------------------------------

#             final_result = create_analysis_response(
#                 filename=file.filename,
#                 image=image,
#                 visual_findings=visual_findings,
#                 classifier_results=classifier_results,
#                 localization_summary=localization_summary,
#                 facial_summary=facial_summary,
#                 identity_results=identity_results,
#                 explanation=explanation,
#             )

#             yield send_event({
#                 "status": "complete",
#                 "result": final_result,
#             })

#         except Exception as exc:

#             print(
#                 f"Streaming analysis failed: {repr(exc)}"
#             )

#             yield send_event({
#                 "status": "error",
#                 "message": str(exc),
#             })

#     return StreamingResponse(
#         event_stream(),
#         media_type="text/event-stream",
#         headers={
#             "Cache-Control": "no-cache",
#             "X-Accel-Buffering": "no",
#         },
#     )


# # ============================================================
# # 9. ON-DEMAND CONTEXT VERIFICATION
# # ============================================================

# @app.post("/verify-context")
# async def verify_context(
#     file: UploadFile = File(...),
#     force_refresh: bool = Form(False),
# ):
#     """
#     Run Google Cloud Vision Web Detection only when the
#     frontend explicitly requests context verification.

#     The original uploaded image is used for web detection.

#     Successful results are cached for 24 hours using
#     the SHA-256 hash of the original image.
#     """

#     if not ENABLE_WEB_INVESTIGATION:
#         raise HTTPException(
#             status_code=503,
#             detail=(
#                 "Context verification is disabled. "
#                 "Enable ENABLE_WEB_INVESTIGATION in .env."
#             ),
#         )

#     image, image_bytes = await read_uploaded_image(file)

#     print(
#         "Context verification requested. "
#         f"Force refresh: {force_refresh}"
#     )

#     result = await asyncio.to_thread(
#         run_context_verification,
#         image_bytes,
#         force_refresh,
#     )

#     if result.get("status") == "error":
#         raise HTTPException(
#             status_code=502,
#             detail=result.get(
#                 "message",
#                 "Context verification failed.",
#             ),
#         )

#     return result


# # ============================================================
# # 10. SELECTED REGION EXAMINATION
# # ============================================================

# @app.post("/analyze-region")
# async def analyze_selected_region(
#     file: UploadFile = File(...),
#     x: int = Form(...),
#     y: int = Form(...),
#     width: int = Form(...),
#     height: int = Form(...),
#     localization_score: float = Form(...),
#     priority: str = Form(...),
#     priority_number: int = Form(...),
# ):
#     """
#     Examine a selected CoCoGlide localization region
#     using the original image and its cropped region.
#     """

#     image, image_bytes = await read_uploaded_image(file)

#     # --------------------------------------------------------
#     # Validate bounding box.
#     # --------------------------------------------------------

#     if (
#         x < 0
#         or y < 0
#         or width <= 0
#         or height <= 0
#         or x + width > image.width
#         or y + height > image.height
#     ):
#         raise HTTPException(
#             status_code=400,
#             detail="Invalid bounding-box coordinates.",
#         )

#     # --------------------------------------------------------
#     # Validate localization score.
#     # --------------------------------------------------------

#     if not 0 <= localization_score <= 1:
#         raise HTTPException(
#             status_code=400,
#             detail="Invalid localization score.",
#         )

#     # --------------------------------------------------------
#     # Validate priority.
#     # --------------------------------------------------------

#     if priority not in {
#         "High",
#         "Medium",
#         "Low",
#     }:
#         raise HTTPException(
#             status_code=400,
#             detail="Invalid priority.",
#         )

#     if priority_number < 1:
#         raise HTTPException(
#             status_code=400,
#             detail="Invalid region number.",
#         )

#     try:

#         region = {
#             "x": x,
#             "y": y,
#             "width": width,
#             "height": height,
#         }

#         explanation = await asyncio.to_thread(
#             examine_selected_region,
#             image,
#             region,
#             localization_score,
#             priority,
#             priority_number,
#         )

#         return {
#             "region_number": priority_number,
#             "localization_score": localization_score,
#             "priority": priority,
#             "explanation": explanation,
#         }

#     except Exception as exc:

#         print(
#             f"Region examination failed: {repr(exc)}"
#         )

#         raise HTTPException(
#             status_code=500,
#             detail=f"Region examination failed: {str(exc)}",
#         ) from exc
