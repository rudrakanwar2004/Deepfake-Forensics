
from fastapi import FastAPI, File, HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError
from io import BytesIO
import hashlib
from src.inference.model_loader import model_loader
from src.classifier.predict import predict_both_classifiers
from src.localization.predict import predict_localization
from src.face_analysis.predict import predict_facial_regions
from config import MAX_UPLOAD_MB
from src.explanation.generate import generate_explanation

app = FastAPI(
    title="Deepfake Detection & Visual Forensics API",
    description="Image validation and local Ollama explanation service",
    version="1.0.0",
)



@app.get("/")
def root():
    return {
        "message": "Deepfake Forensics API is running",
        "docs": "/docs",
    }


@app.get("/health")
def health():
    return {
        "status": "ok",
        "explanation_provider": "ollama",
        "models_loaded": model_loader.get_status(),
    }


@app.get("/ollama-test")
def ollama_test():
    """Check whether Ollama can generate a response."""
    try:
        explanation = generate_explanation(
            scores={"real": 0.5, "fake": 0.5},
            boxes=[],
            identity=None,
            context=None,
        )

        return {
            "success": True,
            "provider": "ollama",
            "message": "Local model generated a response",
            "test_explanation": explanation,
        }

    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Ollama is unavailable: {exc}",
        )


@app.post("/upload-check")
async def upload_check(file: UploadFile = File(...)):
    """Validate an uploaded image without running detection."""
    allowed_types = {
        "image/jpeg",
        "image/png",
        "image/webp",
    }

    if file.content_type not in allowed_types:
        raise HTTPException(
            status_code=415,
            detail="Upload a JPG, PNG, or WEBP image.",
        )

    max_bytes = MAX_UPLOAD_MB * 1024 * 1024
    content = await file.read(max_bytes + 1)

    if len(content) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"Image exceeds the {MAX_UPLOAD_MB} MB limit.",
        )

    try:
        with Image.open(BytesIO(content)) as image:
            image.verify()

        with Image.open(BytesIO(content)) as image:
            width, height = image.size
            image_format = image.format

    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is not a valid supported image.",
        )

    return {
        "valid": True,
        "filename": file.filename,
        "format": image_format,
        "width": width,
        "height": height,
        "size_bytes": len(content),
        "sha256": hashlib.sha256(content).hexdigest(),
    }


@app.post("/analyze-demo")
async def analyze_demo(file: UploadFile = File(...)):
    """
    Demo endpoint only.

    Validates the uploaded image and tests Ollama with demonstration
    scores. It does NOT perform actual deepfake detection.
    """
    upload_result = await upload_check(file)

    demo_scores = {
        "real": 0.20,
        "fake": 0.80,
    }

    demo_boxes = [
        {
            "label": "example_region",
            "confidence": 0.75,
        }
    ]

    try:
        explanation = generate_explanation(
            scores=demo_scores,
            boxes=demo_boxes,
            identity=None,
            context=None,
        )

    except Exception as exc:
        # Keep the API useful if the local LLM is unavailable.
        explanation = (
            "The demonstration classifier scores indicate a higher "
            "likelihood of AI-generated content. The local explanation "
            "model is currently unavailable, so these demonstration "
            "scores have not been independently verified."
        )

        return {
            "success": True,
            "mode": "demo",
            "warning": f"Ollama unavailable: {str(exc)}",
            "image": upload_result,
            "scores": demo_scores,
            "boxes": demo_boxes,
            "explanation": explanation,
        }

    return {
        "success": True,
        "mode": "demo",
        "image": upload_result,
        "scores": demo_scores,
        "boxes": demo_boxes,
        "explanation": explanation,
        "warning": (
            "Demo scores and boxes are placeholders, not actual "
            "deepfake detection results."
        ),
    }


@app.post("/analyze")
async def analyze_image(file: UploadFile = File(...)):
    # 1. Validate file type
    allowed_types = ["image/jpeg", "image/png", "image/webp"]

    if file.content_type not in allowed_types:
        raise HTTPException(
            status_code=400,
            detail="Only JPG, PNG and WEBP images are supported."
        )

    # 2. Read uploaded image
    image_bytes = await file.read()

    if len(image_bytes) > MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(
            status_code=413,
            detail=f"Image size exceeds {MAX_UPLOAD_MB} MB."
        )

    # 3. Decode image
    try:
        image = Image.open(BytesIO(image_bytes))
        image.verify()

        image = Image.open(BytesIO(image_bytes)).convert("RGB")

    except (UnidentifiedImageError, OSError):
        raise HTTPException(
            status_code=400,
            detail="Invalid or corrupted image."
        )

    # 4. Run all four models
    try:
        classifier_results = predict_both_classifiers(image)

        localization_results = predict_localization(image)

        facial_regions = predict_facial_regions(image)

        # Remove NumPy masks before returning JSON.
        facial_summary = {
            name: {
                "detected": result["detected"],
                "pixel_percentage": result["pixel_percentage"]
            }
            for name, result in facial_regions.items()
        }

        localization_summary = {
            "manipulation_detected": localization_results[
                "manipulation_detected"
            ],
            "manipulated_percentage": localization_results[
                "manipulated_percentage"
            ],
            "bounding_boxes": localization_results["bounding_boxes"]
        }

        # 5. Generate Ollama explanation
        try:
            explanation = generate_explanation(
                scores=classifier_results,
                boxes={
                    "manipulation_detected": localization_summary[
                    "manipulation_detected"
                    ],
                    "manipulated_percentage": localization_summary[
                    "manipulated_percentage"
                    ],
                        "bounding_boxes": localization_summary[
                        "bounding_boxes"
                    ]
             },
            identity=None,
            context=None
            )

            explanation_status = "success"

        except RuntimeError as e:
            explanation = None
            explanation_status = f"unavailable: {str(e)}"

        return {
            "filename": file.filename,

            "image_dimensions": {
                "width": image.width,
                "height": image.height
            },

            "classifiers": classifier_results,

            "localization": localization_summary,

            "facial_regions": facial_summary,

            "explanation": {
                "provider": "ollama",
                "status": explanation_status,
                "text": explanation
            }
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Image analysis failed: {str(e)}"
        )

