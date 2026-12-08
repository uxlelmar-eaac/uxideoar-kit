"""Edge cleanup and common framing of a matted shot (plan, "Fondo transparente
sin marco", steps 3 and 4). Pure numpy on RGBA uint8 arrays."""

from __future__ import annotations

import numpy as np
from scipy import ndimage

CANVAS = 1024
# Share of the canvas the subject's height takes, and the fixed top margin, by framing.
# The same values for every shot of an avatar keep scale and head line steady.
SUBJECT_HEIGHT = {"bust": 0.86, "half": 0.88, "full": 0.9}
TOP_MARGIN = 0.06
# Bust and half-body shots are cut at the chest or waist on purpose: they sit on the bottom edge.
BOTTOM_ANCHORED = {"bust", "half"}
ALPHA_FLOOR = 8


def parse_hex(color: str) -> tuple[int, int, int]:
    value = color.lstrip("#")
    if len(value) != 6:
        raise ValueError("backdrop must be #RRGGBB")
    return int(value[0:2], 16), int(value[2:4], 16), int(value[4:6], 16)


def decontaminate(rgba: np.ndarray, backdrop: tuple[int, int, int]) -> np.ndarray:
    """Removes the backdrop colour bleeding into semi-transparent edge pixels (halo)."""
    out = rgba.astype(np.float32)
    alpha = out[..., 3:4] / 255.0
    edge = (alpha > 0.02) & (alpha < 0.98)
    back = np.array(backdrop, dtype=np.float32).reshape(1, 1, 3)
    safe = np.clip(alpha, 0.05, 1.0)
    clean = (out[..., :3] - (1.0 - safe) * back) / safe
    out[..., :3] = np.where(edge, np.clip(clean, 0, 255), out[..., :3])
    return out.astype(np.uint8)


def refine_alpha(rgba: np.ndarray) -> np.ndarray:
    """Erodes the alpha by 1 px, softens it and drops near-zero dust."""
    out = rgba.copy()
    alpha = out[..., 3]
    eroded = ndimage.grey_erosion(alpha, size=(3, 3))
    softened = ndimage.uniform_filter(eroded.astype(np.float32), size=3)
    softened = np.minimum(softened, alpha.astype(np.float32))
    softened[softened < ALPHA_FLOOR] = 0
    out[..., 3] = softened.astype(np.uint8)
    out[out[..., 3] == 0, :3] = 0
    return out


def keep_main_subject(rgba: np.ndarray, min_share: float = 0.02) -> np.ndarray:
    """Clears loose islands (background leftovers) that are small next to the main subject."""
    out = rgba.copy()
    labels, count = ndimage.label(out[..., 3] > 0)
    if count <= 1:
        return out
    sizes = ndimage.sum(np.ones_like(labels), labels, index=range(1, count + 1))
    biggest = float(max(sizes))
    for index, size in enumerate(sizes, start=1):
        if size < biggest * min_share:
            out[labels == index] = 0
    return out


def content_box(rgba: np.ndarray) -> tuple[int, int, int, int] | None:
    """(left, top, right, bottom) of the visible pixels, exclusive end; None when empty."""
    ys, xs = np.nonzero(rgba[..., 3] > 0)
    if len(xs) == 0:
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def resize_rgba(rgba: np.ndarray, width: int, height: int) -> np.ndarray:
    from PIL import Image

    image = Image.fromarray(rgba, "RGBA")
    return np.asarray(image.resize((max(1, width), max(1, height)), Image.LANCZOS))


def frame_on_canvas(rgba: np.ndarray, framing: str, canvas: int = CANVAS) -> np.ndarray:
    """Crops to the subject and places it on a square canvas with a fixed scale and head line."""
    box = content_box(rgba)
    if box is None:
        return np.zeros((canvas, canvas, 4), dtype=np.uint8)
    left, top, right, bottom = box
    subject = rgba[top:bottom, left:right]
    height, width = subject.shape[:2]
    target_height = SUBJECT_HEIGHT.get(framing, 0.88) * canvas
    scale = min(target_height / height, (canvas * 0.94) / width)
    new_w, new_h = max(1, round(width * scale)), max(1, round(height * scale))
    scaled = resize_rgba(subject, new_w, new_h)
    out = np.zeros((canvas, canvas, 4), dtype=np.uint8)
    x = (canvas - new_w) // 2
    if framing in BOTTOM_ANCHORED:
        y = canvas - new_h
    else:
        y = round(TOP_MARGIN * canvas)
    y = max(0, min(y, canvas - new_h))
    out[y : y + new_h, x : x + new_w] = scaled
    return out


def clean_shot(rgba: np.ndarray, framing: str, backdrop: tuple[int, int, int] | None) -> np.ndarray:
    """The full chain after the matte: halo, alpha, islands, framing."""
    out = decontaminate(rgba, backdrop) if backdrop else rgba
    out = refine_alpha(out)
    out = keep_main_subject(out)
    return frame_on_canvas(out, framing)
