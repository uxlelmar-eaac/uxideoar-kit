import os
import re
import unittest
from pathlib import Path
from unittest import mock

from app.licenses import ALLOWED, BLOCKED, CONDITIONAL, BlockedModelError, assert_usable, is_usable

BACKEND_MANIFEST = Path(__file__).resolve().parents[2] / "uxideoar-backend/src/modules/render/domain/model-license.manifest.ts"


class LicenceTest(unittest.TestCase):
    def test_blocked_models_never_load(self) -> None:
        for model in BLOCKED:
            with self.assertRaises(BlockedModelError):
                assert_usable(model)

    def test_conditional_models_need_an_opt_in(self) -> None:
        self.assertFalse(is_usable("ltx-2"))
        with mock.patch.dict(os.environ, {"GPU_LICENSE_OPT_INS": "ltx-2"}):
            self.assertTrue(is_usable("ltx-2"))

    def test_unknown_models_are_refused(self) -> None:
        self.assertFalse(is_usable("some-new-model"))

    @unittest.skipUnless(BACKEND_MANIFEST.exists(), "backend checkout not next to the worker")
    def test_matches_the_backend_manifest(self) -> None:
        verdicts = dict(re.findall(r"id: '([^']+)'.*?verdict: '([a-z]+)'", BACKEND_MANIFEST.read_text(encoding="utf-8")))
        for model in ALLOWED:
            self.assertEqual(verdicts.get(model), "allowed", model)
        for model in CONDITIONAL:
            self.assertEqual(verdicts.get(model), "conditional", model)
        for model in BLOCKED:
            self.assertEqual(verdicts.get(model), "blocked", model)


if __name__ == "__main__":
    unittest.main()
