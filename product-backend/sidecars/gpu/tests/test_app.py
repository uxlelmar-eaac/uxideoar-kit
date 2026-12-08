import base64
import os
import time
import unittest
from pathlib import Path

os.environ["UXIDEOAR_GPU_NO_APP"] = "1"

from fastapi.testclient import TestClient  # noqa: E402

from app.main import create_app  # noqa: E402
from app.payload import GpuJob, PayloadError, parse_payload  # noqa: E402
from app.video import frame_count, generation_size  # noqa: E402

TOKEN = "test-token"
AUTH = {"Authorization": f"Bearer {TOKEN}"}
PNG = {"data": base64.b64encode(b"\x89PNG fake").decode(), "mimeType": "image/png"}
WAV = {"data": base64.b64encode(b"RIFF fake").decode(), "mimeType": "audio/wav"}


def fake_runner(job: GpuJob, out_path: Path) -> dict:
    out_path.write_bytes(b"\x00\x00\x00\x18ftypmp42")
    return {"seconds": job.seconds, "framesPerSecond": job.frames_per_second}


class PayloadTest(unittest.TestCase):
    def test_reads_the_open_gpu_provider_body(self) -> None:
        job = parse_payload({"task": "image-to-video", "prompt": "a cat", "aspectRatio": "9:16", "image": PNG}, "wan2.2-ti2v-5b", "infinitetalk")
        self.assertEqual((job.width, job.height, job.model, job.style), (720, 1280, "wan2.2-ti2v-5b", "cinematic"))

    def test_avatar_needs_portrait_and_voice(self) -> None:
        with self.assertRaises(PayloadError):
            parse_payload({"task": "avatar", "image": PNG}, "wan2.2-ti2v-5b", "infinitetalk")
        job = parse_payload({"task": "avatar", "image": PNG, "audio": WAV, "width": 1280, "height": 720}, "wan2.2-ti2v-5b", "infinitetalk")
        self.assertEqual(job.model, "infinitetalk")

    def test_text_to_video_needs_a_prompt(self) -> None:
        with self.assertRaises(PayloadError):
            parse_payload({"task": "text-to-video"}, "wan2.2-ti2v-5b", "infinitetalk")

    def test_model_sizes_and_frame_counts(self) -> None:
        self.assertEqual(generation_size("wan2.2-ti2v-5b", 720, 1280), (704, 1280))
        self.assertEqual(frame_count("wan2.2-ti2v-5b", 10), 121)
        self.assertEqual(frame_count("wan2.2-i2v-a14b", 2) % 4, 1)


class ProtocolTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tasks = ["text-to-video", "image-to-video"]
        self.client = TestClient(create_app(TOKEN, fake_runner, lambda: self.tasks, "wan2.2-ti2v-5b", "infinitetalk"))

    def test_health_reports_the_tasks_it_can_run(self) -> None:
        self.assertEqual(self.client.get("/health").json()["tasks"], self.tasks)
        self.tasks = []
        self.assertFalse(self.client.get("/health").json()["ok"])

    def test_refuses_blocked_models_and_tasks_it_cannot_run(self) -> None:
        blocked = self.client.post("/v1/jobs", json={"task": "text-to-video", "prompt": "x", "model": "hunyuan-video"}, headers=AUTH)
        self.assertEqual(blocked.status_code, 400)
        avatar = self.client.post("/v1/jobs", json={"task": "avatar", "image": PNG, "audio": WAV}, headers=AUTH)
        self.assertEqual(avatar.status_code, 503)
        self.assertEqual(self.client.post("/v1/jobs", json={"task": "text-to-video", "prompt": "x"}).status_code, 401)

    def test_runs_a_job_and_serves_the_clip(self) -> None:
        job_id = self.client.post("/v1/jobs", json={"task": "text-to-video", "prompt": "a lighthouse", "seconds": 5}, headers=AUTH).json()["id"]
        for _ in range(100):
            state = self.client.get(f"/v1/jobs/{job_id}", headers=AUTH).json()
            if state["status"] == "done":
                break
            time.sleep(0.02)
        self.assertEqual(state, {"status": "done", "seconds": 5.0, "framesPerSecond": 30})
        self.assertIn(b"ftyp", self.client.get(f"/v1/jobs/{job_id}/result", headers=AUTH).content)


if __name__ == "__main__":
    unittest.main()
