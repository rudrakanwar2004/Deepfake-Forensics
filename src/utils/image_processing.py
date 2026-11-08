from PIL import Image
from io import BytesIO

def decode_image(image_bytes: bytes) -> Image.Image:
    image = Image.open(BytesIO(image_bytes))
    image.load()
    return image.convert("RGB")
