
import html
import logging
import re
from pathlib import Path
from typing import Any, Dict, List
from urllib.parse import urlparse

from config import (
    ENABLE_WEB_INVESTIGATION,
    GOOGLE_APPLICATION_CREDENTIALS,
    WEB_INVESTIGATION_MAX_RESULTS,
)

logger = logging.getLogger(__name__)

PROVIDER = "Google Cloud Vision Web Detection"
MAX_ALLOWED_RESULTS = 20


# ============================================================
# 1. RESULT HELPERS
# ============================================================

def _empty_result(
    status: str,
    message: str = ""
) -> Dict[str, Any]:
    """Return a consistent response when investigation is unavailable."""

    return {
        "status": status,
        "message": message,
        "provider": PROVIDER,

        "summary": {
            "full_matches": 0,
            "partial_matches": 0,
            "matching_pages": 0,
            "visually_similar_images": 0,
            "web_entities": 0,
            "best_guess_labels": 0,
            "total_sources": 0,
        },

        "full_matching_images": [],
        "partial_matching_images": [],
        "matching_pages": [],
        "visually_similar_images": [],
        "web_entities": [],
        "best_guess_labels": [],

        "evidence_note": (
            "Web matches and visual similarity provide contextual evidence "
            "only. They do not independently establish image authenticity "
            "or identify a person."
        ),
    }


def _safe_url(value: Any) -> str:
    """Accept only ordinary HTTP and HTTPS URLs."""

    if not value:
        return ""

    value = str(value).strip()

    try:
        parsed = urlparse(value)

        if parsed.scheme not in {"http", "https"}:
            return ""

        if not parsed.hostname:
            return ""

        if parsed.username or parsed.password:
            return ""

        return value

    except (ValueError, TypeError):
        return ""


def _get_domain(url: str) -> str:
    """Extract a readable domain from a URL."""

    try:
        hostname = urlparse(url).hostname or ""
        return hostname.lower().removeprefix("www.")
    except (ValueError, TypeError):
        return ""


def _clean_text(
    value: Any,
    max_length: int = 300
) -> str:
    """Remove markup and control characters from provider text."""

    if not value:
        return ""

    value = html.unescape(str(value))
    value = re.sub(r"<[^>]*>", " ", value)
    value = re.sub(r"[\x00-\x1f\x7f]", " ", value)
    value = re.sub(r"\s+", " ", value).strip()

    return value[:max_length]


def _safe_score(value: Any) -> float:
    """Convert a provider score safely."""

    try:
        score = float(value or 0.0)

        if not 0 <= score <= 1:
            return 0.0

        return round(score, 4)

    except (TypeError, ValueError):
        return 0.0


def _get_limit(max_results: int = None) -> int:
    """Validate and constrain the requested result count."""

    value = (
        WEB_INVESTIGATION_MAX_RESULTS
        if max_results is None
        else max_results
    )

    try:
        value = int(value)
    except (TypeError, ValueError):
        value = 8

    return max(1, min(value, MAX_ALLOWED_RESULTS))


# ============================================================
# 2. IMAGE MATCH EXTRACTION
# ============================================================

def _image_matches(
    items,
    limit: int
) -> List[Dict[str, Any]]:
    """Extract unique matching image URLs."""

    results = []
    seen_urls = set()

    for item in list(items or []):

        url = _safe_url(getattr(item, "url", ""))

        if not url or url in seen_urls:
            continue

        seen_urls.add(url)

        results.append({
            "url": url,
            "domain": _get_domain(url),
            "score": _safe_score(
                getattr(item, "score", 0.0)
            ),
        })

        if len(results) >= limit:
            break

    return results


# ============================================================
# 3. MATCHING PAGE EXTRACTION
# ============================================================

def _matching_pages(
    items,
    limit: int
) -> List[Dict[str, Any]]:
    """Extract webpages containing matching images."""

    results = []
    seen_urls = set()

    for page in list(items or []):

        url = _safe_url(getattr(page, "url", ""))

        if not url or url in seen_urls:
            continue

        seen_urls.add(url)

        results.append({
            "url": url,
            "domain": _get_domain(url),

            "title": _clean_text(
                getattr(page, "page_title", ""),
                max_length=250,
            ),

            "full_matching_images": _image_matches(
                getattr(page, "full_matching_images", []),
                limit=3,
            ),

            "partial_matching_images": _image_matches(
                getattr(page, "partial_matching_images", []),
                limit=3,
            ),
        })

        if len(results) >= limit:
            break

    return results


# ============================================================
# 4. WEB ENTITY EXTRACTION
# ============================================================

def _web_entities(
    items,
    limit: int
) -> List[Dict[str, Any]]:
    """Extract entities associated with the uploaded image."""

    results = []
    seen_descriptions = set()

    for entity in list(items or []):

        description = _clean_text(
            getattr(entity, "description", ""),
            max_length=150,
        )

        if not description:
            continue

        normalized = description.casefold()

        if normalized in seen_descriptions:
            continue

        seen_descriptions.add(normalized)

        results.append({
            "description": description,

            "score": _safe_score(
                getattr(entity, "score", 0.0)
            ),

            "entity_id": _clean_text(
                getattr(entity, "entity_id", ""),
                max_length=100,
            ),
        })

        if len(results) >= limit:
            break

    return results


# ============================================================
# 5. BEST-GUESS LABEL EXTRACTION
# ============================================================

def _best_guess_labels(
    items,
    limit: int
) -> List[str]:
    """Extract unique best-guess image labels."""

    labels = []
    seen_labels = set()

    for item in list(items or []):

        label = _clean_text(
            getattr(item, "label", ""),
            max_length=150,
        )

        normalized = label.casefold()

        if not label or normalized in seen_labels:
            continue

        seen_labels.add(normalized)
        labels.append(label)

        if len(labels) >= limit:
            break

    return labels


# ============================================================
# 6. SUMMARY GENERATION
# ============================================================

def _build_summary(
    full_matches: list,
    partial_matches: list,
    matching_pages: list,
    similar_images: list,
    entities: list,
    labels: list,
) -> Dict[str, int]:
    """Generate consistent investigation statistics."""

    return {
        "full_matches": len(full_matches),
        "partial_matches": len(partial_matches),
        "matching_pages": len(matching_pages),
        "visually_similar_images": len(similar_images),
        "web_entities": len(entities),
        "best_guess_labels": len(labels),

        "total_sources": len(matching_pages),
    }


# ============================================================
# 7. MAIN WEB INVESTIGATION
# ============================================================

def investigate_image(
    image_bytes: bytes,
    max_results: int = None,
) -> Dict[str, Any]:
    """
    Search the public web for images visually or partially matching
    the uploaded image using Google Cloud Vision Web Detection.

    Returns:
    - Full matching images
    - Partial matching images
    - Matching webpages
    - Visually similar images
    - Associated web entities
    - Best-guess labels

    This is image-level visual retrieval, not face recognition.
    """

    # --------------------------------------------------------
    # Configuration checks
    # --------------------------------------------------------

    if not ENABLE_WEB_INVESTIGATION:
        return _empty_result(
            "disabled",
            "Web investigation is disabled in the application configuration.",
        )

    if not isinstance(image_bytes, bytes) or not image_bytes:
        return _empty_result(
            "invalid_input",
            "Valid image bytes are required for web investigation.",
        )

    if GOOGLE_APPLICATION_CREDENTIALS:

        credential_path = Path(
            GOOGLE_APPLICATION_CREDENTIALS
        ).expanduser()

        if not credential_path.is_file():
            return _empty_result(
                "unavailable",
                "The Google service-account credentials file was not found. "
                "Check GOOGLE_APPLICATION_CREDENTIALS in .env.",
            )

    # --------------------------------------------------------
    # Dependency check
    # --------------------------------------------------------

    try:
        from google.cloud import vision

    except ImportError:
        return _empty_result(
            "unavailable",
            "Google Cloud Vision is not installed. "
            "Run: pip install google-cloud-vision",
        )

    limit = _get_limit(max_results)

    client = None

    try:

        # ----------------------------------------------------
        # Initialize Google Vision
        # ----------------------------------------------------

        client = vision.ImageAnnotatorClient()

        vision_image = vision.Image(
            content=image_bytes
        )

        # ----------------------------------------------------
        # Perform web detection
        # ----------------------------------------------------

        response = client.web_detection(
            image=vision_image,
            timeout=45,
        )

        if response.error and response.error.message:

            logger.error(
                "Google Web Detection returned an error: %s",
                response.error.message,
            )

            return _empty_result(
                "error",
                "Google Cloud Vision could not complete web detection.",
            )

        detection = response.web_detection

        # ----------------------------------------------------
        # Extract results
        # ----------------------------------------------------

        full_matches = _image_matches(
            detection.full_matching_images,
            limit,
        )

        partial_matches = _image_matches(
            detection.partial_matching_images,
            limit,
        )

        matching_pages = _matching_pages(
            detection.pages_with_matching_images,
            limit,
        )

        similar_images = _image_matches(
            detection.visually_similar_images,
            limit,
        )

        entities = _web_entities(
            detection.web_entities,
            limit,
        )

        labels = _best_guess_labels(
            detection.best_guess_labels,
            limit,
        )

        # ----------------------------------------------------
        # Build response
        # ----------------------------------------------------

        summary = _build_summary(
            full_matches,
            partial_matches,
            matching_pages,
            similar_images,
            entities,
            labels,
        )

        return {
            "status": "success",

            "message": "Web investigation completed.",

            "provider": PROVIDER,

            "summary": summary,

            "full_matching_images": full_matches,

            "partial_matching_images": partial_matches,

            "matching_pages": matching_pages,

            "visually_similar_images": similar_images,

            "web_entities": entities,

            "best_guess_labels": labels,

            "evidence_note": (
                "Full matches may indicate that the same or a resized "
                "image exists online. Partial matches may indicate crops "
                "or modified versions. Similar images, matching webpages, "
                "and web entities can provide useful contextual evidence. "
                "They do not independently prove authenticity or establish "
                "the identity of a person shown in the image."
            ),
        }

    except Exception:

        logger.exception(
            "Google Cloud Vision web investigation failed."
        )

        return _empty_result(
            "error",
            "Web investigation failed. The remaining forensic analysis "
            "can continue without web results.",
        )

    finally:

        if client is not None:

            try:
                client.close()

            except Exception:

                logger.debug(
                    "Could not close Google Vision client cleanly."
                )
