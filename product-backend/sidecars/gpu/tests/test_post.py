import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from app.post import polish, probe_seconds


@unittest.skipUnless(shutil.which("ffmpeg"), "ffmpeg is not installed")
class PolishTest(unittest.TestCase):
    def test_lands_on_the_frame_rate_size_and_length_without_rife_or_esrgan(self) -> None:
        with tempfile.TemporaryDirectory() as folder, mock.patch.dict(os.environ, {"RIFE_BIN": "", "REALESRGAN_BIN": "", "PATH": "/usr/bin:/bin"}):
            work = Path(folder)
            raw = work / "raw.mp4"
            subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "testsrc=size=320x176:rate=16:duration=2", str(raw)], check=True)
            out = work / "out.mp4"
            seconds = polish(raw, 16.0, work, out, 640, 360, 30, 2.4)
            self.assertAlmostEqual(seconds, 2.4, delta=0.05)
            self.assertAlmostEqual(probe_seconds(out) or 0, 2.4, delta=0.05)
            stream = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "stream=width,height,r_frame_rate",
                                     "-of", "csv=p=0", str(out)], capture_output=True, text=True, check=True).stdout.strip()
            self.assertEqual(stream, "640,360,30/1")


if __name__ == "__main__":
    unittest.main()
