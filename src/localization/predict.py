
import cv2
import numpy as np
import torch
from PIL import Image
from torchvision import transforms
from torchvision.transforms import InterpolationMode

from src.inference.model_loader import model_loader


LOCALIZATION_TRANSFORM = transforms.Compose([
    transforms.Resize(
        (256, 256),
        interpolation=InterpolationMode.BILINEAR
    ),
    transforms.ToTensor(),
    transforms.Normalize(
        mean=[0.485, 0.456, 0.406],
        std=[0.229, 0.224, 0.225]
    )
])


def predict_localization(image: Image.Image):
    model = model_loader.cocoglide

    if model is None:
        raise RuntimeError("CoCoGlide model is not loaded.")

    original_width, original_height = image.size
    image = image.convert("RGB")

    input_tensor = LOCALIZATION_TRANSFORM(image)
    input_tensor = input_tensor.unsqueeze(0).to(model_loader.device)

    model.eval()

    with torch.inference_mode():
        logits = model(input_tensor)
        probability_map = torch.sigmoid(logits)[0, 0]

    probability_map = probability_map.cpu().numpy()

    threshold = 0.30

    binary_mask = (probability_map >= threshold).astype(np.uint8)

    # Resize the mask to the original image dimensions.
    binary_mask = cv2.resize(
        binary_mask,
        (original_width, original_height),
        interpolation=cv2.INTER_NEAREST
    )

    # Find connected manipulated regions.
    contours, _ = cv2.findContours(
        binary_mask,
        cv2.RETR_EXTERNAL,
        cv2.CHAIN_APPROX_SIMPLE
    )

    bounding_boxes = []

    for contour in contours:
        x, y, width, height = cv2.boundingRect(contour)

        if width * height < 100:
            continue

        bounding_boxes.append({
            "x": int(x),
            "y": int(y),
            "width": int(width),
            "height": int(height)
        })

    manipulated_pixels = int(np.count_nonzero(binary_mask))
    total_pixels = int(binary_mask.size)

    return {
        "manipulation_detected": manipulated_pixels > 0,
        "manipulated_percentage": round(
            (manipulated_pixels / total_pixels) * 100, 2
        ),
        "bounding_boxes": bounding_boxes,
        "mask": binary_mask
    }
