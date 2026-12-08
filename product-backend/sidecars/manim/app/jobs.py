"""In-memory job queue. Each job renders in a child process with a time
limit; results expire after an hour (the backend copies them right away)."""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

from .payload import DiagramJob

JOB_TTL_SECONDS = 3600
RENDER_TIMEOUT_SECONDS = 600

Runner = Callable[[DiagramJob, Path], dict]


@dataclass
class Job:
    id: str
    created_at: float
    result_path: Path
    status: str = "queued"
    error: str | None = None
    outcome: dict = field(default_factory=dict)


def subprocess_runner(job: DiagramJob, out_path: Path) -> dict:
    job_file = out_path.with_suffix(".json")
    job_file.write_text(json.dumps(job.to_json()), encoding="utf-8")
    try:
        done = subprocess.run(
            [sys.executable, "-m", "app.render_job", str(job_file), str(out_path)],
            capture_output=True, text=True, timeout=RENDER_TIMEOUT_SECONDS, cwd=Path(__file__).resolve().parent.parent,
        )
    finally:
        job_file.unlink(missing_ok=True)
    if done.returncode != 0:
        detail = (done.stderr or done.stdout).strip().splitlines()[-1:] or ["no output"]
        raise RuntimeError(f"manim failed: {detail[0][:250]}")
    return json.loads(done.stdout.strip().splitlines()[-1])


class JobQueue:
    def __init__(self, concurrency: int, runner: Runner = subprocess_runner, folder: Path | None = None) -> None:
        self.folder = folder or Path(tempfile.gettempdir()) / "uxideoar-manim"
        self.folder.mkdir(parents=True, exist_ok=True)
        self.runner = runner
        self.jobs: dict[str, Job] = {}
        self.lock = threading.Lock()
        self.pool = ThreadPoolExecutor(max_workers=concurrency, thread_name_prefix="manim")

    def submit(self, payload: DiagramJob) -> Job:
        self._sweep()
        job_id = str(uuid.uuid4())
        job = Job(id=job_id, created_at=time.time(), result_path=self.folder / f"{job_id}.mp4")
        with self.lock:
            self.jobs[job_id] = job
        self.pool.submit(self._run, job, payload)
        return job

    def get(self, job_id: str) -> Job | None:
        with self.lock:
            return self.jobs.get(job_id)

    @property
    def pending(self) -> int:
        with self.lock:
            return sum(1 for job in self.jobs.values() if job.status in ("queued", "running"))

    def _run(self, job: Job, payload: DiagramJob) -> None:
        job.status = "running"
        try:
            job.outcome = self.runner(payload, job.result_path)
            job.status = "done"
        except Exception as error:  # noqa: BLE001 - every failure is reported to the backend
            job.error = str(error)[:300]
            job.status = "failed"

    def _sweep(self) -> None:
        limit = time.time() - JOB_TTL_SECONDS
        with self.lock:
            stale = [job for job in self.jobs.values() if job.created_at < limit and job.status in ("done", "failed")]
            for job in stale:
                self.jobs.pop(job.id, None)
                job.result_path.unlink(missing_ok=True)
