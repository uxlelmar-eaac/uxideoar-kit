import base64
import io
import unittest

import numpy as np
from fastapi.testclient import TestClient
from PIL import Image

from app.cleanup import CANVAS, clean_shot, decontaminate, frame_on_canvas
from app.main import create_app
from app.matte import models_that_fit
from app.similarity import LikenessScorer
from app.validate import subject_cut_reasons, validate_shot


def disc(size=400, radius=120, center=None) -> np.ndarray:
    """A clean subject: an opaque orange disc on full transparency."""
    yy, xx = np.mgrid[:size, :size]
    cy, cx = center or (size // 2, size // 2)
    rgba = np.zeros((size, size, 4), dtype=np.uint8)
    inside = (yy - cy) ** 2 + (xx - cx) ** 2 <= radius**2
    rgba[inside] = (240, 120, 30, 255)
    return rgba


def png(rgba: np.ndarray) -> bytes:
    buffer = io.BytesIO()
    Image.fromarray(rgba, "RGBA").save(buffer, format="PNG")
    return buffer.getvalue()


class FakeEngine:
    loaded: list = []

    def remove_background(self, image):
        rgb = np.asarray(image.convert("RGB"))
        alpha = np.where((np.abs(rgb.astype(int) - (0, 177, 64)).sum(axis=2) > 60), 255, 0).astype(np.uint8)
        return np.dstack([rgb, alpha]), "fake"


class ValidatorTest(unittest.TestCase):
    def test_clean_shot_passes(self):
        framed = frame_on_canvas(disc(), "full")
        self.assertEqual(framed.shape, (CANVAS, CANVAS, 4))
        self.assertEqual(validate_shot(framed, "full"), [])

    def test_frame_is_refused(self):
        rgba = frame_on_canvas(disc(), "full")
        rgba[20:26, 10:-10] = (0, 0, 0, 255)
        rgba[-26:-20, 10:-10] = (0, 0, 0, 255)
        reasons = validate_shot(rgba, "full")
        self.assertIn("frame_line:top", reasons)
        self.assertIn("frame_line:bottom", reasons)

    def test_border_and_leftovers_are_refused(self):
        rgba = frame_on_canvas(disc(), "full")
        rgba[0:2, 500:520, 3] = 40
        rgba[900:906, 30:36] = (200, 200, 200, 90)
        reasons = validate_shot(rgba, "full")
        self.assertIn("border_not_transparent:top", reasons)
        self.assertIn("background_leftovers", reasons)

    def test_bust_may_sit_on_the_bottom_edge(self):
        framed = frame_on_canvas(disc(400, 150, (300, 200)), "bust")
        self.assertTrue(np.any(framed[-1, :, 3] > 0))
        self.assertEqual(validate_shot(framed, "bust"), [])

    def test_subject_cut_on_a_side(self):
        alpha = disc(200, 80, (100, 10))[..., 3]
        self.assertIn("subject_cut:left", subject_cut_reasons(alpha, "full"))

    def test_bust_shoulders_may_leave_low_on_the_sides(self):
        alpha = np.zeros((200, 200), dtype=np.uint8)
        alpha[60:200, 0:200] = 255
        alpha[20:60, 70:130] = 255
        self.assertEqual(subject_cut_reasons(alpha, "bust"), ["subject_cut:left", "subject_cut:right"])
        alpha[60:130, :] = 0
        alpha[60:130, 60:140] = 255
        self.assertEqual(subject_cut_reasons(alpha, "bust"), [])

    def test_halo_of_the_backdrop_is_removed(self):
        rgba = np.zeros((4, 4, 4), dtype=np.uint8)
        # 50 % orange over green backdrop.
        rgba[1, 1] = (120, 148, 47, 128)
        clean = decontaminate(rgba, (0, 177, 64))
        self.assertGreater(int(clean[1, 1, 0]), 200)
        self.assertLess(int(clean[1, 1, 1]), 140)

    def test_islands_are_cleared(self):
        rgba = disc()
        rgba[5:8, 5:8] = (255, 255, 255, 255)
        out = clean_shot(rgba, "full", None)
        self.assertEqual(validate_shot(out, "full"), [])


class AppTest(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(create_app(token="t", engine=FakeEngine(), scorer=LikenessScorer("/missing.onnx")))

    def test_token_is_required(self):
        self.assertEqual(self.client.post("/v1/matte", content=b"x").status_code, 401)

    def test_matte_on_green(self):
        rgb = np.zeros((300, 300, 3), dtype=np.uint8)
        rgb[:] = (0, 177, 64)
        rgb[60:240, 90:210] = (240, 120, 30)
        buffer = io.BytesIO()
        Image.fromarray(rgb, "RGB").save(buffer, format="PNG")
        response = self.client.post(
            "/v1/matte?framing=full&backdrop=%2300B140", content=buffer.getvalue(), headers={"Authorization": "Bearer t"}
        )
        body = response.json()
        self.assertEqual(response.status_code, 200, body)
        self.assertTrue(body["valid"], body["reasons"])
        self.assertEqual(body["model"], "fake")
        out = np.asarray(Image.open(io.BytesIO(base64.b64decode(body["pngBase64"]))))
        self.assertEqual(out.shape, (CANVAS, CANVAS, 4))

    def test_provider_alpha_skips_the_model(self):
        response = self.client.post("/v1/matte?framing=full", content=png(disc()), headers={"Authorization": "Bearer t"})
        self.assertEqual(response.json()["model"], "provider-alpha")

    def test_similarity_signature(self):
        a = base64.b64encode(png(disc())).decode()
        b = base64.b64encode(png(disc(400, 100))).decode()
        response = self.client.post(
            "/v1/similarity", json={"anchorBase64": a, "shotBase64": b, "kind": "mascot"}, headers={"Authorization": "Bearer t"}
        )
        body = response.json()
        self.assertEqual(body["method"], "signature")
        self.assertGreater(body["score"], 0.8)



class MemoryFitTest(unittest.TestCase):
    def test_skips_birefnet_when_the_container_limit_cannot_hold_its_peak(self):
        self.assertEqual(models_that_fit(("birefnet-general-lite", "u2netp"), 3000), ["u2netp"])

    def test_keeps_both_models_when_memory_is_plenty_or_unknown(self):
        both = ["birefnet-general-lite", "u2netp"]
        self.assertEqual(models_that_fit(("birefnet-general-lite", "u2netp"), 12000), both)
        self.assertEqual(models_that_fit(("birefnet-general-lite", "u2netp"), None), both)

    def test_still_tries_the_fallback_when_nothing_fits(self):
        self.assertEqual(models_that_fit(("birefnet-general-lite", "u2netp"), 100), ["u2netp"])


if __name__ == "__main__":
    unittest.main()
