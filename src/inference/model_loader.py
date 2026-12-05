
from pathlib import Path

import torch
import torch.nn as nn
import torchvision.models as tv_models
import segmentation_models_pytorch as smp


# ==========================================
# PROJECT CONFIGURATION
# ==========================================

PROJECT_ROOT = Path(__file__).resolve().parents[2]
MODEL_DIR = PROJECT_ROOT / "models"

DEVICE = torch.device(
    "cuda" if torch.cuda.is_available() else "cpu"
)


# ==========================================
# CHECKPOINT LOADER
# ==========================================

def load_checkpoint(path):

    if not path.exists():
        raise FileNotFoundError(
            f"Model checkpoint not found: {path}"
        )

    checkpoint = torch.load(
        path,
        map_location="cpu",
        weights_only=False
    )

    if "model_state_dict" not in checkpoint:
        raise ValueError(
            f"Invalid checkpoint format: {path}"
        )

    return checkpoint


# ==========================================
# CLASSIFIER ARCHITECTURE
# ==========================================

def create_classifier():

    model = tv_models.efficientnet_b0(
        weights=None
    )

    input_features = model.classifier[1].in_features

    model.classifier[1] = nn.Linear(
        input_features,
        2
    )

    return model


# ==========================================
# SEGMENTATION ARCHITECTURE
# ==========================================

def create_unet(number_of_classes):

    return smp.Unet(
        encoder_name="efficientnet-b0",
        encoder_weights=None,
        in_channels=3,
        classes=number_of_classes,
        activation=None
    )


# ==========================================
# CENTRAL MODEL LOADER
# ==========================================

class ModelLoader:

    def __init__(self):

        self.device = DEVICE

        self.cifake = None
        self.stylegan = None
        self.cocoglide = None
        self.celebamask = None

        self.metadata = {}

    def load_classifier(self, checkpoint_path, name):

        checkpoint = load_checkpoint(checkpoint_path)

        model = create_classifier()

        model.load_state_dict(
            checkpoint["model_state_dict"],
            strict=True
        )

        model = model.to(self.device)
        model.eval()

        self.metadata[name] = checkpoint

        print(f"{name} loaded successfully!")

        return model

    def load_segmentation(
        self,
        checkpoint_path,
        name,
        number_of_classes
    ):

        checkpoint = load_checkpoint(checkpoint_path)

        model = create_unet(number_of_classes)

        model.load_state_dict(
            checkpoint["model_state_dict"],
            strict=True
        )

        model = model.to(self.device)
        model.eval()

        self.metadata[name] = checkpoint

        print(f"{name} loaded successfully!")

        return model

    def load_all(self):

        print("Loading Deepfake Forensics models...")
        print("Device:", self.device)

        self.cifake = self.load_classifier(
            MODEL_DIR / "classifier" /
            "efficientnet_cifake_interpolated_candidate.pth",
            "CIFAKE"
        )

        self.stylegan = self.load_classifier(
            MODEL_DIR / "stylegan" /
            "efficientnet_stylegan_interpolated_candidate.pth",
            "StyleGAN"
        )

        self.cocoglide = self.load_segmentation(
            MODEL_DIR / "localization" /
            "cocoglide_unet_best.pth",
            "CoCoGlide",
            1
        )

        self.celebamask = self.load_segmentation(
            MODEL_DIR / "face_analysis" /
            "celebamask_final_model.pth",
            "CelebAMask-HQ",
            18
        )

        print("\nAll four models loaded successfully!")

        return self

    def get_status(self):

        return {
            "device": str(self.device),
            "cifake": self.cifake is not None,
            "stylegan": self.stylegan is not None,
            "cocoglide": self.cocoglide is not None,
            "celebamask": self.celebamask is not None
        }


# ==========================================
# GLOBAL INSTANCE
# ==========================================

model_loader = ModelLoader()
model_loader.load_all()
