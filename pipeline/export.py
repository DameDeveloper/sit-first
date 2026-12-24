"""화면에 쓸 자료(web/data/steps.json)를 만든다. 근거 답변이 없는 단계는 넣지 않는다."""

import json
import re
import sys

from check import ROOT, load_answers, load_items

OUT = ROOT / "web" / "data" / "steps.json"
MIN_ANSWERS = 2  # 답변 몇 편 이상에 나온 단계만 보여 줄지
MAX_EXCERPTS = 2
KIND_ORDER = ["gear", "posture", "move", "check", "duration"]
# 건강 효과를 말한 문장은 발췌문으로 쓰지 않는다.
HEALTH = re.compile(r"통증|혈액순환|디스크|협착|환자|예방")
ASKS = re.compile(r"확인|살펴|보세요|누워보|앉아보|체험|중요")
FITS = re.compile(r"맞추|맞춥|맞아|여유|높낮이를|닿는 높이")


def clean(sentence: str) -> str:
    text = re.sub(r"\s*\[\d+\]", "", sentence)
    return re.sub(r"^[\s*•\-–]+", "", text).strip()


def excerpts(answers: list[dict], group: str, key: str, wanted: re.Pattern[str]) -> list[dict]:
    """근거 문장을 쓰기 좋은 순서로 늘어놓는다. 건강 효과가 없고, 뜻이 뚜렷하고, 짧은 것이 앞이다."""
    found = [
        {
            "questionSlug": answer["slug"],
            "weekStart": answer["week"],
            "url": f"https://www.genrank.com/ko-kr/q/{answer['slug']}",
            "excerpt": clean(sentence),
        }
        for answer in answers
        for sentence in answer[group].get(key, [])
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
    found = excerpts(having, "fixes", key, FITS)
    # 단계에서 이미 보여 준 문장은 되도록 되풀이하지 않는다.
    best = next((source for source in found if source["excerpt"] not in used), found[0])
    return {"answerCount": len(having), "sources": [best]}


def build_steps(item: dict, answers: list[dict]) -> list[dict]:
    steps: list[dict] = []
    for key in {key for answer in answers for key in answer["steps"]}:
        having = [answer for answer in answers if key in answer["steps"]]
        if len(having) < MIN_ANSWERS:
            continue
        sources = excerpts(having, "steps", key, ASKS)[:MAX_EXCERPTS]
        spans = [answer["minutes"] for answer in having if answer["minutes"]] if key == "duration.stay" else []
        steps.append(
            {
                "id": f"{item['key']}.{key}",
                "kind": key.split(".")[0],
                "minMinutes": min((low for low, _ in spans), default=None),
                "maxMinutes": max((high for _, high in spans), default=None),
                "answerCount": len(having),
                "answerTotal": len(answers),
                "sources": sources,
                "fix": build_fix(answers, key, sources),
            }
        )
    return sorted(steps, key=lambda step: (KIND_ORDER.index(step["kind"]), -step["answerCount"], step["id"]))


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    result: dict = {"weekFrom": None, "weekTo": None, "contrast": None, "items": []}
    weeks: set[str] = set()
    for item in load_items():
        answers = load_answers(item)
        if not answers:
            sys.exit(f"{item['name']} 답변이 없습니다. python pipeline/collect.py를 먼저 실행해 주세요.")
        weeks |= {answer["week"] for answer in answers}
        summary = {
            "key": item["key"],
            "name": item["name"],
            "tried": sum(bool(answer["tries"]) for answer in answers),
            "total": len(answers),
        }
        if item["role"] == "contrast":
            result["contrast"] = summary
            continue
        questions = [{**q, "url": f"https://www.genrank.com/ko-kr/q/{q['slug']}"} for q in item["chosen"]]
        result["items"].append({**summary, "questions": questions, "steps": build_steps(item, answers)})
    result["weekFrom"], result["weekTo"] = min(weeks), max(weeks)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    for item in result["items"]:
        print(f"{item['name']}: 단계 {len(item['steps'])}개 ({', '.join(s['id'] for s in item['steps'])})")
    print(f"{OUT.relative_to(ROOT)}에 저장했습니다.")


if __name__ == "__main__":
    main()
