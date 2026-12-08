"""HTTP surface shared by every Uxideoar render sidecar:

    POST /v1/jobs              { task, ...payload } -> 202 { id }
    GET  /v1/jobs/{id}         -> { status, error?, seconds?, framesPerSecond? }
    GET  /v1/jobs/{id}/result  -> video/mp4
    GET  /health               -> { ok, tasks[] }

A bearer token is required when MANIM_TOKEN is set."""

from __future__ import annotations

import hmac
import os
import shutil

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse

from .jobs import JobQueue, Runner, subprocess_runner
from .payload import TASKS, PayloadError, parse_payload


def create_app(token: str = "", concurrency: int = 2, runner: Runner = subprocess_runner, ready: bool | None = None) -> FastAPI:
    app = FastAPI(title="uxideoar-manim", docs_url=None, redoc_url=None, openapi_url=None)
    queue = JobQueue(concurrency, runner)
    is_ready = ready if ready is not None else shutil.which("ffmpeg") is not None

    def authorized(authorization: str = Header(default="")) -> None:
        if not token:
            return
        given = authorization[7:] if authorization.startswith("Bearer ") else ""
        if not hmac.compare_digest(given.encode(), token.encode()):
            raise HTTPException(status_code=401, detail="Missing or wrong token.")

    @app.exception_handler(HTTPException)
    async def http_error(_: Request, error: HTTPException) -> JSONResponse:
        return JSONResponse({"error": error.detail}, status_code=error.status_code)

    @app.get("/health")
    def health() -> dict:
        return {"ok": is_ready, "tasks": list(TASKS) if is_ready else [], "pending": queue.pending, "latex": shutil.which("latex") is not None}

    @app.post("/v1/jobs", status_code=202, dependencies=[Depends(authorized)])
    async def submit(request: Request) -> dict:
        if not is_ready:
            raise HTTPException(status_code=503, detail="FFmpeg is not available.")
        try:
            payload = parse_payload(await request.json())
        except (PayloadError, ValueError) as error:
            raise HTTPException(status_code=400, detail=str(error) or "The job body is not valid.") from error
        return {"id": queue.submit(payload).id}

    @app.get("/v1/jobs/{job_id}", dependencies=[Depends(authorized)])
    def status(job_id: str) -> dict:
        job = queue.get(job_id)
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
        job = queue.get(job_id)
        if job is None:
            raise HTTPException(status_code=404, detail="Unknown job.")
        if job.status != "done":
            raise HTTPException(status_code=409, detail="The clip is not ready.")
        return FileResponse(job.result_path, media_type="video/mp4")

    return app


def _positive_int(value: str | None, fallback: int) -> int:
    try:
        parsed = int(value or "")
    except ValueError:
        return fallback
    return parsed if parsed > 0 else fallback


def required_token(name: str) -> str:
    """The image sets SIDECAR_REQUIRE_TOKEN=1: an open renderer would take jobs from any container."""
    token = os.environ.get(name, "").strip()
    if not token and os.environ.get("SIDECAR_REQUIRE_TOKEN") == "1":
        raise SystemExit(f"{name} is required (set it in the backend .env).")
    return token


app = create_app(
    token=required_token("MANIM_TOKEN"),
    concurrency=_positive_int(os.environ.get("MANIM_CONCURRENCY"), 2),
)
