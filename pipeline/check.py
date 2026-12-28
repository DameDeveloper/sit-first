"""받아 둔 답변을 품목별로 세고, 근거로 잡힌 문장을 사람이 읽을 수 있게 모두 적는다."""

import json
import sys
from collections import Counter

from collect import QUESTIONS, RAW, ROOT
from extract import read_answer

# 답변한 AI를 화면에 적는 이름. 앞부분이 맞는 첫 줄을 쓴다. 모델 버전이 올라도 이름은 그대로다.
AI_NAMES = {
    "anthropic/": "Claude",
    "google/": "Gemini",
    "openai/": "GPT",
    "serpapi/google-ai-overview": "구글 AI 개요",
    "serpapi/naver-ai-mode": "네이버 AI 탭",
    "serpapi/naver-ai-overview": "네이버 AI 브리핑",
}


def ai_name(model_id: str) -> str:
    """모르는 AI가 새로 들어오면 GenRank.com의 이름을 그대로 쓴다."""
    return next((name for prefix, name in AI_NAMES.items() if model_id.startswith(prefix)), model_id)


def load_items() -> list[dict]:
    """품목 설정에 실제로 고른 질문을 붙여 돌려준다."""
    if not RAW.exists() or not QUESTIONS.exists():
        sys.exit("받아 둔 답변이 없습니다. python pipeline/collect.py를 먼저 실행해 주세요.")
    chosen = json.loads(QUESTIONS.read_text(encoding="utf-8"))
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
                    cites = list(dict.fromkeys(cite["domain"] for cite in response.get("citations") or [] if cite.get("domain")))
                    answers.append(
                        {"slug": question["slug"], "week": week, "model": ai_name(response["model_id"]), "cites": cites, **read}
                    )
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
