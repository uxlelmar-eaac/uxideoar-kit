"""Background removal with BiRefNet (MIT) through rembg (MIT), on CPU. The
lite weights by default to fit a machine without GPU; rembg's small U2-Net
(u2netp, Apache-2.0) is the fallback. Models load on first use and unload
after MATTE_IDLE_SECONDS so the RAM is free between avatars."""

from __future__ import annotations

import io
import os
import threading
import time

import numpy as np
from PIL import Image

PRIMARY_MODEL = os.environ.get("MATTE_MODEL", "birefnet-general-lite")
FALLBACK_MODEL = os.environ.get("MATTE_FALLBACK_MODEL", "u2netp")
IDLE_SECONDS = float(os.environ.get("MATTE_IDLE_SECONDS", "300"))
# On a machine short of RAM, free the model right after each image.
UNLOAD_AFTER_EACH = os.environ.get("MATTE_UNLOAD_AFTER_EACH", "0") == "1"
# Licence manifest ids (backend model-license.manifest.ts) for each rembg model name.
MODEL_LICENSE_IDS = {
    "birefnet-general-lite": "birefnet",
    "birefnet-general": "birefnet",
    "birefnet-portrait": "birefnet",
    "u2netp": "u2net",
    "u2net": "u2net",
    "isnet-general-use": "isnet-general-use",
}
MAX_INPUT_SIDE = 2048
# Peak RSS of one 1024 px cut on CPU plus a margin, measured 2026-11-20 (BiRefNet lite 6.8 GB, u2netp 0.5 GB).
# A model whose peak does not fit the memory left is skipped: past the limit the kernel kills
# the whole server mid-request instead of raising MemoryError.
MODEL_PEAK_MB = {
    "birefnet-general-lite": 7500,
    "birefnet-general": 9000,
    "birefnet-portrait": 9000,
    "u2netp": 600,
    "u2net": 1200,
    "isnet-general-use": 1500,
}
CGROUP_LIMIT_FILES = ("/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes")
CGROUP_USAGE_FILES = ("/sys/fs/cgroup/memory.current", "/sys/fs/cgroup/memory/memory.usage_in_bytes")


def _read_bytes(paths: tuple[str, ...]) -> int | None:
    for path in paths:
        try:
            raw = open(path).read().strip()
        except OSError:
            continue
        if raw.isdigit() and int(raw) < 1 << 60:
            return int(raw)
    return None


def _available_host_mb() -> int | None:
    try:
        for line in open("/proc/meminfo"):
            if line.startswith("MemAvailable:"):
                return int(line.split()[1]) // 1024
    except OSError:
        pass
    return None


def memory_free_mb() -> int | None:
    """Memory this process can still take: the container limit minus its use, capped by the host."""
    budgets = []
    limit = _read_bytes(CGROUP_LIMIT_FILES)
    if limit is not None:
        budgets.append((limit - (_read_bytes(CGROUP_USAGE_FILES) or 0)) // (1024 * 1024))
    host = _available_host_mb()
    if host is not None:
        budgets.append(host)
    return min(budgets) if budgets else None


def models_that_fit(names: tuple[str, ...], free_mb: int | None) -> list[str]:
    """The models to try in order; the last one is always kept so a cut is still attempted."""
    if free_mb is None:
        return list(names)
    fitting = [name for name in names if MODEL_PEAK_MB.get(name, 0) <= free_mb]
    return fitting or [names[-1]]


class MatteEngine:
    def __init__(self) -> None:
        self._sessions: dict[str, object] = {}
        self._lock = threading.Lock()
        self._last_use = 0.0
        self._sweeper = threading.Thread(target=self._sweep, daemon=True)
        self._sweeper.start()

    @property
    def loaded(self) -> list[str]:
        return list(self._sessions)

    def _session(self, name: str):
        if name not in MODEL_LICENSE_IDS:
            raise ValueError(f"model {name} is not in the licence manifest")
        if name not in self._sessions:
            import onnxruntime as ort
            from rembg import new_session

            options = ort.SessionOptions()
            # Without the arena and memory patterns BiRefNet lite peaks far lower on CPU.
            options.enable_cpu_mem_arena = False
            options.enable_mem_pattern = False
            self._sessions[name] = new_session(name, sess_opts=options)
        return self._sessions[name]

    def _sweep(self) -> None:
        while True:
            time.sleep(30)
            with self._lock:
                if self._sessions and time.time() - self._last_use > IDLE_SECONDS:
                    self._sessions.clear()

    def remove_background(self, image: Image.Image) -> tuple[np.ndarray, str]:
        """RGBA array of the subject, and the model that cut it."""
        from rembg import remove

        image = image.convert("RGB")
        if max(image.size) > MAX_INPUT_SIDE:
            image.thumbnail((MAX_INPUT_SIDE, MAX_INPUT_SIDE))
        with self._lock:
            self._last_use = time.time()
            for name in models_that_fit((PRIMARY_MODEL, FALLBACK_MODEL), memory_free_mb()):
                try:
                    cut = remove(image, session=self._session(name), post_process_mask=True)
                    if UNLOAD_AFTER_EACH:
                        self._sessions.clear()
                    return np.asarray(cut.convert("RGBA")).copy(), name
                except MemoryError:
                    self._sessions.pop(name, None)
                except Exception:  # noqa: BLE001 - any model failure falls back to the next one
                    if name == FALLBACK_MODEL:
                        raise
            raise RuntimeError("no matte model could run")


def decode_image(data: bytes) -> Image.Image:
    image = Image.open(io.BytesIO(data))
    image.load()
    return image


def encode_png(rgba: np.ndarray) -> bytes:
    buffer = io.BytesIO()
    Image.fromarray(rgba, "RGBA").save(buffer, format="PNG", optimize=True)
    return buffer.getvalue()
