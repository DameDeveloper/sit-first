"""GenRank.com API에서 품목별 질문과 답변 원문을 받아 data/raw/에 저장한다."""

import json
import os
import re
import sys
import time
from datetime import date, timedelta
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
QUESTIONS = ROOT / "pipeline" / "questions.json"  # 고른 질문. 지우면 다음 실행 때 다시 고른다.
BASE = "https://www.genrank.com/api/v2"
MAX_TRIES = 4


def load_key() -> str:
    key = os.environ.get("GENRANK_API_KEY", "").strip()
    env_file = ROOT / ".env"
    if not key and env_file.exists():
        for line in env_file.read_text(encoding="utf-8-sig").splitlines():
            name, _, value = line.partition("=")
            if name.strip() == "GENRANK_API_KEY":
                key = value.strip().strip("\"'")
    if not key:
        sys.exit("API 키가 없습니다. .env.example을 .env로 복사하고 GENRANK_API_KEY를 적어 주세요.")
    return key


class NotMeasured(Exception):
    """GenRank.com이 그 주에 재지 않은 질문"""


class Client:
    def __init__(self, key: str) -> None:
        self.key = key
        self.quota_left = "알 수 없음"

    def get(self, path: str, **params: str | int) -> dict:
        url = f"{BASE}{path}?{urlencode({'language': 'ko', **params}, safe=',')}"
        request = Request(url, headers={"Authorization": f"Bearer {self.key}", "User-Agent": "api-client/1.0"})
        for attempt in range(1, MAX_TRIES + 1):
            try:
                with urlopen(request, timeout=30) as response:
                    self.quota_left = response.headers.get("X-Quota-Remaining", self.quota_left)
                    return json.load(response)
            except HTTPError as error:
                code, message = read_error(error)
                if code == "WEEK_NOT_MEASURED":
                    raise NotMeasured(path) from error
                wait = int(error.headers.get("Retry-After") or 5)
                retryable = code == "RATE_LIMITED" or error.code == 503
                if not retryable or attempt == MAX_TRIES:
                    sys.exit(f"요청 실패 {error.code} {code}: {message} ({path})")
            except (URLError, TimeoutError) as error:
                wait = 5
                if attempt == MAX_TRIES:
                    sys.exit(f"연결 실패: {error} ({path})")
            print(f"  {wait}초 기다렸다가 다시 요청합니다.")
            time.sleep(wait + 1)
        raise AssertionError("도달하지 않는 줄")


def read_error(error: HTTPError) -> tuple[str, str]:
    try:
        body = json.load(error)
        return str(body.get("code", "")), str(body.get("error", ""))
    except (json.JSONDecodeError, UnicodeDecodeError):
        return "", error.reason


def latest_week(client: Client) -> date:
    weeks = [run["week_start"] for run in client.get("/runs")["runs"] if run["status"] == "completed"]
    if not weeks:
        sys.exit("측정이 끝난 주가 없습니다.")
    return date.fromisoformat(max(weeks))


def find_questions(client: Client, item: dict) -> list[dict]:
    """품목 이름이 들어간 질문을 필요한 개수만큼 고른다."""
    found: dict[str, str] = {}
    for category in client.get("/categories", q=item["search"], limit=2)["categories"]:
        path = f"/categories/{quote(category['key'], safe='')}/questions"
        for question in client.get(path, limit=200)["questions"]:
            text = question["text"]
            excluded = item["exclude"] and re.search(item["exclude"], text)
            if question["status"] == "active" and re.search(item["match"], text) and not excluded:
                found.setdefault(question["slug"], text)
        if len(found) >= item["questions"]:
            break
    return [{"slug": slug, "text": text} for slug, text in list(found.items())[: item["questions"]]]


def save(week: str, result: dict) -> None:
    path = RAW / week / f"{result['question']['slug']}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    items = json.loads((ROOT / "pipeline" / "items.json").read_text(encoding="utf-8"))
    client = Client(load_key())
    RAW.mkdir(parents=True, exist_ok=True)

    latest = latest_week(client)
    print(f"가장 최근 측정 주: {latest}")

    chosen = json.loads(QUESTIONS.read_text(encoding="utf-8")) if QUESTIONS.exists() else {}
    for item in items:
        if not chosen.get(item["key"]):
            chosen[item["key"]] = find_questions(client, item)
            text = json.dumps(chosen, ensure_ascii=False, indent=1) + "\n"
            QUESTIONS.write_text(text, encoding="utf-8", newline="\n")
        print(f"{item['name']}: 질문 {len(chosen[item['key']])}개")

    week = latest.isoformat()
    slugs = dict.fromkeys(q["slug"] for item in items for q in chosen[item["key"]])
    needed = [slug for slug in slugs if not (RAW / week / f"{slug}.json").exists()]
    for start in range(0, len(needed), 50):
        bulk = client.get("/questions/results", slugs=",".join(needed[start : start + 50]))
        for result in bulk["results"]:
            if result["week_start"] == week:  # 아직 재고 있는 주가 섞이지 않게 한다.
                save(week, result)
        if bulk["missing"]:
            print(f"찾지 못한 질문: {', '.join(bulk['missing'])}")

    for item in items:
        for back in range(item["weeks"]):
            past = (latest - timedelta(weeks=back)).isoformat()
            for question in chosen[item["key"]]:
                if not (RAW / past / f"{question['slug']}.json").exists():
                    slug = quote(question["slug"], safe="")
                    try:
                        save(past, client.get(f"/questions/{slug}/results", week=past))
                    except NotMeasured:
                        # 재지 않은 주는 답변이 없는 것으로 남긴다. 새 주라면 refresh.py가 사람에게 묻는다.
                        print(f"{past} 주에 재지 않은 질문: {question['slug']}")
                        save(past, {"question": question, "week_start": past, "responses": []})

    print(f"끝났습니다. 오늘 남은 요청: {client.quota_left}")


if __name__ == "__main__":
    main()
