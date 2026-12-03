import os
import boto3
from botocore.exceptions import (
    BotoCoreError,
    ClientError,
)
from dotenv import load_dotenv

load_dotenv()

AWS_REGION = os.getenv("AWS_DEFAULT_REGION", "ap-south-1")

AWS_ENABLED = (
    os.getenv("ENABLE_AWS_FACE_DETECTION", "false").lower()
    == "true"
)

_client = None


def get_rekognition_client():
    """
    Create the Rekognition client once and reuse it.
    Boto3 reads credentials from environment variables.
    """
    global _client

    if not AWS_ENABLED:
        return None

    if _client is None:
        _client = boto3.client(
            "rekognition",
            region_name=AWS_REGION,
        )

    return _client


def _validate_image_bytes(image_bytes: bytes, operation_name: str):
    if not image_bytes:
        raise ValueError("Image data is empty.")

    if len(image_bytes) > 5 * 1024 * 1024:
        raise ValueError(
            f"AWS Rekognition {operation_name} accepts image bytes "
            "up to 5 MB."
        )


def _format_bounding_boxes(box: dict, image_width: int, image_height: int):
    left = box.get("Left", 0)
    top = box.get("Top", 0)
    width = box.get("Width", 0)
    height = box.get("Height", 0)

    return (
        {
            "x": round(left * image_width),
            "y": round(top * image_height),
            "width": round(width * image_width),
            "height": round(height * image_height),
        },
        {
            "x": left,
            "y": top,
            "width": width,
            "height": height,
        },
    )


def detect_faces_with_aws(image_bytes: bytes, image_width: int, image_height: int):
    """
    Detect faces using Amazon Rekognition.

    Returns face bounding boxes in pixel coordinates,
    along with face confidence, landmarks, pose and quality.
    """

    if not AWS_ENABLED:
        return {
            "status": "disabled",
            "provider": None,
            "face_count": 0,
            "faces": [],
            "message": "AWS face detection is disabled.",
        }

    _validate_image_bytes(image_bytes, "DetectFaces")

    client = get_rekognition_client()

    try:
        response = client.detect_faces(
            Image={"Bytes": image_bytes},
            Attributes=["DEFAULT"],
        )

        faces = []

        for index, face in enumerate(response.get("FaceDetails", [])):
            bounding_box, normalized_box = _format_bounding_boxes(
                face.get("BoundingBox", {}),
                image_width,
                image_height,
            )

            faces.append({
                "person_id": f"person_{index + 1}",
                "person_label": f"Person {index + 1}",
                "bounding_box": bounding_box,
                "normalized_box": normalized_box,
                "confidence": face.get("Confidence"),
                "landmarks": face.get("Landmarks", []),
                "pose": face.get("Pose", {}),
                "quality": face.get("Quality", {}),
            })

        return {
            "status": "success",
            "provider": "Amazon Rekognition",
            "face_count": len(faces),
            "faces": faces,
            "message": "Face detection completed.",
        }

    except (ClientError, BotoCoreError) as exc:
        return {
            "status": "error",
            "provider": "Amazon Rekognition",
            "face_count": 0,
            "faces": [],
            "message": str(exc),
        }


def recognize_celebrities_with_aws(image_bytes: bytes, image_width: int, image_height: int):
    """
    Recognize celebrities using Amazon Rekognition.

    Returns celebrity details and unrecognized faces with bounding boxes
    in pixel coordinates, along with confidence, landmarks, pose and quality.
    """

    if not AWS_ENABLED:
        return {
            "status": "disabled",
            "provider": None,
            "celebrity_count": 0,
            "unrecognized_count": 0,
            "celebrities": [],
            "unrecognized_faces": [],
            "message": "AWS face detection is disabled.",
        }

    _validate_image_bytes(image_bytes, "RecognizeCelebrities")

    client = get_rekognition_client()

    try:
        response = client.recognize_celebrities(
            Image={"Bytes": image_bytes},
        )

        celebrities = []

        for index, celeb in enumerate(response.get("CelebrityFaces", [])):
            face = celeb.get("Face", {})
            bounding_box, normalized_box = _format_bounding_boxes(
                face.get("BoundingBox", {}),
                image_width,
                image_height,
            )

            celebrities.append({
                "person_id": f"celeb_{index + 1}",
                "celebrity_id": celeb.get("Id"),
                "name": celeb.get("Name"),
                "match_confidence": celeb.get("MatchConfidence"),
                "known_gender": celeb.get("KnownGender", {}).get("Type"),
                "urls": celeb.get("Urls", []),
                "bounding_box": bounding_box,
                "normalized_box": normalized_box,
                "confidence": face.get("Confidence"),
                "smile": face.get("Smile", {}),
                "emotions": face.get("Emotions", []),
                "landmarks": face.get("Landmarks", []),
                "pose": face.get("Pose", {}),
                "quality": face.get("Quality", {}),
            })

        unrecognized_faces = []

        for index, face in enumerate(response.get("UnrecognizedFaces", [])):
            bounding_box, normalized_box = _format_bounding_boxes(
                face.get("BoundingBox", {}),
                image_width,
                image_height,
            )

            unrecognized_faces.append({
                "person_id": f"unknown_{index + 1}",
                "person_label": f"Unknown Person {index + 1}",
                "bounding_box": bounding_box,
                "normalized_box": normalized_box,
                "confidence": face.get("Confidence"),
                "smile": face.get("Smile", {}),
                "landmarks": face.get("Landmarks", []),
                "pose": face.get("Pose", {}),
                "quality": face.get("Quality", {}),
            })

        return {
            "status": "success",
            "provider": "Amazon Rekognition",
            "celebrity_count": len(celebrities),
            "unrecognized_count": len(unrecognized_faces),
            "celebrities": celebrities,
            "unrecognized_faces": unrecognized_faces,
            "message": "Celebrity recognition completed.",
        }

    except (ClientError, BotoCoreError) as exc:
        return {
            "status": "error",
            "provider": "Amazon Rekognition",
            "celebrity_count": 0,
            "unrecognized_count": 0,
            "celebrities": [],
            "unrecognized_faces": [],
            "message": str(exc),
        }