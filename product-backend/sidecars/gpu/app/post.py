"""Post-processing with permissive tools: RIFE (rife-ncnn-vulkan, MIT) to
double the frame rate, Real-ESRGAN (realesrgan-ncnn-vulkan, BSD) to upscale,
and FFmpeg to land on the exact frame size, rate and length. Each step is
skipped when its binary is missing; FFmpeg then does the job alone."""

from __future__ import annotations

import os
import shutil
import subprocess
from pathlib import Path

TIMEOUT = 1800


def _tool(env: str, name: str) -> str | None:
    configured = os.environ.get(env, "").strip()
    return configured if configured and Path(configured).exists() else shutil.which(name)


def run(args: list[str], timeout: int = TIMEOUT, cwd: str | None = None) -> None:
    done = subprocess.run(args, capture_output=True, text=True, timeout=timeout, cwd=cwd)
    if done.returncode != 0:
        tail = (done.stderr or done.stdout).strip().splitlines()[-1:] or ["no output"]
        raise RuntimeError(f"{Path(args[0]).name} failed: {tail[0][:250]}")


def probe_seconds(path: Path) -> float | None:
    try:
        out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                             capture_output=True, text=True, timeout=60, check=True).stdout.strip()
        return round(float(out), 3)
    except (subprocess.SubprocessError, ValueError, OSError):
        return None


def frames_to_dir(video: Path, folder: Path) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    run(["ffmpeg", "-v", "error", "-y", "-i", str(video), str(folder / "%08d.png")])


def interpolate(frames: Path, out: Path) -> bool:
    rife = _tool("RIFE_BIN", "rife-ncnn-vulkan")
    if rife is None:
        return False
    out.mkdir(parents=True, exist_ok=True)
    model = os.environ.get("RIFE_MODEL", "rife-v4.6")
    run([rife, "-i", str(frames), "-o", str(out), "-m", str(Path(rife).parent / model)])
    return True


def upscale(frames: Path, out: Path, scale: int) -> bool:
    esrgan = _tool("REALESRGAN_BIN", "realesrgan-ncnn-vulkan")
    if esrgan is None or scale < 2:
        return False
    out.mkdir(parents=True, exist_ok=True)
    model = os.environ.get("REALESRGAN_MODEL", "realesr-animevideov3")
    run([esrgan, "-i", str(frames), "-o", str(out), "-n", model, "-s", str(min(4, scale))])
    return True


def finish(source: Path, source_fps: float, out: Path, width: int, height: int, fps: int, seconds: float) -> float:
    """Scales and crops to the frame, retimes to `fps`, and stretches up to 1.3x toward `seconds`."""
    pattern = source.is_dir()
    length = len(list(source.glob("*.png"))) / source_fps if pattern else probe_seconds(source) or seconds
    stretch = min(1.3, max(1.0, seconds / length)) if length > 0 else 1.0
    inputs = ["-framerate", f"{source_fps}", "-i", str(source / "%08d.png")] if pattern else ["-i", str(source)]
    filters = (
        f"setpts={stretch:.4f}*PTS,scale={width}:{height}:force_original_aspect_ratio=increase:flags=lanczos,"
        f"crop={width}:{height},fps={fps},format=yuv420p"
    )
    run(["ffmpeg", "-v", "error", "-y", *inputs, "-vf", filters, "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "18",
         "-movflags", "+faststart", "-t", f"{seconds:.3f}", str(out)])
    return probe_seconds(out) or seconds


def polish(raw: Path, raw_fps: float, work: Path, out: Path, width: int, height: int, fps: int, seconds: float) -> float:
    """Raw model clip to the delivered clip: optional RIFE and Real-ESRGAN, then FFmpeg."""
    frames = work / "frames"
    frames_to_dir(raw, frames)
    current, current_fps = frames, raw_fps
    if raw_fps < fps and interpolate(current, work / "rife"):
        current, current_fps = work / "rife", raw_fps * 2
    first = next(iter(sorted(current.glob("*.png"))), None)
    if first is not None:
        probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "stream=width,height", "-of", "csv=p=0", str(first)],
                               capture_output=True, text=True, timeout=30)
        produced = [int(part) for part in probe.stdout.strip().split(",") if part.isdigit()]
        if len(produced) == 2:
            scale = round(max(width / produced[0], height / produced[1]))
            if scale >= 2 and upscale(current, work / "esrgan", scale):
                current = work / "esrgan"
    return finish(current, current_fps, out, width, height, fps, seconds)
