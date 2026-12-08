"""Open video models through Diffusers (Apache-2.0). Pipelines load lazily
and stay in memory; one GPU job runs at a time. Style LoRAs trained in-house
live in GPU_LORA_DIR as <style>.safetensors and are applied per job."""

from __future__ import annotations

import io
import os
import threading
from pathlib import Path

from .licenses import assert_usable
from .payload import GpuJob

STYLE_PROMPTS = {
    "cinematic": "cinematic lighting, film grain, shallow depth of field",
    "anime": "anime style, cel shading, clean line art",
    "3d": "3D animated film style, soft global illumination",
    "clay": "claymation, stop motion, handmade clay textures",
    "cartoon": "2D cartoon, flat colours, bold outlines",
    "watercolor": "watercolor painting, soft washes, paper texture",
    "realistic": "photorealistic, natural light, high detail",
}
NEGATIVE = "blurry, low quality, distorted, watermark, text, logo, extra limbs, deformed hands, flicker"
MODEL_FPS = {"wan2.2-ti2v-5b": 24, "wan2.2-i2v-a14b": 16, "wan2.2-t2v-a14b": 16}
MAX_FRAMES = {"wan2.2-ti2v-5b": 121, "wan2.2-i2v-a14b": 81, "wan2.2-t2v-a14b": 81}

_pipelines: dict[tuple[str, str], object] = {}
_lock = threading.Lock()


def generation_size(model: str, width: int, height: int) -> tuple[int, int]:
    """Model-native size in the frame's orientation (multiples of 32)."""
    long_side, short_side = (1280, 704) if model == "wan2.2-ti2v-5b" else (832, 480)
    return (long_side, short_side) if width >= height else (short_side, long_side)


def frame_count(model: str, seconds: float) -> int:
    """Frames the model renders: 4k+1, capped at what the model was trained on."""
    fps = MODEL_FPS.get(model, 16)
    wanted = max(17, min(MAX_FRAMES.get(model, 81), round(seconds * fps)))
    return ((wanted - 1) // 4) * 4 + 1


def _pipeline(model: str, with_image: bool):
    import torch
    from diffusers import AutoencoderKLWan, WanImageToVideoPipeline, WanPipeline

    key = (model, "i2v" if with_image else "t2v")
    with _lock:
        if key in _pipelines:
            return _pipelines[key]
        repo = assert_usable(model)
        if with_image and model == "wan2.2-t2v-a14b":
            repo = assert_usable("wan2.2-i2v-a14b")
        vae = AutoencoderKLWan.from_pretrained(repo, subfolder="vae", torch_dtype=torch.float32)
        kind = WanImageToVideoPipeline if with_image and model != "wan2.2-ti2v-5b" else WanPipeline
        pipe = kind.from_pretrained(repo, vae=vae, torch_dtype=torch.bfloat16)
        if os.environ.get("GPU_CPU_OFFLOAD", "1") == "1":
            pipe.enable_model_cpu_offload()
        else:
            pipe.to("cuda")
        _pipelines[key] = pipe
        return pipe


def _apply_style(pipe, style: str) -> None:
    folder = Path(os.environ.get("GPU_LORA_DIR", "/models/loras"))
    lora = folder / f"{style}.safetensors"
    try:
        pipe.unload_lora_weights()
    except Exception:  # noqa: BLE001 - nothing loaded yet
        pass
    if lora.exists():
        pipe.load_lora_weights(str(folder), weight_name=lora.name, adapter_name=style)


def generate(job: GpuJob, raw_path: Path) -> float:
    """Writes the model's raw clip and returns its frame rate."""
    import torch
    from diffusers.utils import export_to_video
    from PIL import Image

    model = job.model if job.model in MODEL_FPS else "wan2.2-ti2v-5b"
    width, height = generation_size(model, job.width, job.height)
    with_image = job.task == "image-to-video" and job.image is not None
    pipe = _pipeline(model, with_image)
    _apply_style(pipe, job.style)
    prompt = f"{job.prompt}. {STYLE_PROMPTS.get(job.style, '')}".strip()
    arguments = dict(prompt=prompt, negative_prompt=NEGATIVE, height=height, width=width, num_frames=frame_count(model, job.seconds),
                     guidance_scale=5.0, num_inference_steps=int(os.environ.get("GPU_STEPS", "40")),
                     generator=torch.Generator(device="cpu").manual_seed(abs(hash(prompt)) % (2**31)))
    if with_image:
        still = Image.open(io.BytesIO(job.image.data)).convert("RGB")
        arguments["image"] = still.resize((width, height), Image.LANCZOS)
    frames = pipe(**arguments).frames[0]
    fps = MODEL_FPS.get(model, 16)
    export_to_video(frames, str(raw_path), fps=fps)
    return float(fps)


def cuda_ready() -> bool:
    try:
        import torch
    except ImportError:
        return False
    return bool(torch.cuda.is_available())
