"""In-memory job queue. One worker by default: the model is large and a CPU
reads one clip at a time. Results expire after an hour (the backend copies
them right away)."""

from __future__ import annotations

import tempfile
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

from .payload import CloneJob

JOB_TTL_SECONDS = 3600

Runner = Callable[[CloneJob, Path], dict]


@dataclass
class Job:
    id: str
    created_at: float
    result_path: Path
    status: str = "queued"
    error: str | None = None
    outcome: dict = field(default_factory=dict)


class JobQueue:
    def __init__(self, concurrency: int, runner: Runner, folder: Path | None = None) -> None:
        self.folder = folder or Path(tempfile.gettempdir()) / "uxideoar-voice-clone"
        self.folder.mkdir(parents=True, exist_ok=True)
        self.runner = runner
        self.jobs: dict[str, Job] = {}
        self.lock = threading.Lock()
        self.pool = ThreadPoolExecutor(max_workers=concurrency, thread_name_prefix="voice-clone")

    def submit(self, payload: CloneJob) -> Job:
        self._sweep()
        job_id = str(uuid.uuid4())
        job = Job(id=job_id, created_at=time.time(), result_path=self.folder / f"{job_id}.wav")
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

    def _run(self, job: Job, payload: CloneJob) -> None:
        job.status = "running"
        try:
            job.outcome = self.runner(payload, job.result_path)
            job.status = "done"
        except Exception as error:  # noqa: BLE001 - every failure is reported to the backend
            job.error = str(error)[:300] or error.__class__.__name__
            job.status = "failed"

    def _sweep(self) -> None:
        limit = time.time() - JOB_TTL_SECONDS
        with self.lock:
            stale = [job for job in self.jobs.values() if job.created_at < limit and job.status in ("done", "failed")]
            for job in stale:
                self.jobs.pop(job.id, None)
                job.result_path.unlink(missing_ok=True)
