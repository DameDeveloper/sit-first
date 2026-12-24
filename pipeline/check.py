"""받아 둔 답변을 품목별로 세고, 근거로 잡힌 문장을 사람이 읽을 수 있게 모두 적는다."""

import json
import sys
from collections import Counter
from pathlib import Path

from extract import read_answer

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"


def load_items() -> list[dict]:
    """품목 설정에 실제로 고른 질문을 붙여 돌려준다."""
    chosen_file = RAW / "questions.json"
    if not chosen_file.exists():
        sys.exit("받아 둔 답변이 없습니다. python pipeline/collect.py를 먼저 실행해 주세요.")
    chosen = json.loads(chosen_file.read_text(encoding="utf-8"))
    items = json.loads((ROOT / "pipeline" / "items.json").read_text(encoding="utf-8"))
    return [{**item, "chosen": chosen.get(item["key"], [])} for item in items]


def load_answers(item: dict) -> list[dict]:
    """최근 몇 주의 답변을 읽는다. 품목마다 weeks에 적은 주 수만큼만 쓴다."""
    weeks = sorted(path.name for path in RAW.iterdir() if path.is_dir())[-item["weeks"] :]
    answers: list[dict] = []
    for question in item["chosen"]:
        for week in weeks:
            path = RAW / week / f"{question['slug']}.json"
            if not path.exists():
                continue
            for response in json.loads(path.read_text(encoding="utf-8"))["responses"]:
                if response["status"] == "ok" and response["response_text"]:
                    read = read_answer(response["response_text"], item["key"])
                    answers.append({"slug": question["slug"], "week": week, **read})
    return answers


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    review: list[str] = []
    for item in load_items():
        answers = load_answers(item)
        tried = sum(bool(answer["tries"]) for answer in answers)
        ratio = tried / len(answers) if answers else 0.0
        print(f"{item['name']}: 답변 {len(answers)}편 중 {tried}편이 직접 해 보라고 함 ({ratio:.0%})")
        for group, label in (("steps", ""), ("fixes", " 고치는 법")):
            counts = Counter(key for answer in answers for key in answer[group])
            for key, count in counts.most_common():
                print(f"  {key}{label}: {count}편")
                review.append(f"\n[{item['name']} {key}{label}] {count}편")
                review += [f"- {answer['week']} {' / '.join(answer[group][key])}" for answer in answers if key in answer[group]]
    (RAW / "review.txt").write_text("\n".join(review), encoding="utf-8")
    print("근거로 잡힌 문장은 data/raw/review.txt에 모두 적었습니다.")


if __name__ == "__main__":
    main()
