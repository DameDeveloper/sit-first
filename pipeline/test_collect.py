"""python -m unittest discover pipeline"""

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import collect


class FakeClient:
    """질문 하나는 2027-01-03 주에 재지 않았고, 한꺼번에 받으면 아직 재는 중인 주를 돌려준다."""

    quota_left = "0"

    def __init__(self, key: str) -> None:
        pass

    def get(self, path: str, **params: str | int) -> dict:
        if path == "/runs":
            return {"runs": [{"week_start": "2027-01-17", "status": "running"}, {"week_start": "2027-01-10", "status": "completed"}]}
        if path == "/questions/results":
            slugs = str(params["slugs"]).split(",")
            return {"results": [{"question": {"slug": s}, "week_start": "2027-01-17", "responses": [1]} for s in slugs], "missing": []}
        slug = path.split("/")[2]
        if slug == "home-mattresses-best-latex" and params["week"] == "2027-01-03":
            raise collect.NotMeasured(path)
        return {"question": {"slug": slug}, "week_start": params["week"], "responses": [1]}


class CollectTest(unittest.TestCase):
    def test_missing_week_is_kept_empty(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            raw = Path(folder)
            with patch.multiple(collect, RAW=raw, Client=FakeClient, load_key=lambda: ""):
                collect.main()
            self.assertEqual(sorted(p.name for p in raw.iterdir()), ["2026-12-20", "2026-12-27", "2027-01-03", "2027-01-10"])
            empty = [str(p.relative_to(raw)) for p in raw.glob("*/*.json") if not json.loads(p.read_text(encoding="utf-8"))["responses"]]
            self.assertEqual(empty, [str(Path("2027-01-03/home-mattresses-best-latex.json"))])


if __name__ == "__main__":
    unittest.main()
