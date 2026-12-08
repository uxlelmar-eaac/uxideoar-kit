"""Real Manim renders; skipped where Manim is not installed (it needs Pango
headers to build). Runs inside the Docker image."""

import importlib.util
import tempfile
import unittest
from pathlib import Path

from app.jobs import subprocess_runner
from app.payload import CHARTS, parse_payload
from app.render_job import probe_seconds


@unittest.skipUnless(importlib.util.find_spec("manim"), "manim is not installed")
class RenderTest(unittest.TestCase):
    def test_every_chart_renders_at_the_exact_length(self) -> None:
        spec_extra = {"labels": ["A", "B", "C"], "values": [3, 7, 5], "steps": ["Uno", "Dos", "Tres"], "formula": "E = m · c²"}
        with tempfile.TemporaryDirectory() as folder:
            for chart in CHARTS:
                for width, height in ((320, 180), (180, 320)):
                    with self.subTest(chart=chart, width=width):
                        job = parse_payload({"task": "diagram", "width": width, "height": height, "seconds": 2.5, "framesPerSecond": 12,
                                             "text": "Prueba", "spec": {"chart": chart, **spec_extra}})
                        out = Path(folder) / f"{chart}-{width}.mp4"
                        outcome = subprocess_runner(job, out)
                        self.assertTrue(out.stat().st_size > 0)
                        self.assertAlmostEqual(probe_seconds(out) or 0, 2.5, delta=1 / 12 + 0.01)
                        self.assertAlmostEqual(outcome["seconds"], 2.5, delta=1 / 12 + 0.01)


if __name__ == "__main__":
    unittest.main()
