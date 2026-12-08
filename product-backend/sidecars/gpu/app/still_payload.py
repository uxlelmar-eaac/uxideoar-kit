"""Still-image jobs for avatars (ADR-004): `avatar-image` (FLUX.1-schnell from
text, Qwen-Image-Edit with references) and `matte` (BiRefNet cut). Bodies come
from GpuAvatarRoute and MatteClient in the backend."""

from __future__ import annotations

import base64
import binascii
from dataclasses import dataclass
from typing import Any

from .payload import PayloadError

STILL_TASKS = ("avatar-image", "matte")
TEXT_MODEL = "flux.1-schnell"
EDIT_MODEL = "qwen-image-edit"
MATTE_MODEL = "birefnet"
MAX_IMAGE_BYTES = 15 * 1024 * 1024
MAX_REFERENCES = 4


@dataclass(frozen=True)
class StillJob:
    task: str
    model: str
    prompt: str
    references: tuple[bytes, ...]
    seed: int | None
    width: int
    height: int

    @property
    def is_still(self) -> bool:
        return True


def _image(value: Any, name: str) -> bytes:
    if not isinstance(value, str) or not value:
        raise PayloadError(f"{name} must be a base64 image.")
    try:
        data = base64.b64decode(value, validate=True)
    except (binascii.Error, ValueError) as error:
        raise PayloadError(f"{name} is not base64.") from error
    if len(data) > MAX_IMAGE_BYTES:
        raise PayloadError(f"{name} is too large.")
    if not (data.startswith(b"\x89PNG") or data.startswith(b"\xff\xd8\xff") or data[8:12] == b"WEBP"):
        raise PayloadError(f"{name} is not a PNG, JPEG or WebP image.")
    return data


def _side(value: Any) -> int:
    try:
        side = int(value)
    except (TypeError, ValueError):
        return 1024
    return max(256, min(2048, side - side % 16))


def parse_still_payload(body: Any) -> StillJob:
    if not isinstance(body, dict) or body.get("task") not in STILL_TASKS:
        raise PayloadError(f"Still tasks: {', '.join(STILL_TASKS)}.")
    if body["task"] == "matte":
        return StillJob("matte", MATTE_MODEL, "", (_image(body.get("imageBase64"), "imageBase64"),), None, 1024, 1024)
    prompt = body.get("prompt") if isinstance(body.get("prompt"), str) else ""
    if not prompt.strip():
        raise PayloadError("The avatar-image task needs a prompt.")
    raw_refs = body.get("referencesBase64") if isinstance(body.get("referencesBase64"), list) else []
    references = tuple(_image(item, "referencesBase64[]") for item in raw_refs[:MAX_REFERENCES])
    requested = body.get("model") if isinstance(body.get("model"), str) else ""
    model = requested if requested in (TEXT_MODEL, EDIT_MODEL) else (EDIT_MODEL if references else TEXT_MODEL)
    if model == EDIT_MODEL and not references:
        model = TEXT_MODEL
    seed = body.get("seed")
    return StillJob(
        task="avatar-image",
        model=model,
        prompt=prompt.strip()[:2000],
        references=references,
        seed=int(seed) if isinstance(seed, (int, float)) and not isinstance(seed, bool) else None,
        width=_side(body.get("width", 1024)),
        height=_side(body.get("height", 1024)),
    )
