"""받아 둔 답변으로 품목마다 테스트 단계가 충분히 나오는지 센다."""

import json
import sys
from collections import Counter
from pathlib import Path

from extract import read_answer

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
MIN_ANSWERS = 2  # 답변 몇 편 이상에 나온 단계만 화면에 쓸지
MIN_STEPS = 3
MIN_TRY_RATIO = 0.6


def load_answers(slugs: list[str]) -> list[str]:
    texts: list[str] = []
    for slug in slugs:
        for path in sorted(RAW.glob(f"*/{slug}.json")):
            result = json.loads(path.read_text(encoding="utf-8"))
            texts += [r["response_text"] for r in result["responses"] if r["status"] == "ok" and r["response_text"]]
    return texts


def report(name: str, texts: list[str]) -> bool:
    answers = [read_answer(text) for text in texts]
    tried = [answer for answer in answers if answer["tries"]]
    counts = Counter(key for answer in answers for key in answer["steps"])
    kept = {key: count for key, count in counts.most_common() if count >= MIN_ANSWERS}
    timed = [answer for answer in tried if answer["minutes"]]
    ratio = len(tried) / len(answers) if answers else 0.0
    passed = ratio >= MIN_TRY_RATIO and len(kept) >= MIN_STEPS

    print(f"\n[{'통과' if passed else '미달'}] {name}: 답변 {len(answers)}편")
    print(f"  직접 해 보라: {len(tried)}편 ({ratio:.0%}), 그중 시간을 말한 답: {len(timed)}편")
    print(f"  {MIN_ANSWERS}편 이상에 나온 단계 {len(kept)}개: {', '.join(f'{k} {n}' for k, n in kept.items()) or '없음'}")
    once = [key for key, count in counts.items() if count < MIN_ANSWERS]
    if once:
        print(f"  1편에만 나온 단계: {', '.join(once)}")
    return passed


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    chosen_file = RAW / "questions.json"
    if not chosen_file.exists():
        sys.exit("받아 둔 답변이 없습니다. python pipeline/collect.py를 먼저 실행해 주세요.")
    chosen = json.loads(chosen_file.read_text(encoding="utf-8"))
    items = json.loads((ROOT / "pipeline" / "items.json").read_text(encoding="utf-8"))

    results: dict[str, bool] = {}
    unmatched: list[str] = []
    for item in items:
        texts = load_answers([question["slug"] for question in chosen.get(item["key"], [])])
        results[item["key"]] = report(item["name"], texts)
        for text in texts:
            answer = read_answer(text)
            used = set(answer["steps"].values())
            unmatched += [f"{item['name']}\t{sentence}" for sentence in answer["tries"] if sentence not in used]

    (RAW / "unmatched.txt").write_text("\n".join(unmatched), encoding="utf-8")
    print(f"\n의자: {'통과' if results.get('chair') else '미달'} / 전체: {len(results)}개 중 {sum(results.values())}개 통과")
    print(f"단계로 분류하지 못한 문장 {len(unmatched)}개는 data/raw/unmatched.txt에 적었습니다.")


if __name__ == "__main__":
    main()
