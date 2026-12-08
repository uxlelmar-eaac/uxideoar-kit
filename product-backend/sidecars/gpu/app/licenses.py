"""The worker's copy of the backend licence manifest
(src/modules/render/domain/model-license.manifest.ts, same ids). A model is
loaded only when it is allowed, or conditional and opted in by the
deployment through GPU_LICENSE_OPT_INS (comma separated ids)."""

from __future__ import annotations

import os

ALLOWED = {
    "wan2.2-ti2v-5b": "Wan-AI/Wan2.2-TI2V-5B-Diffusers",
    "wan2.2-i2v-a14b": "Wan-AI/Wan2.2-I2V-A14B-Diffusers",
    "wan2.2-t2v-a14b": "Wan-AI/Wan2.2-T2V-A14B-Diffusers",
    "wan2.1-i2v-14b-480p": "Wan-AI/Wan2.1-I2V-14B-480P",
    "chinese-wav2vec2-base": "TencentGameMate/chinese-wav2vec2-base",
    "infinitetalk": "MeiGen-AI/InfiniteTalk",
    "musetalk-1.5": "TMElyralab/MuseTalk",
    "rife-ncnn-vulkan": "nihui/rife-ncnn-vulkan",
    "realesrgan-ncnn-vulkan": "xinntao/Real-ESRGAN",
    "qwen-image-edit": "Qwen/Qwen-Image-Edit",
    "flux.1-schnell": "black-forest-labs/FLUX.1-schnell",
    "birefnet": "ZhengPeng7/BiRefNet",
    "dinov2-small": "facebook/dinov2-small",
}

CONDITIONAL = {
    "ltx-2": "Lightricks/LTX-2",
}

BLOCKED = {
    "remotion", "hunyuan-video", "framepack", "open-sora-2", "stable-video-diffusion", "cogvideox-5b", "minimax-h3",
    "wav2lip", "insightface-models", "codeformer", "gimm-vfi", "wan2gp", "sonic",
    "flux.1-kontext-dev", "flux.1-dev", "bria-rmbg-2.0",
}


class BlockedModelError(RuntimeError):
    pass


def opt_ins() -> set[str]:
    return {item.strip() for item in os.environ.get("GPU_LICENSE_OPT_INS", "").split(",") if item.strip()}


def is_usable(model_id: str) -> bool:
    if model_id in BLOCKED:
        return False
    if model_id in ALLOWED:
        return True
    return model_id in CONDITIONAL and model_id in opt_ins()


def assert_usable(model_id: str) -> str:
    """Returns the repository of the model, or raises when its licence does not allow it here."""
    if not is_usable(model_id):
        raise BlockedModelError(f"The model {model_id} is not allowed by the licence manifest.")
    return ALLOWED.get(model_id) or CONDITIONAL[model_id]
