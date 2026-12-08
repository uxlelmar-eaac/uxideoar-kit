import base64
import io
import os
import tempfile
import time
import unittest
from pathlib import Path

os.environ["UXIDEOAR_GPU_NO_APP"] = "1"

from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image  # noqa: E402

from app import still  # noqa: E402
from app.main import create_app  # noqa: E402
from app.payload import PayloadError  # noqa: E402
from app.still_payload import EDIT_MODEL, TEXT_MODEL, StillJob, parse_still_payload  # noqa: E402

TOKEN = "t"
AUTH = {"Authorization": f"Bearer {TOKEN}"}


def png_bytes(color=(0, 177, 64)) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (32, 32), color).save(buffer, format="PNG")
    return buffer.getvalue()


PNG64 = base64.b64encode(png_bytes()).decode()


class FakeResult:
    def __init__(self, image):
        self.images = [image]


class FakePipe:
    def __init__(self):
        self.calls = []

    def __call__(self, **kwargs):
        self.calls.append(kwargs)
        return FakeResult(Image.new("RGB", (64, 64), (200, 10, 10)))


class FakeMatte:
    def predict_mask(self, image):
        return Image.new("L", image.size, 255)


class StillPayloadTest(unittest.TestCase):
    def test_text_only_uses_flux_schnell(self):
        job = parse_still_payload({"task": "avatar-image", "prompt": "fox", "seed": 5})
        self.assertEqual((job.model, job.seed, job.width), (TEXT_MODEL, 5, 1024))

    def test_references_use_qwen_image_edit(self):
        job = parse_still_payload({"task": "avatar-image", "prompt": "fox", "referencesBase64": [PNG64], "model": "qwen-image-edit"})
        self.assertEqual(job.model, EDIT_MODEL)
        self.assertEqual(len(job.references), 1)

    def test_rejects_bad_bodies(self):
        with self.assertRaises(PayloadError):
            parse_still_payload({"task": "avatar-image", "prompt": " "})
        with self.assertRaises(PayloadError):
            parse_still_payload({"task": "matte", "imageBase64": base64.b64encode(b"not an image").decode()})


class StillRunTest(unittest.TestCase):
    def setUp(self):
        still._pipelines.clear()
        self.text, self.edit = FakePipe(), FakePipe()
        self.loaders = {TEXT_MODEL: lambda repo: self.text, EDIT_MODEL: lambda repo: self.edit, "birefnet": lambda repo: FakeMatte()}

    def test_generates_with_the_right_pipeline(self):
        with tempfile.TemporaryDirectory() as folder:
            out = Path(folder) / "a.png"
            still.run_still(StillJob("avatar-image", TEXT_MODEL, "fox", (), None, 512, 512), out, self.loaders)
            self.assertEqual(self.text.calls[0]["num_inference_steps"], 4)
            still.run_still(StillJob("avatar-image", EDIT_MODEL, "fox smiling", (png_bytes(),), 3, 1024, 1024), out, self.loaders)
            self.assertIn("image", self.edit.calls[0])
            self.assertTrue(out.read_bytes().startswith(b"\x89PNG"))

    def test_matte_returns_rgba(self):
        with tempfile.TemporaryDirectory() as folder:
            out = Path(folder) / "m.png"
            still.run_still(StillJob("matte", "birefnet", "", (png_bytes(),), None, 1024, 1024), out, self.loaders)
            self.assertEqual(Image.open(out).mode, "RGBA")

    def test_tasks_need_cuda_and_can_be_turned_off(self):
        self.assertEqual(still.still_tasks_available(False), [])
        os.environ["GPU_STILL_TASKS"] = "0"
        try:
            self.assertEqual(still.still_tasks_available(True), [])
        finally:
            del os.environ["GPU_STILL_TASKS"]
        self.assertEqual(still.still_tasks_available(True), ["avatar-image", "matte"])


class StillProtocolTest(unittest.TestCase):
    def test_png_result_through_the_job_protocol(self):
        def runner(job, out_path: Path) -> dict:
            out_path.write_bytes(png_bytes())
            return {"model": job.model}

        client = TestClient(create_app(TOKEN, runner, lambda: ["avatar-image", "matte"], "wan2.2-ti2v-5b", "infinitetalk"))
        submitted = client.post("/v1/jobs", json={"task": "avatar-image", "prompt": "fox"}, headers=AUTH)
        self.assertEqual(submitted.status_code, 202)
        job_id = submitted.json()["id"]
        for _ in range(50):
            if client.get(f"/v1/jobs/{job_id}", headers=AUTH).json()["status"] == "done":
                break
            time.sleep(0.02)
        result = client.get(f"/v1/jobs/{job_id}/result", headers=AUTH)
        self.assertEqual(result.headers["content-type"], "image/png")


if __name__ == "__main__":
    unittest.main()
