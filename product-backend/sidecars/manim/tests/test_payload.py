import unittest

from app.payload import DiagramJob, PayloadError, parse_payload

VALID = {"task": "diagram", "width": 1281, "height": 720, "seconds": 4, "framesPerSecond": 30, "text": "Subió 40 % y luego 25 %.", "spec": {}}


class ParsePayloadTest(unittest.TestCase):
    def test_fills_missing_data_from_the_text(self) -> None:
        job = parse_payload(VALID)
        self.assertEqual(job.width, 1280)
        self.assertEqual(job.data.chart, "bars")
        self.assertEqual(job.data.values, [40.0, 25.0])
        self.assertEqual(job.data.unit, "%")
        self.assertEqual(job.data.title, "Subió 40 % y luego 25 %.")

    def test_years_name_the_figures(self) -> None:
        job = parse_payload({**VALID, "text": "Subió 40% en 2024 y 65% en 2025."})
        self.assertEqual(job.data.values, [40.0, 65.0])
        self.assertEqual(job.data.labels, ["2024", "2025"])
        bare = parse_payload({**VALID, "text": "De 1990 a 2010."})
        self.assertEqual(bare.data.values, [1990.0, 2010.0])
        self.assertEqual(bare.data.labels, [])

    def test_keeps_the_spec_when_given(self) -> None:
        job = parse_payload({**VALID, "spec": {"chart": "flow", "steps": ["a", 3, "b"], "values": [1, True, 2.5]}})
        self.assertEqual(job.data.chart, "flow")
        self.assertEqual(job.data.steps, ["a", "b"])
        self.assertEqual(job.data.values, [1.0, 2.5])

    def test_refuses_bad_bodies(self) -> None:
        for body in ({**VALID, "task": "cartoon"}, {**VALID, "width": 10}, {**VALID, "seconds": 999}, []):
            with self.assertRaises(PayloadError):
                parse_payload(body)

    def test_round_trips_through_json(self) -> None:
        job = parse_payload(VALID)
        self.assertEqual(DiagramJob.from_json(job.to_json()), job)


if __name__ == "__main__":
    unittest.main()
