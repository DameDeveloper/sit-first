"""새 측정 주가 나왔으면 화면 자료를 바꾼다. 평소와 다르면 바꾸지 않고 사람이 볼 때까지 멈춘다.

예약 작업이나 GitHub Actions에서 실행한다. Actions 기록은 누구나 볼 수 있으므로 답변 문장은 출력하지 않는다.
"""

import argparse
import json
import os
import sys
from datetime import date, datetime, timedelta, timezone

import collect
import export

STATUS = collect.ROOT / "web" / "public" / "refresh.json"
KST = timezone(timedelta(hours=9))
MIN_PER_QUESTION = 4  # 새 주에 질문 하나가 받아야 하는 답변 수. 평소에는 6편이다.
# 새 주의 "직접 해 보라" 비율이 이미 공개한 주들과 이만큼 벌어지면 멈춘다.
# 의자는 한 주에 6편뿐이라 평소에도 30%p까지 움직이므로 더 넓게 둔다.
MAX_SHIFT = 0.25
MAX_SHIFT_FEW = 0.4
FEW = 10  # 한 주 답변이 이보다 적으면 MAX_SHIFT_FEW를 쓴다.


def rate(weeks: list[dict]) -> float:
    return sum(week["tried"] for week in weeks) / max(1, sum(week["total"] for week in weeks))


def review(new: dict, old: dict, latest: str) -> list[str]:
    """그대로 공개하지 않고 사람이 읽어 봐야 할 이유를 찾는다."""
    reasons: list[str] = []
    found = {week["weekStart"] for question in new["questions"] for week in question["weeks"]}
    new_weeks = sorted({latest} | {day for day in found if day > old["weekTo"]})
    for item in [*new["items"], new["contrast"]]:
        asked = [question["weeks"] for question in new["questions"] if question["item"] == item["key"]]
        past = [week for weeks in asked for week in weeks if week["weekStart"] <= old["weekTo"]]
        # 멈춰 둔 주가 있으면 새 주가 여럿이다. 섞이면 이상한 주가 묻히므로 한 주씩 본다.
        for day in new_weeks:
            fresh = [week for weeks in asked for week in weeks if week["weekStart"] == day]
            limit = MAX_SHIFT_FEW if sum(week["total"] for week in fresh) < FEW else MAX_SHIFT
            if len(fresh) < len(asked) or any(week["total"] < MIN_PER_QUESTION for week in fresh):
                reasons.append(f"{day} {item['name']}: 답변이 모자랍니다.")
            elif past and abs(rate(fresh) - rate(past)) >= limit:
                reasons.append(f"{day} {item['name']}: 비율이 {rate(past):.0%}에서 {rate(fresh):.0%}로 바뀌었습니다.")
    if new["contrast"]["tried"] > old["contrast"]["tried"]:
        reasons.append(f"{new['contrast']['name']}: 직접 해 보라는 답변이 {new['contrast']['tried']}편 나왔습니다.")
    before = {step["id"] for item in old["items"] for step in item["steps"]}
    after = {step["id"] for item in new["items"] for step in item["steps"]}
    reasons += [f"사라진 단계: {step}" for step in sorted(before - after)]
    reasons += [f"새로 생긴 단계: {step}" for step in sorted(after - before)]
    return reasons


def missing_files(latest: str) -> int:
    """받았어야 하는데 없는 답변 파일 수"""
    chosen = json.loads(collect.QUESTIONS.read_text(encoding="utf-8"))
    items = json.loads((collect.ROOT / "pipeline" / "items.json").read_text(encoding="utf-8"))
    return sum(
        not (collect.RAW / (date.fromisoformat(latest) - timedelta(weeks=back)).isoformat() / f"{q['slug']}.json").exists()
        for item in items
        for q in chosen[item["key"]]
        for back in range(item["weeks"])
    )


def refresh(old: dict, status: dict, accept: bool) -> tuple[str, str | None, bool]:
    """결과, 아직 담지 못한 주, 사람에게 알릴지를 돌려준다."""
    latest = collect.latest_week(collect.Client(collect.load_key())).isoformat()
    print(f"가장 최근 측정 주 {latest}, 화면에 쓰는 주 {old['weekTo']}")
    if latest <= old["weekTo"]:
        return "current", None, False
    if status.get("result") == "held" and status.get("nextWeek") == latest and not accept:
        print("이미 멈춰 둔 주입니다. 확인한 뒤 accept를 켜고 실행해 주세요.")
        return "held", latest, False
    collect.main()
    if lost := missing_files(latest):
        sys.exit(f"받지 못한 답변 파일이 {lost}개 있습니다.")
    new = export.build()
    reasons = [] if accept else review(new, old, latest)
    if reasons:
        print("자료를 바꾸지 않고 멈췄습니다.", *reasons, sep="\n- ")
        return "held", latest, True
    export.write(new)
    return "current", None, False


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--accept", action="store_true", help="평소와 달라도 받아들인다")
    parser.add_argument("--record", action="store_true", help="달라진 것이 없어도 확인한 시각을 적는다")
    args = parser.parse_args()

    collect.load_key()  # 키가 없으면 상태를 남기지 않고 여기서 끝난다.
    old = json.loads(export.OUT.read_text(encoding="utf-8"))
    status = json.loads(STATUS.read_text(encoding="utf-8")) if STATUS.exists() else {}
    try:
        result, next_week, alert = refresh(old, status, args.accept)
    except (SystemExit, Exception) as error:  # 무엇이 잘못돼도 화면에 알릴 상태는 남긴다.
        print(f"갱신하지 못했습니다. {type(error).__name__}: {error}")
        result, next_week, alert = "failed", None, True

    shown = json.loads(export.OUT.read_text(encoding="utf-8"))["weekTo"]
    found = {"result": result, "weekStart": shown, "nextWeek": next_week}
    if args.record or any(status.get(key) != value for key, value in found.items()):
        checked = {"checkedAt": datetime.now(KST).isoformat(timespec="minutes"), **found}
        STATUS.parent.mkdir(parents=True, exist_ok=True)
        STATUS.write_text(json.dumps(checked, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"결과: {result}")
    if output := os.environ.get("GITHUB_OUTPUT"):
        with open(output, "a", encoding="utf-8") as file:
            file.write(f"alert={str(alert).lower()}\n")


if __name__ == "__main__":
    main()
