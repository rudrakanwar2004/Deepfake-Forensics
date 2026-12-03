
import cv2
from PIL import Image
import numpy as np
from io import BytesIO

from src.identity.aws_face_detector import (
    detect_faces_with_aws,
    recognize_celebrities_with_aws,
)


# ============================================================
# 1. FACE DETECTOR CONFIGURATION
# ============================================================

FACE_SCALE_FACTOR = 1.1
FACE_MIN_NEIGHBORS = 5
FACE_MIN_SIZE = (40, 40)

# Minimum overlap required to consider two detections
# as the same face.
FACE_MATCH_IOU_THRESHOLD = 0.20


# ============================================================
# 2. FACE DETECTOR INITIALIZATION
# ============================================================

_face_detector = None


def get_face_detector():
    """Load and cache the OpenCV Haar Cascade detector."""

    global _face_detector

    if _face_detector is not None:
        return _face_detector

    cascade_path = (
        cv2.data.haarcascades
        + "haarcascade_frontalface_default.xml"
    )

    detector = cv2.CascadeClassifier(cascade_path)

    if detector.empty():
        raise RuntimeError(
            "Unable to load the OpenCV frontal face detector."
        )

    _face_detector = detector

    return _face_detector


# ============================================================
# 3. IMAGE PREPROCESSING
# ============================================================

def prepare_image(image: Image.Image) -> np.ndarray:
    """Convert a PIL image into an equalized grayscale image."""

    if not isinstance(image, Image.Image):
        raise TypeError("Expected a PIL Image object.")

    rgb_image = image.convert("RGB")
    image_array = np.asarray(rgb_image)

    grayscale = cv2.cvtColor(
        image_array,
        cv2.COLOR_RGB2GRAY
    )

    return cv2.equalizeHist(grayscale)


def _image_to_jpeg_bytes(image: Image.Image) -> bytes:
    """Serialize a PIL image to JPEG bytes for AWS Rekognition."""

    buffer = BytesIO()

    image.convert("RGB").save(
        buffer,
        format="JPEG",
        quality=90,
        optimize=True
    )

    return buffer.getvalue()


# ============================================================
# 4. FACE POSITION CLASSIFICATION
# ============================================================

def get_relative_position(
    x: int,
    y: int,
    width: int,
    height: int,
    image_width: int,
    image_height: int
) -> str:
    """Describe the approximate position of a detected face."""

    center_x = x + width / 2
    center_y = y + height / 2

    horizontal = (
        "left" if center_x < image_width / 3
        else "right" if center_x > image_width * 2 / 3
        else "center"
    )

    vertical = (
        "upper" if center_y < image_height / 3
        else "lower" if center_y > image_height * 2 / 3
        else "middle"
    )

    if vertical == "middle":
        return horizontal

    return f"{vertical}-{horizontal}"


# ============================================================
# 5. BOUNDING BOX UTILITIES
# ============================================================

def calculate_iou(box_a: dict, box_b: dict) -> float:
    """
    Calculate Intersection over Union between two pixel boxes.
    """

    ax1 = box_a["x"]
    ay1 = box_a["y"]
    ax2 = ax1 + box_a["width"]
    ay2 = ay1 + box_a["height"]

    bx1 = box_b["x"]
    by1 = box_b["y"]
    bx2 = bx1 + box_b["width"]
    by2 = by1 + box_b["height"]

    intersection_x1 = max(ax1, bx1)
    intersection_y1 = max(ay1, by1)
    intersection_x2 = min(ax2, bx2)
    intersection_y2 = min(ay2, by2)

    intersection_width = max(
        0,
        intersection_x2 - intersection_x1
    )

    intersection_height = max(
        0,
        intersection_y2 - intersection_y1
    )

    intersection_area = (
        intersection_width * intersection_height
    )

    area_a = box_a["width"] * box_a["height"]
    area_b = box_b["width"] * box_b["height"]

    union_area = area_a + area_b - intersection_area

    if union_area <= 0:
        return 0.0

    return intersection_area / union_area


def validate_box(box: dict, image_width: int, image_height: int):
    """Validate and clip a bounding box to image boundaries."""

    try:
        x = int(box["x"])
        y = int(box["y"])
        width = int(box["width"])
        height = int(box["height"])

    except (KeyError, TypeError, ValueError):
        return None

    if width <= 0 or height <= 0:
        return None

    left = max(0, x)
    top = max(0, y)

    right = min(image_width, x + width)
    bottom = min(image_height, y + height)

    if right <= left or bottom <= top:
        return None

    return {
        "x": left,
        "y": top,
        "width": right - left,
        "height": bottom - top
    }


# ============================================================
# 6. OPENCV FACE DETECTION
# ============================================================

def detect_faces_opencv(image: Image.Image) -> list:
    """Detect frontal faces using OpenCV Haar Cascade."""

    detector = get_face_detector()
    grayscale = prepare_image(image)

    image_height, image_width = grayscale.shape

    detected_faces = detector.detectMultiScale(
        grayscale,
        scaleFactor=FACE_SCALE_FACTOR,
        minNeighbors=FACE_MIN_NEIGHBORS,
        minSize=FACE_MIN_SIZE
    )

    candidates = []

    for x, y, width, height in detected_faces:

        box = validate_box(
            {
                "x": x,
                "y": y,
                "width": width,
                "height": height
            },
            image_width,
            image_height
        )

        if box is not None:
            candidates.append(box)

    return candidates


# ============================================================
# 7. AWS FACE DETECTION & CELEBRITY RECOGNITION
# ============================================================

def detect_faces_aws(
    image: Image.Image,
    image_bytes: bytes = None
) -> dict:
    """
    Run AWS face detection.

    AWS failures do not stop the existing OpenCV pipeline.
    """

    image_width, image_height = image.size

    try:
        if image_bytes is None:
            image_bytes = _image_to_jpeg_bytes(image)

        result = detect_faces_with_aws(
            image_bytes=image_bytes,
            image_width=image_width,
            image_height=image_height
        )

        if result.get("status") != "success":
            return {
                "status": result.get("status", "error"),
                "faces": [],
                "message": result.get(
                    "message",
                    "Additional face analysis was unavailable."
                )
            }

        valid_faces = []

        for face in result.get("faces", []):

            box = validate_box(
                face.get("bounding_box", {}),
                image_width,
                image_height
            )

            if box is None:
                continue

            valid_faces.append({
                "bounding_box": box,
                "confidence": face.get("confidence"),
                "landmarks": face.get("landmarks", []),
                "pose": face.get("pose", {}),
                "quality": face.get("quality", {})
            })

        return {
            "status": "success",
            "faces": valid_faces,
            "message": "Additional face analysis completed."
        }

    except Exception:
        # Preserve the original OpenCV functionality.
        return {
            "status": "error",
            "faces": [],
            "message": "Additional face analysis was unavailable."
        }


def recognize_celebrities_aws(
    image: Image.Image,
    image_bytes: bytes = None
) -> dict:
    """
    Run AWS celebrity recognition.

    AWS failures do not stop the existing detection pipeline.
    """

    image_width, image_height = image.size

    try:
        if image_bytes is None:
            image_bytes = _image_to_jpeg_bytes(image)

        result = recognize_celebrities_with_aws(
            image_bytes=image_bytes,
            image_width=image_width,
            image_height=image_height
        )

        if result.get("status") != "success":
            return {
                "status": result.get("status", "error"),
                "celebrities": [],
                "unrecognized_faces": [],
                "message": result.get(
                    "message",
                    "Celebrity recognition was unavailable."
                )
            }

        valid_celebrities = []

        for celeb in result.get("celebrities", []):

            box = validate_box(
                celeb.get("bounding_box", {}),
                image_width,
                image_height
            )

            if box is None:
                continue

            valid_celebrities.append({
                "celebrity_id": celeb.get("celebrity_id"),
                "name": celeb.get("name"),
                "match_confidence": celeb.get("match_confidence"),
                "known_gender": celeb.get("known_gender"),
                "urls": celeb.get("urls", []),
                "bounding_box": box,
                "confidence": celeb.get("confidence"),
                "smile": celeb.get("smile", {}),
                "emotions": celeb.get("emotions", []),
                "landmarks": celeb.get("landmarks", []),
                "pose": celeb.get("pose", {}),
                "quality": celeb.get("quality", {})
            })

        valid_unrecognized = []

        for face in result.get("unrecognized_faces", []):

            box = validate_box(
                face.get("bounding_box", {}),
                image_width,
                image_height
            )

            if box is None:
                continue

            valid_unrecognized.append({
                "bounding_box": box,
                "confidence": face.get("confidence"),
                "smile": face.get("smile", {}),
                "landmarks": face.get("landmarks", []),
                "pose": face.get("pose", {}),
                "quality": face.get("quality", {})
            })

        return {
            "status": "success",
            "celebrities": valid_celebrities,
            "unrecognized_faces": valid_unrecognized,
            "message": "Celebrity recognition completed."
        }

    except Exception:
        return {
            "status": "error",
            "celebrities": [],
            "unrecognized_faces": [],
            "message": "Celebrity recognition was unavailable."
        }


# ============================================================
# 8. MERGE OPENCV, AWS FACE, AND AWS CELEBRITY DETECTIONS
# ============================================================

def _match_boxes_by_iou(source_boxes: list, target_items: list) -> dict:
    """
    Match target items to source bounding boxes using IoU.

    Returns a mapping of {source_index: target_index}.
    """

    matches = []

    for src_index, src_box in enumerate(source_boxes):

        for tgt_index, tgt_item in enumerate(target_items):

            iou = calculate_iou(
                src_box,
                tgt_item["bounding_box"]
            )

            if iou >= FACE_MATCH_IOU_THRESHOLD:
                matches.append((iou, src_index, tgt_index))

    matches.sort(
        key=lambda item: item[0],
        reverse=True
    )

    matched_src = set()
    matched_tgt = set()
    src_to_tgt = {}

    for _, src_index, tgt_index in matches:

        if src_index in matched_src or tgt_index in matched_tgt:
            continue

        matched_src.add(src_index)
        matched_tgt.add(tgt_index)

        src_to_tgt[src_index] = tgt_index

    return src_to_tgt


def merge_face_detections(
    opencv_faces: list,
    aws_faces: list,
    aws_celebrities: list = None
) -> list:
    """
    Merge detections using IoU.

    OpenCV boxes are retained when a match exists.
    AWS-only and Celebrity-only detections are also included.
    """

    aws_celebrities = aws_celebrities or []

    cv_to_aws = _match_boxes_by_iou(
        opencv_faces,
        aws_faces
    )

    matched_aws = set(cv_to_aws.values())
    merged = []

    # Keep all OpenCV detections.
    for cv_index, cv_box in enumerate(opencv_faces):

        aws_analysis = None
        confidence = None

        if cv_index in cv_to_aws:

            aws_face = aws_faces[cv_to_aws[cv_index]]

            confidence = aws_face["confidence"]

            aws_analysis = {
                "landmarks": aws_face["landmarks"],
                "pose": aws_face["pose"],
                "quality": aws_face["quality"]
            }

        merged.append({
            "bounding_box": cv_box,
            "confidence": confidence,
            "aws_analysis": aws_analysis,
            "celebrity": None
        })

    # Include AWS detections missed by OpenCV.
    for aws_index, aws_face in enumerate(aws_faces):

        if aws_index in matched_aws:
            continue

        merged.append({
            "bounding_box": aws_face["bounding_box"],
            "confidence": aws_face["confidence"],
            "aws_analysis": {
                "landmarks": aws_face["landmarks"],
                "pose": aws_face["pose"],
                "quality": aws_face["quality"]
            },
            "celebrity": None
        })

    # Attach celebrity metadata to merged faces
    # (or append celebrity-only detections).
    if aws_celebrities:

        merged_boxes = [
            item["bounding_box"]
            for item in merged
        ]

        merged_to_celeb = _match_boxes_by_iou(
            merged_boxes,
            aws_celebrities
        )

        matched_celebs = set(merged_to_celeb.values())

        for merged_index, celeb_index in merged_to_celeb.items():

            celeb = aws_celebrities[celeb_index]

            merged[merged_index]["celebrity"] = {
                "celebrity_id": celeb["celebrity_id"],
                "name": celeb["name"],
                "match_confidence": celeb["match_confidence"],
                "known_gender": celeb["known_gender"],
                "urls": celeb["urls"]
            }

            if merged[merged_index]["confidence"] is None:
                merged[merged_index]["confidence"] = celeb["confidence"]

            if merged[merged_index]["aws_analysis"] is None:
                merged[merged_index]["aws_analysis"] = {
                    "landmarks": celeb["landmarks"],
                    "pose": celeb["pose"],
                    "quality": celeb["quality"]
                }

        for celeb_index, celeb in enumerate(aws_celebrities):

            if celeb_index in matched_celebs:
                continue

            merged.append({
                "bounding_box": celeb["bounding_box"],
                "confidence": celeb["confidence"],
                "aws_analysis": {
                    "landmarks": celeb["landmarks"],
                    "pose": celeb["pose"],
                    "quality": celeb["quality"]
                },
                "celebrity": {
                    "celebrity_id": celeb["celebrity_id"],
                    "name": celeb["name"],
                    "match_confidence": celeb["match_confidence"],
                    "known_gender": celeb["known_gender"],
                    "urls": celeb["urls"]
                }
            })

    return merged


# ============================================================
# 9. COMPLETE FACE DETECTION
# ============================================================

def detect_faces(image: Image.Image) -> list:
    """
    Detect faces using OpenCV and AWS (DetectFaces + RecognizeCelebrities).

    OpenCV remains available as a fallback.
    AWS adds confidence, additional face attributes, and celebrity matches.
    """

    if not isinstance(image, Image.Image):
        raise TypeError("Expected a PIL Image object.")

    if image.width <= 0 or image.height <= 0:
        raise ValueError("Image dimensions are invalid.")

    image_width, image_height = image.size

    opencv_faces = detect_faces_opencv(image)

    image_bytes = _image_to_jpeg_bytes(image)

    aws_result = detect_faces_aws(
        image,
        image_bytes=image_bytes
    )

    aws_faces = aws_result.get("faces", [])

    celeb_result = recognize_celebrities_aws(
        image,
        image_bytes=image_bytes
    )

    aws_celebrities = celeb_result.get("celebrities", [])

    merged_faces = merge_face_detections(
        opencv_faces,
        aws_faces,
        aws_celebrities
    )

    # Preserve the existing ordering convention.
    merged_faces.sort(
        key=lambda item: (
            item["bounding_box"]["x"],
            item["bounding_box"]["y"]
        )
    )

    faces = []

    for index, item in enumerate(merged_faces, start=1):

        box = item["bounding_box"]

        x = box["x"]
        y = box["y"]
        width = box["width"]
        height = box["height"]

        center_x = x + width / 2
        center_y = y + height / 2

        celebrity = item["celebrity"]

        person_label = (
            celebrity["name"]
            if celebrity and celebrity.get("name")
            else f"Person {index}"
        )

        faces.append({
            "person_id": f"person_{index}",
            "person_label": person_label,
            "face_number": index,
            "bounding_box": box,
            "normalized_box": {
                "x": round(x / image_width, 6),
                "y": round(y / image_height, 6),
                "width": round(width / image_width, 6),
                "height": round(height / image_height, 6)
            },
            "center": {
                "x": round(center_x, 2),
                "y": round(center_y, 2)
            },
            "relative_position": get_relative_position(
                x,
                y,
                width,
                height,
                image_width,
                image_height
            ),
            "confidence": item["confidence"],
            "aws_analysis": item["aws_analysis"],
            "celebrity": celebrity
        })

    return faces


# ============================================================
# 10. INDIVIDUAL FACE REGION EXTRACTION
# ============================================================

def extract_face_regions(
    image: Image.Image,
    faces: list,
    padding_ratio: float = 0.35
) -> list:
    """
    Extract an image crop around each detected face.

    Crops are intended for visual examination,
    not biometric identification.
    """

    if not isinstance(image, Image.Image):
        raise TypeError("Expected a PIL Image object.")

    if not isinstance(faces, list):
        raise TypeError("Faces must be provided as a list.")

    image_width, image_height = image.size

    regions = []

    for face in faces:

        box = face["bounding_box"]

        x = box["x"]
        y = box["y"]
        width = box["width"]
        height = box["height"]

        padding_x = int(width * padding_ratio)
        padding_y = int(height * padding_ratio)

        left = max(0, x - padding_x)
        top = max(0, y - padding_y)

        right = min(
            image_width,
            x + width + padding_x
        )

        bottom = min(
            image_height,
            y + height + padding_y
        )

        crop = image.crop((
            left,
            top,
            right,
            bottom
        ))

        regions.append({
            "person_id": face["person_id"],
            "person_label": face["person_label"],
            "crop_box": {
                "x": left,
                "y": top,
                "width": right - left,
                "height": bottom - top
            },
            "crop": crop
        })

    return regions


# ============================================================
# 11. FACE ANALYSIS SUMMARY
# ============================================================

def analyze_faces(image: Image.Image) -> dict:
    """Perform combined face detection and create person records."""

    if not isinstance(image, Image.Image):
        raise TypeError("Expected a PIL Image object.")

    width, height = image.size

    faces = detect_faces(image)
    face_count = len(faces)

    celebrities_detected = [
        face["celebrity"]
        for face in faces
        if face.get("celebrity") is not None
    ]

    if face_count == 0:

        status = "no_faces_detected"
        message = "No faces were detected in the uploaded image."

    elif face_count == 1:

        status = "face_detected"
        message = "One face was detected in the uploaded image."

    else:

        status = "multiple_faces_detected"

        message = (
            f"{face_count} faces were detected "
            "in the uploaded image."
        )

    people = [
        {
            "person_id": face["person_id"],
            "person_label": face["person_label"],
            "face_number": face["face_number"],
            "bounding_box": face["bounding_box"],
            "normalized_box": face["normalized_box"],
            "center": face["center"],
            "relative_position": face["relative_position"],
            "confidence": face["confidence"],
            "aws_analysis": face["aws_analysis"],
            "celebrity": face["celebrity"],
            "visual_description": None,
            "related_sources": (
                face["celebrity"]["urls"]
                if face.get("celebrity")
                else []
            ),
            "context_status": (
                "celebrity_matched"
                if face.get("celebrity")
                else "pending"
            )
        }
        for face in faces
    ]

    return {
        "status": status,
        "face_count": face_count,
        "celebrity_count": len(celebrities_detected),
        "faces": faces,
        "people": people,
        "celebrities": celebrities_detected,
        "image_dimensions": {
            "width": width,
            "height": height
        },
        "detector": "Combined face detection",
        "limitations": [
            "Celebrity matching depends on AWS Rekognition's celebrity database and confidence threshold.",
            "Small, rotated, or partially obscured faces may be missed.",
            "Confidence is available only when AWS returns a matching face detection.",
            "Face detection results may vary with image quality and lighting."
        ],
        "message": message
    }


# ============================================================
# 12. PUBLIC FUNCTION
# ============================================================

def process_faces(image: Image.Image) -> dict:
    """Main entry point used by identity_matcher.py."""

    try:
        return analyze_faces(image)

    except Exception as exc:
        raise RuntimeError(
            f"Face detection failed: {str(exc)}"
        ) from exc
