"""Runs still jobs on the GPU with diffusers / transformers. Pipelines load on
first use and stay warm; the factories are injectable so tests never touch a
GPU or download weights."""

from __future__ import annotations

import io
import os
from pathlib import Path
from typing import Any, Callable

from .licenses import assert_usable
from .still_payload import EDIT_MODEL, MATTE_MODEL, TEXT_MODEL, StillJob

Loader = Callable[[str], Any]
_pipelines: dict[str, Any] = {}


def _load_text(repo: str) -> Any:
    import torch
    from diffusers import FluxPipeline

    pipe = FluxPipeline.from_pretrained(repo, torch_dtype=torch.bfloat16)
    pipe.enable_model_cpu_offload()
    return pipe


def _load_edit(repo: str) -> Any:
    import torch
    from diffusers import QwenImageEditPipeline

    pipe = QwenImageEditPipeline.from_pretrained(repo, torch_dtype=torch.bfloat16)
    pipe.enable_model_cpu_offload()
    return pipe


def _load_matte(repo: str) -> Any:
    import torch
    from transformers import AutoModelForImageSegmentation

    model = AutoModelForImageSegmentation.from_pretrained(repo, trust_remote_code=True)
    return model.to("cuda" if torch.cuda.is_available() else "cpu").eval()


LOADERS: dict[str, Loader] = {TEXT_MODEL: _load_text, EDIT_MODEL: _load_edit, MATTE_MODEL: _load_matte}


def pipeline(model: str, loaders: dict[str, Loader] | None = None) -> Any:
    repo = assert_usable(model)
    if model not in _pipelines:
        _pipelines[model] = (loaders or LOADERS)[model](repo)
    return _pipelines[model]


def _generator(seed: int | None) -> Any:
    if seed is None:
        return None
    try:
        import torch
    except ImportError:  # only in tests without torch
        return None
    return torch.Generator(device="cpu").manual_seed(seed)


def generate_image(job: StillJob, out_path: Path, loaders: dict[str, Loader] | None = None) -> dict:
    from PIL import Image

    pipe = pipeline(job.model, loaders)
    if job.model == EDIT_MODEL:
        reference = Image.open(io.BytesIO(job.references[0])).convert("RGB")
        result = pipe(image=reference, prompt=job.prompt, num_inference_steps=int(os.environ.get("GPU_EDIT_STEPS", "30")),
                      true_cfg_scale=4.0, generator=_generator(job.seed))
    else:
        result = pipe(prompt=job.prompt, width=job.width, height=job.height, num_inference_steps=4, guidance_scale=0.0,
                      generator=_generator(job.seed))
    result.images[0].save(out_path, format="PNG")
    return {"model": job.model, "seed": job.seed}


def matte(job: StillJob, out_path: Path, loaders: dict[str, Loader] | None = None) -> dict:
    """RGBA cut; cleanup, framing and validation stay in the CPU matte sidecar."""
    from PIL import Image

    model = pipeline(MATTE_MODEL, loaders)
    image = Image.open(io.BytesIO(job.references[0])).convert("RGB")
    mask = predict_mask(model, image)
    cut = image.copy()
    cut.putalpha(mask.resize(image.size))
    cut.save(out_path, format="PNG")
    return {"model": MATTE_MODEL}


def predict_mask(model: Any, image: Any) -> Any:
    if hasattr(model, "predict_mask"):
        return model.predict_mask(image)
    import torch
    from PIL import Image
    from torchvision import transforms

    prepare = transforms.Compose([
        transforms.Resize((1024, 1024)),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])
    device = next(model.parameters()).device
    with torch.no_grad():
        prediction = model(prepare(image).unsqueeze(0).to(device))[-1].sigmoid().cpu()[0].squeeze()
    return Image.fromarray((prediction.numpy() * 255).astype("uint8"))


def run_still(job: StillJob, out_path: Path, loaders: dict[str, Loader] | None = None) -> dict:
    return matte(job, out_path, loaders) if job.task == "matte" else generate_image(job, out_path, loaders)


def still_tasks_available(cuda: bool) -> list[str]:
    """`GPU_STILL_TASKS=0` turns them off on a card too small for FLUX / Qwen next to the video model."""
    if not cuda or os.environ.get("GPU_STILL_TASKS", "1") == "0":
        return []
    return ["avatar-image", "matte"]
