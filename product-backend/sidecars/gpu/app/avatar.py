"""Talking-head presenters from a portrait and the scene narration:
InfiniteTalk (Apache-2.0) or MuseTalk 1.5 (MIT, with its MIT face detector,
never InsightFace weights). Both ship as research repos with their own
inference scripts, installed in the image under /opt; the command lines are
templates so a new release only changes the environment, not this code."""

from __future__ import annotations

import json
import os
import shlex
from pathlib import Path

from .licenses import assert_usable
from .payload import GpuJob
from .post import run

DEFAULTS = {
    "infinitetalk": {
        "dir": "/opt/InfiniteTalk",
        "cmd": (
            "python generate_infinitetalk.py --ckpt_dir weights/Wan2.1-I2V-14B-480P --wav2vec_dir weights/chinese-wav2vec2-base "
            "--infinitetalk_dir weights/InfiniteTalk/single/infinitetalk.safetensors --input_json {input_json} "
            "--size infinitetalk-480 --sample_steps 40 --mode streaming --motion_frame 9 --save_file {output_stem}"
        ),
        "fps": 25.0,
    },
    "musetalk-1.5": {
        "dir": "/opt/MuseTalk",
        "cmd": (
            "python -m scripts.inference --inference_config {input_yaml} --result_dir {output_dir} "
            "--unet_model_path models/musetalkV15/unet.pth --unet_config models/musetalkV15/musetalk.json --version v15"
        ),
        "fps": 25.0,
    },
}


def _setting(model: str, key: str) -> str:
    env = f"{model.upper().replace('-', '_').replace('.', '_')}_{key.upper()}"
    return os.environ.get(env, "").strip() or str(DEFAULTS[model][key])


def available(model: str) -> bool:
    return model in DEFAULTS and Path(_setting(model, "dir")).is_dir()


def talking_head(job: GpuJob, work: Path) -> tuple[Path, float]:
    """Runs the presenter model and returns its raw clip and frame rate."""
    model = job.model if job.model in DEFAULTS else "infinitetalk"
    assert_usable(model)
    if not available(model):
        raise RuntimeError(f"The {model} repository is not installed on this worker.")
    portrait = work / ("portrait.png" if "png" in job.image.mime_type else "portrait.jpg")
    portrait.write_bytes(job.image.data)
    voice = work / "voice.wav"
    voice.write_bytes(job.audio.data)
    output_dir = work / "avatar"
    output_dir.mkdir(parents=True, exist_ok=True)
    input_json = work / "input.json"
    input_json.write_text(json.dumps({
        "prompt": job.prompt or "A presenter speaks to the camera with natural expressions and small head movements.",
        "cond_video": str(portrait),
        "cond_audio": {"person1": str(voice)},
    }), encoding="utf-8")
    input_yaml = work / "input.yaml"
    input_yaml.write_text(f"task_0:\n  video_path: \"{portrait}\"\n  audio_path: \"{voice}\"\n", encoding="utf-8")
    command = _setting(model, "cmd").format(
        input_json=shlex.quote(str(input_json)),
        input_yaml=shlex.quote(str(input_yaml)),
        output_dir=shlex.quote(str(output_dir)),
        output_stem=shlex.quote(str(output_dir / "clip")),
    )
    run(shlex.split(command), timeout=3600, cwd=_setting(model, "dir"))
    produced = sorted(output_dir.rglob("*.mp4"), key=lambda path: path.stat().st_mtime)
    if not produced:
        raise RuntimeError(f"{model} produced no clip.")
    return produced[-1], float(_setting(model, "fps"))
