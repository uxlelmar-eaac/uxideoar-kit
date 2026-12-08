"""HTTP surface shared by every Uxideoar render sidecar:

    POST /v1/jobs              { task, ...payload } -> 202 { id }
    GET  /v1/jobs/{id}         -> { status, error?, seconds?, framesPerSecond? }
    GET  /v1/jobs/{id}/result  -> video/mp4 (image/png for avatar-image and matte)
    GET  /health               -> { ok, tasks[] }

Jobs run one at a time on the GPU, in this process, so loaded pipelines stay
warm. A bearer token is required when GPU_TOKEN is set."""

from __future__ import annotations

import hmac
import os
import tempfile
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse

from .licenses import BlockedModelError, assert_usable
from .payload import GpuJob, PayloadError, parse_payload
from .still_payload import STILL_TASKS, StillJob, parse_still_payload

JOB_TTL_SECONDS = 3600
Runner = Callable[["GpuJob | StillJob", Path], dict]


@dataclass
class Job:
    id: str
    created_at: float
    result_path: Path
    status: str = "queued"
    error: str | None = None
    outcome: dict = field(default_factory=dict)


def create_app(token: str, runner: Runner, tasks: Callable[[], list[str]], video_model: str, avatar_model: str) -> FastAPI:
    app = FastAPI(title="uxideoar-gpu", docs_url=None, redoc_url=None, openapi_url=None)
    folder = Path(tempfile.gettempdir()) / "uxideoar-gpu"
    folder.mkdir(parents=True, exist_ok=True)
    jobs: dict[str, Job] = {}
    lock = threading.Lock()
    pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="gpu")

    def authorized(authorization: str = Header(default="")) -> None:
        if not token:
            return
        given = authorization[7:] if authorization.startswith("Bearer ") else ""
        if not hmac.compare_digest(given.encode(), token.encode()):
            raise HTTPException(status_code=401, detail="Missing or wrong token.")

    def run(job: Job, payload: GpuJob | StillJob) -> None:
        job.status = "running"
        try:
            job.outcome = runner(payload, job.result_path)
            job.status = "done"
        except Exception as error:  # noqa: BLE001 - every failure is reported to the backend
            job.error = str(error)[:300]
            job.status = "failed"

    def sweep() -> None:
        limit = time.time() - JOB_TTL_SECONDS
        with lock:
            for job in [job for job in jobs.values() if job.created_at < limit and job.status in ("done", "failed")]:
                jobs.pop(job.id, None)
                job.result_path.unlink(missing_ok=True)

    @app.exception_handler(HTTPException)
    async def http_error(_: Request, error: HTTPException) -> JSONResponse:
        return JSONResponse({"error": error.detail}, status_code=error.status_code)

    @app.get("/health")
    def health() -> dict:
        offered = tasks()
        with lock:
            pending = sum(1 for job in jobs.values() if job.status in ("queued", "running"))
        return {"ok": bool(offered), "tasks": offered, "pending": pending, "videoModel": video_model, "avatarModel": avatar_model}

    @app.post("/v1/jobs", status_code=202, dependencies=[Depends(authorized)])
    async def submit(request: Request) -> dict:
        try:
            body = await request.json()
            still = isinstance(body, dict) and body.get("task") in STILL_TASKS
            payload = parse_still_payload(body) if still else parse_payload(body, video_model, avatar_model)
            assert_usable(payload.model)
        except (PayloadError, ValueError, BlockedModelError) as error:
            raise HTTPException(status_code=400, detail=str(error) or "The job body is not valid.") from error
        if payload.task not in tasks():
            raise HTTPException(status_code=503, detail=f"This worker cannot run {payload.task} right now.")
        sweep()
        job_id = str(uuid.uuid4())
        job = Job(id=job_id, created_at=time.time(), result_path=folder / f"{job_id}.{'png' if still else 'mp4'}")
        with lock:
            jobs[job.id] = job
        pool.submit(run, job, payload)
        return {"id": job.id}

    @app.get("/v1/jobs/{job_id}", dependencies=[Depends(authorized)])
    def status(job_id: str) -> dict:
        job = jobs.get(job_id)
        if job is None:
            raise HTTPException(status_code=404, detail="Unknown job.")
        body: dict = {"status": job.status}
        if job.error:
            body["error"] = job.error
        if job.status == "done":
            body.update(job.outcome)
        return body

    @app.get("/v1/jobs/{job_id}/result", dependencies=[Depends(authorized)])
    def result(job_id: str) -> FileResponse:
        job = jobs.get(job_id)
        if job is None:
            raise HTTPException(status_code=404, detail="Unknown job.")
        if job.status != "done":
            raise HTTPException(status_code=409, detail="The clip is not ready.")
        media_type = "image/png" if job.result_path.suffix == ".png" else "video/mp4"
        return FileResponse(job.result_path, media_type=media_type)

    return app


def _production_app() -> FastAPI:
    from .worker import render, tasks_available

    video_model = os.environ.get("GPU_VIDEO_MODEL", "wan2.2-ti2v-5b").strip()
    avatar_model = os.environ.get("GPU_AVATAR_MODEL", "infinitetalk").strip()
    cache: dict[str, object] = {}

    def tasks() -> list[str]:
        if "tasks" not in cache:
            cache["tasks"] = tasks_available(video_model, avatar_model)
        return list(cache["tasks"])  # type: ignore[arg-type]

    token = os.environ.get("GPU_TOKEN", "").strip()
    # The image sets SIDECAR_REQUIRE_TOKEN=1: an open GPU worker would take jobs from any container.
    if not token and os.environ.get("SIDECAR_REQUIRE_TOKEN") == "1":
        raise SystemExit("GPU_TOKEN is required (set GPU_WORKER_TOKEN in the backend .env).")
    return create_app(token, render, tasks, video_model, avatar_model)


if os.environ.get("UXIDEOAR_GPU_NO_APP") != "1":
    app = _production_app()
