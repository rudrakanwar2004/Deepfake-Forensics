
import torch
import torch.nn.functional as F
from PIL import Image

from torchvision import transforms
from torchvision.transforms import InterpolationMode

from src.inference.model_loader import model_loader


# ==========================================
# CLASSIFIER PREPROCESSING
# ==========================================

CLASSIFIER_TRANSFORM = transforms.Compose([
    transforms.Resize(
        (96, 96),
        interpolation=InterpolationMode.BILINEAR
    ),
    transforms.ToTensor(),
    transforms.Normalize(
        mean=[0.485, 0.456, 0.406],
        std=[0.229, 0.224, 0.225]
    )
])


# ==========================================
# PREDICTION FUNCTION
# ==========================================

def predict_classifier(image: Image.Image, model_name: str):

    if model_name == "cifake":
        model = model_loader.cifake
        class_names = ["FAKE", "REAL"]

    elif model_name == "stylegan":
        model = model_loader.stylegan
        class_names = ["Fake", "Real"]

    else:
        raise ValueError(
            f"Unknown classifier: {model_name}"
        )

    if model is None:
        raise RuntimeError(
            f"{model_name} model is not loaded."
        )

    image = image.convert("RGB")

    input_tensor = CLASSIFIER_TRANSFORM(image)
    input_tensor = input_tensor.unsqueeze(0).to(
        model_loader.device
    )

    model.eval()

    with torch.inference_mode():
        logits = model(input_tensor)
        probabilities = F.softmax(logits, dim=1)[0]

    results = {
        class_names[index]: round(
            probabilities[index].item() * 100, 2
        )
        for index in range(len(class_names))
    }

    return results


# ==========================================
# TEST BOTH CLASSIFIERS
# ==========================================

def predict_both_classifiers(image: Image.Image):

    cifake_results = predict_classifier(image, "cifake")
    stylegan_results = predict_classifier(image, "stylegan")

    # 1. Get individual model predictions
    cifake_prediction = (
        "FAKE"
        if cifake_results["FAKE"] >= cifake_results["REAL"]
        else "REAL"
    )

    stylegan_prediction = (
        "FAKE"
        if stylegan_results["Fake"] >= stylegan_results["Real"]
        else "REAL"
    )

    # 2. Calculate average scores
    average_fake = round(
        (cifake_results["FAKE"] + stylegan_results["Fake"]) / 2,
        2
    )

    average_real = round(
        (cifake_results["REAL"] + stylegan_results["Real"]) / 2,
        2
    )

    # 3. Check whether both models agree
    models_agree = cifake_prediction == stylegan_prediction

    # 4. Generate unified prediction
    unified_prediction = (
        cifake_prediction if models_agree else "UNCERTAIN"
    )

    # 5. Return complete classification results
    return {
        "cifake": {
            **cifake_results,
            "prediction": cifake_prediction
        },
        "stylegan": {
            **stylegan_results,
            "prediction": stylegan_prediction
        },
        "aggregate": {
            "FAKE": average_fake,
            "REAL": average_real,
            "prediction": unified_prediction,
            "models_agree": models_agree
        }
    }

