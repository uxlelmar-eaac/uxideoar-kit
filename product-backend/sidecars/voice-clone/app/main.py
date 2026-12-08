"""Local voice cloning sidecar, same protocol as the render sidecars:

    POST /v1/jobs              { task: "clone-tts", text, language, referenceBase64 } -> 202 { id }
    GET  /v1/jobs/{id}         -> { status, error?, seconds? }
    GET  /v1/jobs/{id}/result  -> audio/wav
    GET  /health               -> { ok, tasks[], device, modelLoaded, model, license }

A bearer token is required when VOICE_CLONE_TOKEN is set (always in the image)."""

from __future__ import annotations

import hmac
import os
import threading

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse

from .engine import MODEL_ID, MODEL_LICENSE, CloneEngine, engine_installed
from .jobs import JobQueue, Runner
from .payload import TASKS, PayloadError, parse_payload


def create_app(
    token: str = "",
    concurrency: int = 1,
    runner: Runner | None = None,
    ready: bool | None = None,
    engine: CloneEngine | None = None,
) -> FastAPI:
    app = FastAPI(title="uxideoar-voice-clone", docs_url=None, redoc_url=None, openapi_url=None)
    model = engine or CloneEngine()
    queue = JobQueue(concurrency, runner or model.synthesize)
    is_ready = ready if ready is not None else engine_installed()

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
        return {
            "ok": is_ready,
            "tasks": list(TASKS) if is_ready else [],
            "pending": queue.pending,
            "device": model.device,
            "modelLoaded": model.loaded,
            "model": MODEL_ID,
            "license": MODEL_LICENSE,
        }

    @app.post("/v1/jobs", status_code=202, dependencies=[Depends(authorized)])
    async def submit(request: Request) -> dict:
        if not is_ready:
            raise HTTPException(status_code=503, detail="The cloning model is not installed.")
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
            raise HTTPException(status_code=409, detail="The audio is not ready.")
        return FileResponse(job.result_path, media_type="audio/wav")

    if is_ready and engine is None and os.environ.get("VOICE_CLONE_PRELOAD") == "1":
        # Loading takes ~20 s on CPU; doing it now keeps the first preview short.
        threading.Thread(target=model.load, name="voice-clone-preload", daemon=True).start()
    return app


def _positive_int(value: str | None, fallback: int) -> int:
    try:
        parsed = int(value or "")
    except ValueError:
        return fallback
    return parsed if parsed > 0 else fallback


def required_token(name: str) -> str:
    """The image sets SIDECAR_REQUIRE_TOKEN=1: an open cloner would read any voice for anyone."""
    token = os.environ.get(name, "").strip()
    if not token and os.environ.get("SIDECAR_REQUIRE_TOKEN") == "1":
        raise SystemExit(f"{name} is required (set it in the backend .env).")
    return token


app = create_app(
    token=required_token("VOICE_CLONE_TOKEN"),
    concurrency=_positive_int(os.environ.get("VOICE_CLONE_CONCURRENCY"), 1),
)
