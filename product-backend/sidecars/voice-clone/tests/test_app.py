import base64
import time
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import create_app
from app.payload import CloneJob, PayloadError, parse_payload, split_sentences

TOKEN = "test-token"
AUTH = {"Authorization": f"Bearer {TOKEN}"}
REFERENCE = base64.b64encode(b"RIFF....WAVEfmt ").decode()
BODY = {"task": "clone-tts", "text": "Hola, esta es mi voz.", "language": "es", "referenceBase64": REFERENCE}


def fake_runner(job: CloneJob, out_path: Path) -> dict:
    if job.text == "boom":
        raise RuntimeError("model failed: boom")
    out_path.write_bytes(b"RIFF\x00\x00\x00\x00WAVE")
    return {"seconds": 1.5}


class PayloadTest(unittest.TestCase):
    def test_reads_defaults_and_rejects_bad_bodies(self) -> None:
        job = parse_payload(BODY)
        self.assertEqual((job.language, job.exaggeration, job.cfg_weight), ("es", 0.5, 0.5))
        for bad in ({**BODY, "task": "x"}, {**BODY, "text": " "}, {**BODY, "language": "xx"},
                    {**BODY, "referenceBase64": "%%"}, {**BODY, "exaggeration": 3}):
            with self.assertRaises(PayloadError):
                parse_payload(bad)

    def test_splits_long_text_by_sentences(self) -> None:
        text = ("Una frase bastante larga para el modelo. " * 12).strip()
        pieces = split_sentences(text, limit=120)
        self.assertGreater(len(pieces), 1)
        self.assertTrue(all(len(piece) <= 120 for piece in pieces))
        self.assertEqual(" ".join(pieces), text)


class SidecarProtocolTest(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(create_app(token=TOKEN, runner=fake_runner, ready=True))

    def wait(self, job_id: str) -> dict:
        for _ in range(100):
            state = self.client.get(f"/v1/jobs/{job_id}", headers=AUTH).json()
            if state["status"] in ("done", "failed"):
                return state
            time.sleep(0.02)
        self.fail("job never finished")

    def test_health_reports_the_model_without_a_token(self) -> None:
        body = self.client.get("/health").json()
        self.assertTrue(body["ok"])
        self.assertEqual((body["tasks"], body["license"]), (["clone-tts"], "MIT"))

    def test_refuses_without_token_or_with_a_bad_body(self) -> None:
        self.assertEqual(self.client.post("/v1/jobs", json=BODY).status_code, 401)
        self.assertEqual(self.client.post("/v1/jobs", json={"task": "nope"}, headers=AUTH).status_code, 400)
        self.assertEqual(self.client.get("/v1/jobs/unknown", headers=AUTH).status_code, 404)

    def test_runs_a_job_and_serves_the_audio(self) -> None:
        job_id = self.client.post("/v1/jobs", json=BODY, headers=AUTH).json()["id"]
        self.assertEqual(self.wait(job_id), {"status": "done", "seconds": 1.5})
        audio = self.client.get(f"/v1/jobs/{job_id}/result", headers=AUTH)
        self.assertEqual(audio.headers["content-type"], "audio/wav")

    def test_reports_a_failure_and_a_missing_model(self) -> None:
        job_id = self.client.post("/v1/jobs", json={**BODY, "text": "boom"}, headers=AUTH).json()["id"]
        self.assertIn("boom", self.wait(job_id)["error"])
        off = TestClient(create_app(token=TOKEN, runner=fake_runner, ready=False))
        self.assertEqual(off.get("/health").json()["tasks"], [])
        self.assertEqual(off.post("/v1/jobs", json=BODY, headers=AUTH).status_code, 503)


if __name__ == "__main__":
    unittest.main()
