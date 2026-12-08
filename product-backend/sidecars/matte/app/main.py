"""Avatar matte sidecar: background removal, cleanup, common framing,
transparency validation and likeness to the anchor. CPU only.

    POST /v1/matte       raw image body, ?framing=bust&backdrop=%2300B140
                         -> { pngBase64, valid, reasons[], model, width, height }
    POST /v1/similarity  { anchorBase64, shotBase64, kind } -> { score, method }
    GET  /health         -> { ok, tasks[], model, fallback, loaded[], willUse, embedder }

A bearer token is required when MATTE_TOKEN is set."""

from __future__ import annotations

import base64
import binascii
import hmac
import os

import numpy as np
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse

from .cleanup import clean_shot, parse_hex
from .matte import (
    FALLBACK_MODEL,
    PRIMARY_MODEL,
    MatteEngine,
    decode_image,
    encode_png,
    memory_free_mb,
    models_that_fit,
)
from .similarity import LikenessScorer
from .validate import subject_cut_reasons, validate_shot

TASKS = ("matte", "similarity")
FRAMINGS = {"bust", "half", "full"}
MAX_BODY_BYTES = 12 * 1024 * 1024


def already_transparent(image) -> bool:
    """Providers that return a real alpha channel skip the model."""
    if "A" not in image.getbands():
        return False
    alpha = np.asarray(image.getchannel("A"))
    return float((alpha < 10).mean()) > 0.05


def create_app(token: str = "", engine: MatteEngine | None = None, scorer: LikenessScorer | None = None) -> FastAPI:
    app = FastAPI(title="uxideoar-matte", docs_url=None, redoc_url=None, openapi_url=None)
    model = engine or MatteEngine()
    likeness = scorer or LikenessScorer()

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
            "ok": True,
            "tasks": list(TASKS),
            "model": PRIMARY_MODEL,
            "fallback": FALLBACK_MODEL,
            "loaded": model.loaded,
            "willUse": models_that_fit((PRIMARY_MODEL, FALLBACK_MODEL), memory_free_mb())[0],
            "embedder": likeness.method,
        }

    @app.post("/v1/matte", dependencies=[Depends(authorized)])
    async def matte(request: Request, framing: str = "bust", backdrop: str = "") -> dict:
        body = await request.body()
        if not body or len(body) > MAX_BODY_BYTES:
            raise HTTPException(status_code=413, detail="Image missing or larger than 12 MB.")
        if framing not in FRAMINGS:
            raise HTTPException(status_code=400, detail="framing must be bust, half or full.")
        try:
            image = decode_image(body)
            back = parse_hex(backdrop) if backdrop else None
        except (OSError, ValueError) as error:
            raise HTTPException(status_code=400, detail=f"Unreadable input: {error}") from error
        if already_transparent(image):
            cut, used = np.asarray(image.convert("RGBA")).copy(), "provider-alpha"
        else:
            cut, used = model.remove_background(image)
        reasons = subject_cut_reasons(cut[..., 3], framing)
        framed = clean_shot(cut, framing, back)
        reasons += validate_shot(framed, framing)
        return {
            "pngBase64": base64.b64encode(encode_png(framed)).decode(),
            "valid": not reasons,
            "reasons": reasons,
            "model": used,
            "width": int(framed.shape[1]),
            "height": int(framed.shape[0]),
        }

    @app.post("/v1/similarity", dependencies=[Depends(authorized)])
    async def similarity(request: Request) -> dict:
        payload = await request.json()
        try:
            anchor = decode_image(base64.b64decode(payload["anchorBase64"], validate=True))
            shot = decode_image(base64.b64decode(payload["shotBase64"], validate=True))
        except (KeyError, TypeError, binascii.Error, OSError) as error:
            raise HTTPException(status_code=400, detail="anchorBase64 and shotBase64 must be images.") from error
        score, method = likeness.score(anchor, shot, str(payload.get("kind", "illustrated")))
        return {"score": round(score, 4), "method": method}

    return app


app = create_app(token=os.environ.get("MATTE_TOKEN", ""))
