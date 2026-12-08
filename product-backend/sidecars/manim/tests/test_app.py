import time
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import create_app
from app.payload import DiagramJob

TOKEN = "test-token"
AUTH = {"Authorization": f"Bearer {TOKEN}"}
BODY = {"task": "diagram", "width": 160, "height": 90, "seconds": 1, "framesPerSecond": 12, "text": "x", "spec": {"chart": "bars"}}


def fake_runner(job: DiagramJob, out_path: Path) -> dict:
    if job.data.title == "boom":
        raise RuntimeError("manim failed: boom")
    out_path.write_bytes(b"\x00\x00\x00\x18ftypmp42")
    return {"seconds": job.seconds, "framesPerSecond": job.frames_per_second}


class SidecarProtocolTest(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(create_app(token=TOKEN, concurrency=1, runner=fake_runner, ready=True))

    def wait(self, job_id: str) -> dict:
        for _ in range(100):
            state = self.client.get(f"/v1/jobs/{job_id}", headers=AUTH).json()
            if state["status"] in ("done", "failed"):
                return state
            time.sleep(0.02)
        self.fail("job never finished")

    def test_health_lists_the_task_without_a_token(self) -> None:
        body = self.client.get("/health").json()
        self.assertTrue(body["ok"])
        self.assertEqual(body["tasks"], ["diagram"])

    def test_refuses_without_token_or_with_a_bad_body(self) -> None:
        self.assertEqual(self.client.post("/v1/jobs", json=BODY).status_code, 401)
        self.assertEqual(self.client.post("/v1/jobs", json={"task": "nope"}, headers=AUTH).status_code, 400)
        self.assertEqual(self.client.get("/v1/jobs/unknown", headers=AUTH).status_code, 404)

    def test_runs_a_job_and_serves_the_clip(self) -> None:
        submitted = self.client.post("/v1/jobs", json=BODY, headers=AUTH)
        self.assertEqual(submitted.status_code, 202)
        job_id = submitted.json()["id"]
        self.assertEqual(self.wait(job_id), {"status": "done", "seconds": 1.0, "framesPerSecond": 12})
        clip = self.client.get(f"/v1/jobs/{job_id}/result", headers=AUTH)
        self.assertEqual(clip.headers["content-type"], "video/mp4")
        self.assertIn(b"ftyp", clip.content)

    def test_reports_a_failed_render(self) -> None:
        job_id = self.client.post("/v1/jobs", json={**BODY, "spec": {"title": "boom"}}, headers=AUTH).json()["id"]
        state = self.wait(job_id)
        self.assertEqual(state["status"], "failed")
        self.assertIn("boom", state["error"])
        self.assertEqual(self.client.get(f"/v1/jobs/{job_id}/result", headers=AUTH).status_code, 409)


if __name__ == "__main__":
    unittest.main()
