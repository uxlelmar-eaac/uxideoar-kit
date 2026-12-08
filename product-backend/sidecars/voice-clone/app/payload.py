"""Validation of a cloning job body. Pure, so it is tested without the model."""

from __future__ import annotations

import base64
import binascii
from dataclasses import dataclass

TASKS = ("clone-tts",)
LANGUAGES = ("es", "en", "pt", "fr", "it", "de")
MAX_TEXT_CHARS = 2_000
MAX_REFERENCE_BYTES = 10 * 1024 * 1024


class PayloadError(ValueError):
    pass


@dataclass(frozen=True)
class CloneJob:
    text: str
    language: str
    reference: bytes
    exaggeration: float
    cfg_weight: float


def _unit(value: object, fallback: float, low: float, high: float, name: str) -> float:
    if value is None:
        return fallback
    if not isinstance(value, (int, float)) or isinstance(value, bool):
        raise PayloadError(f"{name} must be a number.")
    if not low <= float(value) <= high:
        raise PayloadError(f"{name} must be between {low} and {high}.")
    return float(value)


def parse_payload(body: object) -> CloneJob:
    if not isinstance(body, dict) or body.get("task") not in TASKS:
        raise PayloadError("Unknown task.")
    text = body.get("text")
    if not isinstance(text, str) or not text.strip() or len(text) > MAX_TEXT_CHARS:
        raise PayloadError(f"text must have between 1 and {MAX_TEXT_CHARS} characters.")
    language = body.get("language", "es")
    if language not in LANGUAGES:
        raise PayloadError("Unsupported language.")
    encoded = body.get("referenceBase64")
    if not isinstance(encoded, str) or not encoded:
        raise PayloadError("referenceBase64 is required.")
    try:
        reference = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError) as error:
        raise PayloadError("referenceBase64 is not valid base64.") from error
    if not reference or len(reference) > MAX_REFERENCE_BYTES:
        raise PayloadError("The reference audio is empty or too large.")
    return CloneJob(
        text=text.strip(),
        language=language,
        reference=reference,
        exaggeration=_unit(body.get("exaggeration"), 0.5, 0.25, 1.0, "exaggeration"),
        cfg_weight=_unit(body.get("cfgWeight"), 0.5, 0.0, 1.0, "cfgWeight"),
    )


def split_sentences(text: str, limit: int = 240) -> list[str]:
    """Chatterbox drifts on long inputs: read sentence groups of at most `limit` characters."""
    pieces: list[str] = []
    current = ""
    for raw in text.replace("\n", " ").split(" "):
        word = raw.strip()
        if not word:
            continue
        candidate = f"{current} {word}".strip()
        if len(candidate) > limit and current:
            pieces.append(current)
            current = word
        else:
            current = candidate
        if current.endswith((".", "!", "?", "…")) and len(current) >= limit // 2:
            pieces.append(current)
            current = ""
    if current:
        pieces.append(current)
    return pieces
