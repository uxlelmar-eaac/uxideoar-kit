"""Job bodies sent by the Uxideoar backend: SidecarSceneEngine (gpu-video,
gpu-avatar) and OpenGpuVideoAdapter (the open-gpu provider of AI mode)."""

from __future__ import annotations

import base64
import binascii
from dataclasses import dataclass
from typing import Any

TASKS = ("text-to-video", "image-to-video", "avatar")
STYLES = ("cinematic", "anime", "3d", "clay", "cartoon", "watercolor", "realistic")
MAX_MEDIA_BYTES = 25 * 1024 * 1024


class PayloadError(ValueError):
    pass


@dataclass(frozen=True)
class Media:
    data: bytes
    mime_type: str


@dataclass(frozen=True)
class GpuJob:
    task: str
    model: str
    prompt: str
    style: str
    width: int
    height: int
    seconds: float
    frames_per_second: int
    image: Media | None
    audio: Media | None


def _number_in(value: Any, low: float, high: float, name: str) -> float:
    try:
        parsed = float(value)
    except (TypeError, ValueError) as error:
        raise PayloadError(f"{name} must be a number.") from error
    if not (low <= parsed <= high):
        raise PayloadError(f"{name} must be between {low:g} and {high:g}.")
    return parsed


def _even_side(value: Any, name: str) -> int:
    side = round(_number_in(value, 64, 3840, name))
    return side - side % 2


def _media(value: Any, kind: str) -> Media | None:
    if not isinstance(value, dict) or not isinstance(value.get("data"), str) or not value["data"]:
        return None
    try:
        data = base64.b64decode(value["data"], validate=True)
    except (binascii.Error, ValueError) as error:
        raise PayloadError(f"The {kind} is not base64.") from error
    if len(data) > MAX_MEDIA_BYTES:
        raise PayloadError(f"The {kind} is too large.")
    mime_type = value.get("mimeType") if isinstance(value.get("mimeType"), str) else ""
    if not mime_type.startswith(f"{kind}/"):
        raise PayloadError(f"The {kind} has no {kind} mime type.")
    return Media(data=data, mime_type=mime_type)


def _size_of(body: dict) -> tuple[int, int]:
    if body.get("width") is not None and body.get("height") is not None:
        return _even_side(body["width"], "width"), _even_side(body["height"], "height")
    return {"9:16": (720, 1280), "1:1": (960, 960)}.get(str(body.get("aspectRatio")), (1280, 720))


def parse_payload(body: Any, default_video_model: str, default_avatar_model: str) -> GpuJob:
    if not isinstance(body, dict):
        raise PayloadError("The job body must be an object.")
    task = body.get("task")
    if task not in TASKS:
        raise PayloadError(f"Unknown task. Known tasks: {', '.join(TASKS)}.")
    image = _media(body.get("image"), "image")
    audio = _media(body.get("audio"), "audio")
    if task in ("image-to-video", "avatar") and image is None:
        raise PayloadError(f"The {task} task needs an image.")
    if task == "avatar" and audio is None:
        raise PayloadError("The avatar task needs the scene narration.")
    prompt = body.get("prompt") if isinstance(body.get("prompt"), str) else body.get("text") if isinstance(body.get("text"), str) else ""
    if task == "text-to-video" and not prompt.strip():
        raise PayloadError("The text-to-video task needs a prompt.")
    width, height = _size_of(body)
    model = body.get("model") if isinstance(body.get("model"), str) and body.get("model") else (
        default_avatar_model if task == "avatar" else default_video_model)
    return GpuJob(
        task=task,
        model=model,
        prompt=prompt.strip()[:1500],
        style=body.get("style") if body.get("style") in STYLES else "cinematic",
        width=width,
        height=height,
        seconds=_number_in(body.get("seconds", 5), 1, 120, "seconds"),
        frames_per_second=round(_number_in(body.get("framesPerSecond", 30), 12, 60, "framesPerSecond")),
        image=image,
        audio=audio,
    )
