"""Runs one GPU job end to end: model, then RIFE / Real-ESRGAN / FFmpeg; avatar stills skip the post chain."""

from __future__ import annotations

import tempfile
from pathlib import Path

from . import avatar, video
from .still import run_still, still_tasks_available
from .licenses import assert_usable
from .payload import GpuJob
from .still_payload import StillJob
from .post import polish


def render(job: GpuJob | StillJob, out_path: Path) -> dict:
    assert_usable(job.model)
    if isinstance(job, StillJob):
        return run_still(job, out_path)
    with tempfile.TemporaryDirectory(prefix="gpu-job-") as folder:
        work = Path(folder)
        if job.task == "avatar":
            raw, raw_fps = avatar.talking_head(job, work)
        else:
            raw = work / "raw.mp4"
            raw_fps = video.generate(job, raw)
        seconds = polish(raw, raw_fps, work, out_path, job.width, job.height, job.frames_per_second, job.seconds)
    return {"seconds": seconds, "framesPerSecond": job.frames_per_second}


def tasks_available(video_model: str, avatar_model: str) -> list[str]:
    if not video.cuda_ready():
        return []
    tasks: list[str] = ["text-to-video", "image-to-video"] if _usable(video_model) else []
    if _usable(avatar_model) and avatar.available(avatar_model):
        tasks.append("avatar")
    return tasks + still_tasks_available(True)


def _usable(model: str) -> bool:
    try:
        assert_usable(model)
        return True
    except RuntimeError:
        return False
