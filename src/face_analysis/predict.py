
import torch
import numpy as np
from PIL import Image
from torchvision import transforms
from torchvision.transforms import InterpolationMode

from src.inference.model_loader import model_loader


FACE_TRANSFORM = transforms.Compose([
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


def predict_facial_regions(image: Image.Image):
    model = model_loader.celebamask

    if model is None:
        raise RuntimeError("CelebAMask-HQ model is not loaded.")

    image = image.convert("RGB")

    input_tensor = FACE_TRANSFORM(image)
    input_tensor = input_tensor.unsqueeze(0).to(model_loader.device)

    model.eval()

    with torch.inference_mode():
        logits = model(input_tensor)
        probabilities = torch.sigmoid(logits)[0]

    probabilities = probabilities.cpu().numpy()

    class_names = model_loader.metadata.get(
        "celebamask", {}
    ).get(
        "class_names",
        [
            "cloth", "ear_r", "eye_g", "hair", "hat",
            "l_brow", "l_ear", "l_eye", "l_lip", "mouth",
            "neck", "neck_l", "nose", "r_brow", "r_ear",
            "r_eye", "skin", "u_lip"
        ]
    )

    regions = {}

    for index, class_name in enumerate(class_names):
        mask = (probabilities[index] >= 0.5).astype(np.uint8)

        regions[class_name] = {
            "detected": bool(np.any(mask)),
            "pixel_percentage": round(
                float(mask.mean() * 100), 2
            ),
            "mask": mask
        }

    return regions
