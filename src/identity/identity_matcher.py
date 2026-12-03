from typing import Any, Dict

from PIL import Image

from src.identity.face_engine import process_faces


# ============================================================
# 1. MODULE CONFIGURATION
# ============================================================

IDENTITY_FEATURE_NAME = "Individual Person Analysis"

IDENTITY_PROVIDER = "Combined face detection"


# ============================================================
# 2. FACE DETECTION SUMMARY
# ============================================================

def get_face_summary(image: Image.Image) -> dict:
    """
    Detect faces, recognize celebrities, and return individual person records.

    Each detected face can include:
    - Person ID and label
    - Pixel and normalized bounding boxes
    - Centre coordinates and relative position
    - Face-detection confidence, when available
    - Additional visual face attributes
    - Celebrity recognition details, when matched
    """

    try:
        return process_faces(image)

    except Exception as exc:
        raise RuntimeError(
            f"Unable to process faces: {str(exc)}"
        ) from exc


# ============================================================
# 3. INDIVIDUAL PERSON RECORDS
# ============================================================

def build_person_records(
    face_summary: Dict[str, Any]
) -> list:
    """
    Build separate analysis records for each detected face.
    """

    people = face_summary.get("people", [])

    if not people:
        return []

    records = []

    for person in people:

        records.append({
            "person_id": person.get("person_id"),

            "person_label": person.get("person_label"),

            "face_number": person.get("face_number"),

            "bounding_box": person.get("bounding_box"),

            "normalized_box": person.get("normalized_box"),

            "center": person.get("center"),

            "relative_position": person.get(
                "relative_position"
            ),

            "confidence": person.get("confidence"),

            "aws_analysis": person.get("aws_analysis"),

            "celebrity": person.get("celebrity"),

            "visual_description": person.get(
                "visual_description"
            ),

            "related_sources": person.get(
                "related_sources",
                []
            ),

            "context_status": person.get(
                "context_status",
                "pending"
            )
        })

    return records


# ============================================================
# 4. PERSON ANALYSIS SUMMARY
# ============================================================

def build_analysis_summary(
    face_summary: Dict[str, Any],
    people: list
) -> dict:
    """Generate a summary of individual person analysis."""

    face_count = face_summary.get("face_count", 0)
    celebrity_count = face_summary.get("celebrity_count", 0)

    if face_count == 0:
        status = "no_faces_detected"

        message = (
            "No faces were detected in the uploaded image."
        )

    elif face_count == 1:
        status = "person_detected"

        if celebrity_count == 1:
            celeb_name = people[0].get("person_label")
            message = (
                f"One person was detected and matched as {celeb_name}."
            )
        else:
            message = (
                "One person was detected for individual visual analysis."
            )

    else:
        status = "multiple_people_detected"

        if celebrity_count > 0:
            message = (
                f"{face_count} people were detected "
                f"({celebrity_count} recognized as celebrities). "
                "Each person has been assigned a separate analysis record."
            )
        else:
            message = (
                f"{face_count} people were detected. "
                "Each person has been assigned a separate analysis record."
            )

    confidence_available = any(
        person.get("confidence") is not None
        for person in people
    )

    additional_analysis_available = any(
        person.get("aws_analysis") is not None
        for person in people
    )

    celebrity_recognized = celebrity_count > 0

    return {
        "status": status,

        "face_count": face_count,

        "people_count": len(people),

        "celebrity_count": celebrity_count,

        "individual_analysis_available": bool(people),

        "face_confidence_available": confidence_available,

        "additional_face_analysis_available": (
            additional_analysis_available
        ),

        "celebrity_recognition_available": celebrity_recognized,

        "visual_descriptions_available": any(
            person.get("visual_description")
            for person in people
        ),

        "contextual_sources_available": any(
            person.get("related_sources")
            for person in people
        ),

        "identity_verified": celebrity_recognized,

        "message": message
    }


# ============================================================
# 5. COMPLETE PERSON ANALYSIS
# ============================================================

def analyze_identity_context(
    image: Image.Image
) -> dict:
    """
    Perform individual person-level face analysis and celebrity recognition.

    Processing:
    1. Validate the uploaded PIL image.
    2. Detect faces and recognize celebrities using the combined pipeline.
    3. Assign individual person records.
    4. Include available face confidence, attributes, and celebrity matches.
    5. Prepare records for subsequent visual examination.
    6. Return a structured response.
    """

    if not isinstance(image, Image.Image):
        raise TypeError(
            "Expected a PIL Image object."
        )

    # --------------------------------------------------------
    # Stage 1: Detect faces & recognize celebrities.
    # --------------------------------------------------------

    face_summary = get_face_summary(image)

    # --------------------------------------------------------
    # Stage 2: Build individual person records.
    # --------------------------------------------------------

    people = build_person_records(face_summary)

    # --------------------------------------------------------
    # Stage 3: Generate summary.
    # --------------------------------------------------------

    summary = build_analysis_summary(
        face_summary,
        people
    )

    # --------------------------------------------------------
    # Stage 4: Construct response.
    # --------------------------------------------------------

    matched_celebrities = [
        person["celebrity"]
        for person in people
        if person.get("celebrity") is not None
    ]

    primary_celebrity = (
        max(
            matched_celebrities,
            key=lambda c: c.get("match_confidence") or 0
        )
        if matched_celebrities
        else None
    )

    return {
        "feature": IDENTITY_FEATURE_NAME,

        "status": summary["status"],

        "face_detection": face_summary,

        "people": people,

        "celebrities": matched_celebrities,

        # Retained for compatibility with existing consumers.
        "public_figure": {
            "name": primary_celebrity["name"] if primary_celebrity else None,

            "information": {
                "status": "matched" if primary_celebrity else "not_matched",
                "query": primary_celebrity["name"] if primary_celebrity else None,
                "identity_verified": bool(primary_celebrity),
                "wikipedia": None,
                "news": [],
                "sources": primary_celebrity["urls"] if primary_celebrity else [],
                "message": (
                    f"Matched public figure: {primary_celebrity['name']}."
                    if primary_celebrity
                    else "No celebrity match was returned by AWS Rekognition."
                )
            }
        },

        "identity_recognition": {
            "performed": True,
            "verified": bool(matched_celebrities),
            "match": primary_celebrity,
            "matches": matched_celebrities,

            "message": (
                f"Recognized {len(matched_celebrities)} celebrity match(es) via AWS Rekognition."
                if matched_celebrities
                else "No celebrity matches were detected in the uploaded image."
            )
        },

        "summary": summary,

        "provider": IDENTITY_PROVIDER
    }


# ============================================================
# 6. PUBLIC ENTRY POINT
# ============================================================

def process_identity(
    image: Image.Image
) -> dict:
    """
    Main entry point used by FastAPI main.py.

    Usage:
        identity_results = process_identity(image)
    """

    try:
        return analyze_identity_context(image)

    except (TypeError, ValueError):
        raise

    except Exception as exc:
        raise RuntimeError(
            f"Individual person analysis failed: {str(exc)}"
        ) from exc