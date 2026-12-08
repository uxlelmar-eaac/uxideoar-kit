"""Chatterbox Multilingual (MIT, Resemble AI) loaded once and kept in memory.
Runs on CUDA when there is a GPU and on CPU otherwise (slower, same output).
The weights download on first use to HF_HOME, outside the repository."""

from __future__ import annotations

import importlib.util
import os
import tempfile
import threading
from pathlib import Path

from .payload import CloneJob, split_sentences

MODEL_ID = "chatterbox-multilingual"
MODEL_LICENSE = "MIT"
PAUSE_SECONDS = 0.18


def engine_installed() -> bool:
    return importlib.util.find_spec("chatterbox") is not None and importlib.util.find_spec("torch") is not None


class CloneEngine:
    def __init__(self) -> None:
        self._model = None
        self._lock = threading.Lock()
        self.device = "cpu"

    @property
    def loaded(self) -> bool:
        return self._model is not None

    def load(self):
        with self._lock:
            if self._model is None:
                import torch
                from chatterbox.mtl_tts import ChatterboxMultilingualTTS

                self.device = "cuda" if torch.cuda.is_available() else "cpu"
                if self.device == "cpu":
                    threads = int(os.environ.get("VOICE_CLONE_THREADS", "0") or 0)
                    torch.set_num_threads(threads if threads > 0 else max(1, (os.cpu_count() or 2) - 2))
                self._model = ChatterboxMultilingualTTS.from_pretrained(device=self.device)
            return self._model

    def synthesize(self, job: CloneJob, out_path: Path) -> dict:
        import numpy as np
        import soundfile as sf

        model = self.load()
        with tempfile.NamedTemporaryFile(suffix=".audio", delete=False) as handle:
            handle.write(job.reference)
            reference_path = handle.name
        try:
            parts = []
            silence = np.zeros(int(model.sr * PAUSE_SECONDS), dtype=np.float32)
            for sentence in split_sentences(job.text):
                wav = model.generate(
                    sentence,
                    language_id=job.language,
                    audio_prompt_path=reference_path,
                    exaggeration=job.exaggeration,
                    cfg_weight=job.cfg_weight,
                )
                parts.extend([wav.squeeze(0).detach().cpu().numpy().astype(np.float32), silence])
        finally:
            Path(reference_path).unlink(missing_ok=True)
        audio = np.concatenate(parts[:-1]) if parts else silence
        sf.write(str(out_path), audio, model.sr, subtype="PCM_16")
        return {"seconds": round(len(audio) / model.sr, 3)}
