"""Likeness of a shot to the anchor (plan, "Parecido con el ancla"). DINOv2
small (Apache-2.0, ONNX export) embeddings on the cropped character; when
the model file is missing, a colour and shape signature keeps working."""

from __future__ import annotations

import os
import threading

import numpy as np
from PIL import Image

EMBEDDER_PATH = os.environ.get(
    "MATTE_EMBEDDER_PATH",
    os.path.join(os.environ.get("U2NET_HOME", os.path.expanduser("~/.u2net")), "dinov2-small-quantized.onnx"),
)
MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)
# Head share of the subject box for kinds with a face: the likeness looks at the face first.
HEAD_SHARE = 0.45
FACE_KINDS = {"realistic", "illustrated", "3d"}


def focus_crop(image: Image.Image, kind: str) -> Image.Image:
    """The character on neutral grey, cropped to its box (to its head for faces)."""
    rgba = image.convert("RGBA")
    box = rgba.getchannel("A").getbbox() or (0, 0, rgba.width, rgba.height)
    left, top, right, bottom = box
    if kind in FACE_KINDS:
        bottom = top + max(1, int((bottom - top) * HEAD_SHARE))
    crop = rgba.crop((left, top, right, bottom))
    grey = Image.new("RGBA", crop.size, (127, 127, 127, 255))
    grey.alpha_composite(crop)
    return grey.convert("RGB")


class LikenessScorer:
    def __init__(self, model_path: str = EMBEDDER_PATH) -> None:
        self._path = model_path
        self._session = None
        self._lock = threading.Lock()

    @property
    def method(self) -> str:
        return "dinov2-small" if os.path.exists(self._path) else "signature"

    def _embed_dino(self, image: Image.Image) -> np.ndarray:
        import onnxruntime as ort

        with self._lock:
            if self._session is None:
                self._session = ort.InferenceSession(self._path, providers=["CPUExecutionProvider"])
        pixels = np.asarray(image.resize((224, 224), Image.BICUBIC), dtype=np.float32) / 255.0
        pixels = ((pixels - MEAN) / STD).transpose(2, 0, 1)[None]
        name = self._session.get_inputs()[0].name
        output = self._session.run(None, {name: pixels})[0]
        vector = output[0, 0] if output.ndim == 3 else output[0]
        return vector / (np.linalg.norm(vector) + 1e-8)

    @staticmethod
    def _embed_signature(image: Image.Image) -> np.ndarray:
        small = np.asarray(image.resize((16, 16), Image.BILINEAR), dtype=np.float32) / 255.0
        hist = np.concatenate([np.histogram(small[..., c], bins=8, range=(0, 1))[0] for c in range(3)]).astype(np.float32)
        vector = np.concatenate([small.mean(axis=2).ravel() - 0.5, hist / (hist.sum() + 1e-8)])
        return vector / (np.linalg.norm(vector) + 1e-8)

    def score(self, anchor: Image.Image, shot: Image.Image, kind: str) -> tuple[float, str]:
        """Cosine similarity clipped to 0..1, and the method used."""
        a, b = focus_crop(anchor, kind), focus_crop(shot, kind)
        method = self.method
        embed = self._embed_dino if method == "dinov2-small" else self._embed_signature
        value = float(np.dot(embed(a), embed(b)))
        return max(0.0, min(1.0, value)), method
