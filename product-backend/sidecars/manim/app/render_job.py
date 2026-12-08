"""Renders one job in its own process (Manim keeps global config):

    python -m app.render_job <job.json> <out.mp4>

Prints one JSON line with the clip's real length."""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path


def probe_seconds(path: Path) -> float | None:
    try:
        output = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
            capture_output=True, text=True, timeout=30, check=True,
        ).stdout.strip()
        return round(float(output), 3)
    except (subprocess.SubprocessError, ValueError, OSError):
        return None


def exact_length(produced: Path, out_path: Path, frames: int) -> None:
    """Manim may drop the last frame of the hold; repeat it so the clip has exactly `frames`."""
    try:
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-i", str(produced), "-vf", "tpad=stop_mode=clone:stop_duration=1",
             "-frames:v", str(frames), "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
             "-movflags", "+faststart", "-an", str(out_path)],
            capture_output=True, timeout=300, check=True,
        )
    except (subprocess.SubprocessError, OSError):
        shutil.move(str(produced), out_path)


def render(job_path: Path, out_path: Path) -> dict:
    from manim import tempconfig

    from .payload import DiagramJob
    from .scenes import DiagramScene
    from .theme import palette_for

    job = DiagramJob.from_json(json.loads(job_path.read_text(encoding="utf-8")))
    with tempfile.TemporaryDirectory(prefix="manim-") as media:
        settings = {
            "pixel_width": job.width,
            "pixel_height": job.height,
            "frame_rate": job.frames_per_second,
            "frame_height": 8.0,
            "frame_width": 8.0 * job.width / job.height,
            "background_color": palette_for(job.visual_style_id).background,
            "media_dir": media,
            "output_file": "clip",
            "disable_caching": True,
            "verbosity": "ERROR",
            "progress_bar": "none",
            "write_to_movie": True,
            "format": "mp4",
        }
        with tempconfig(settings):
            scene = DiagramScene(job)
            scene.render()
            produced = Path(scene.renderer.file_writer.movie_file_path)
        exact_length(produced, out_path, round(job.seconds * job.frames_per_second))
    return {"seconds": probe_seconds(out_path) or job.seconds, "framesPerSecond": job.frames_per_second}


if __name__ == "__main__":
    print(json.dumps(render(Path(sys.argv[1]), Path(sys.argv[2]))))
