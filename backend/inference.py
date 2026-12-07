import json
from pathlib import Path
from threading import Lock

import numpy as np
from PIL import Image
from tensorflow import keras

MODEL_DIR = Path(__file__).resolve().parent / "models"
MODEL_PATH = MODEL_DIR / "fruit_model.keras"
METADATA_PATH = MODEL_DIR / "metadata.json"
with METADATA_PATH.open(encoding="utf-8") as file:
    metadata = json.load(file)

CLASS_NAMES = metadata["classes"]
HEIGHT, WIDTH, CHANNELS = metadata["input_shape"]
CLASS_MAPPING = {
    "freshapples": ("apple", "fresh"),
    "freshbanana": ("banana", "fresh"),
    "freshoranges": ("orange", "fresh"),
    "rottenapples": ("apple", "rotten"),
    "rottenbanana": ("banana", "rotten"),
    "rottenoranges": ("orange", "rotten"),
}
if CHANNELS != 3 or set(CLASS_NAMES) != set(CLASS_MAPPING):
    raise ValueError("Unsupported model metadata")

# Loaded once per server process; incompatible artifacts fail startup.
model = keras.models.load_model(MODEL_PATH, compile=False)
if tuple(model.input_shape[1:]) != (HEIGHT, WIDTH, CHANNELS):
    raise ValueError("Model input shape does not match metadata")
if model.output_shape[-1] != len(CLASS_NAMES):
    raise ValueError("Model output shape does not match metadata")
_prediction_lock = Lock()


def predict_image(image: Image.Image) -> dict:
    with image.convert("RGB") as rgb:
        with rgb.resize((WIDTH, HEIGHT), Image.Resampling.BILINEAR) as resized:
            # Normalization is embedded in the CNN: preserve 0-255 values.
            batch = np.asarray(resized, dtype=np.float32)[None, ...]
    with _prediction_lock:
        probabilities = np.asarray(model(batch, training=False))[0]
    if (probabilities.shape != (len(CLASS_NAMES),)
            or not np.all(np.isfinite(probabilities))
            or np.any(probabilities < 0) or np.any(probabilities > 1)
            or not np.isclose(probabilities.sum(), 1, atol=1e-4)):
        raise RuntimeError("Model returned invalid probabilities")
    index = int(np.argmax(probabilities))
    fruit, quality = CLASS_MAPPING[CLASS_NAMES[index]]
    return {"fruit": fruit, "quality": quality,
            "confidence": float(probabilities[index])}
