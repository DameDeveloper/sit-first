"""화면에 쓸 자료(web/data/steps.json)를 만든다. 근거 답변이 없는 단계는 넣지 않는다."""

import json
import re
import sys
from collections import Counter

from check import ROOT, load_answers, load_items

OUT = ROOT / "web" / "data" / "steps.json"
MIN_ANSWERS = 2  # 답변 몇 편 이상에 나온 단계만 보여 줄지
MAX_EXCERPTS = 2
MAX_CITES = 3
KIND_ORDER = ["posture", "move", "check", "part", "duration"]
# 건강 효과를 말한 문장은 발췌문으로 쓰지 않는다.
HEALTH = re.compile(r"통증|혈액순환|디스크|협착|환자|예방")
ASKS = re.compile(r"확인|살펴|보세요|누워보|앉아보|체험|중요")
URGES = re.compile(r"보세요|권(장|해|합)|추천(합|해|드)")
FITS = re.compile(r"맞추|맞춥|맞아|여유|높낮이를|닿는 높이")


def clean(sentence: str) -> str:
    text = re.sub(r"\s*\[\d+\]", "", sentence)
    return re.sub(r"^[\s*•\-–]+", "", text).strip()


def excerpts(pairs: list[tuple[dict, str]], wanted: re.Pattern[str]) -> list[dict]:
    """근거 문장을 쓰기 좋은 순서로 늘어놓는다. 건강 효과가 없고, 뜻이 뚜렷하고, 짧은 것이 앞이다."""
    found = [
        {
            "questionSlug": answer["slug"],
            "weekStart": answer["week"],
            "url": f"https://www.genrank.com/ko-kr/q/{answer['slug']}",
            "excerpt": clean(sentence),
            "model": answer["model"],
            # 답변 전체가 인용한 곳이다. 이 문장의 출처라는 표시는 답변에 거의 없다.
            "cites": answer["cites"][:MAX_CITES],
        }
        for answer, sentence in pairs
    ]
    found.sort(key=lambda s: (bool(HEALTH.search(s["excerpt"])), not wanted.search(s["excerpt"]), len(s["excerpt"])))
    unique = {source["excerpt"]: source for source in reversed(found)}
    return sorted(unique.values(), key=found.index)


def build_fix(answers: list[dict], key: str, shown: list[dict]) -> dict | None:
    """단계가 맞지 않을 때 고치는 법. 단계와 같은 기준으로 근거가 모자라면 넣지 않는다."""
    having = [answer for answer in answers if key in answer["fixes"]]
    if len(having) < MIN_ANSWERS:
        return None
    used = {source["excerpt"] for source in shown}
    found = excerpts([(answer, s) for answer in having for s in answer["fixes"][key]], FITS)
    # 단계에서 이미 보여 준 문장은 되도록 되풀이하지 않는다.
    best = next((source for source in found if source["excerpt"] not in used), found[0])
    return {"answerCount": len(having), "sources": [best]}


def count_models(answers: list[dict]) -> list[dict]:
    """AI마다 답변 몇 편인지. 많은 순서다."""
    counts = Counter(answer["model"] for answer in answers)
    return [{"name": name, "count": count} for name, count in sorted(counts.items(), key=lambda pair: (-pair[1], pair[0]))]


def build_steps(item: dict, answers: list[dict]) -> list[dict]:
    steps: list[dict] = []
    for key in {key for answer in answers for key in answer["steps"]}:
        having = [answer for answer in answers if key in answer["steps"]]
        if len(having) < MIN_ANSWERS:
            continue
        sources = excerpts([(answer, s) for answer in having for s in answer["steps"][key]], ASKS)[:MAX_EXCERPTS]
        spans = [answer["minutes"] for answer in having if answer["minutes"]] if key == "duration.stay" else []
        steps.append(
            {
                "id": f"{item['key']}.{key}",
                "kind": key.split(".")[0],
                "minMinutes": min((low for low, _ in spans), default=None),
                "maxMinutes": max((high for _, high in spans), default=None),
                "answerCount": len(having),
                "answerTotal": len(answers),
                "models": count_models(having),
                "sources": sources,
                "fix": build_fix(answers, key, sources),
            }
        )
    return sorted(steps, key=lambda step: (KIND_ORDER.index(step["kind"]), -step["answerCount"], step["id"]))


def build_question(item: dict, question: dict, answers: list[dict]) -> dict:
    """질문 하나의 답변만 따로 센다. 단계마다 발췌는 하나만 싣는다."""
    steps = build_steps(item, answers)
    tried = [(answer, s) for answer in answers for s in answer["tries"]]
    weeks = [[answer for answer in answers if answer["week"] == week] for week in sorted({a["week"] for a in answers})]
    return {
        "slug": question["slug"],
        "text": question["text"],
        "url": f"https://www.genrank.com/ko-kr/q/{question['slug']}",
        "item": item["key"],
        "itemName": item["name"],
        "tried": sum(bool(answer["tries"]) for answer in answers),
        "total": len(answers),
        "models": count_models([answer for answer in answers if answer["tries"]]),
        "modelTotal": len({answer["model"] for answer in answers}),
        "weeks": [
            {"weekStart": week[0]["week"], "tried": sum(bool(a["tries"]) for a in week), "total": len(week)} for week in weeks
        ],
        "steps": [
            {key: step[key] for key in ("id", "minMinutes", "maxMinutes", "answerCount", "models")} | {"source": step["sources"][0]}
            for step in steps
        ],
        # 무엇을 확인하라는지까지 말한 답변이 모자란 질문에는, 해 보라고 한 문장을 하나 보여 준다.
        "tryExcerpt": excerpts(tried, URGES)[0] if tried and not steps else None,
    }


def build() -> dict:
    result: dict = {"weekFrom": None, "weekTo": None, "contrast": None, "items": [], "questions": []}
    weeks: set[str] = set()
    for item in load_items():
        answers = load_answers(item)
        if not answers:
            sys.exit(f"{item['name']} 답변이 없습니다. python pipeline/collect.py를 먼저 실행해 주세요.")
        weeks |= {answer["week"] for answer in answers}
        steps = build_steps(item, answers)
        if item["role"] == "part":
            # 일부 모델에만 있는 부분을 물은 질문. 품목 전체의 답변 수에는 넣지 않는다.
            next(found for found in result["items"] if found["key"] == item["of"])["parts"] += steps
            continue
        result["questions"] += [
            build_question(item, question, [answer for answer in answers if answer["slug"] == question["slug"]])
            for question in item["chosen"]
        ]
        summary = {
            "key": item["key"],
            "name": item["name"],
            "tried": sum(bool(answer["tries"]) for answer in answers),
            "total": len(answers),
        }
        if item["role"] == "contrast":
            result["contrast"] = summary
            continue
        result["items"].append(
            {
                **summary,
                "steps": [step for step in steps if step["kind"] != "part"],
                "parts": [step for step in steps if step["kind"] == "part"],
            }
        )
    result["weekFrom"], result["weekTo"] = min(weeks), max(weeks)
    return result


def write(result: dict) -> None:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    for item in result["items"]:
        print(f"{item['name']}: 단계 {len(item['steps'])}개 ({', '.join(s['id'] for s in item['steps'])})")
        print(f"  종류별 단계 {len(item['parts'])}개 ({', '.join(s['id'] for s in item['parts'])})")
    print(f"{OUT.relative_to(ROOT)}에 저장했습니다.")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    write(build())


if __name__ == "__main__":
    main()
