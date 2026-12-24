"""AI 답변 원문에서 "직접 해 보라"는 말과 테스트 단계를 찾는다."""

import re

# 몸으로 해 보라는 말. "후기를 직접 확인"처럼 몸을 쓰지 않는 말은 걸리지 않는다.
TRY = re.compile(
    r"(앉아|누워|신어|써|착용해|만져|들어|입어|베어|걸어|타)\s?"
    r"(보고|보거나|보는|보세요|보시|보며|보면서|보기|본\s|봐야|봐요|볼 수|보면|봤을)"
    r"|직접\s?(시착|착용|체험|시승|청음)"
    r"|(매장|직접)[^.\n]{0,12}(착석|시착|시승|청음|체험)"
    r"|시착(하|을|\s시간)|신고,?\s?걸"
)
# 듣고 보는 말과 헷갈리는 표현
NOT_BODY = re.compile(r"(예를|이야기를|설명을|말을)\s?들어|살펴\s?보|알아\s?보|비교해\s?보")

# 무엇을 하라는 문장인지 가르는 말. 제품 설명 문장을 걸러 낸다.
DIRECTIVE = re.compile(
    r"확인|체크|살펴|점검|느껴|보세요|보시|봐야|해야|않아야|방문하세요|좋(습니다|아요|은 방법)|권(해|합|하)|추천|중요|필수|정확"
)

STEPS: dict[str, re.Pattern[str]] = {
    "gear.socks": re.compile(r"양말"),
    "gear.pillow": re.compile(r"베개"),
    "time.afternoon": re.compile(r"오후|저녁"),
    "posture.usual": re.compile(r"(평소|실제)[^.\n]{0,8}자세"),
    "move.turn-side": re.compile(r"옆으로\s?(돌아|누)|돌아누"),
    "move.downhill": re.compile(r"내리막|앞으로 밀"),
    "move.walk": re.compile(r"걸어|걸을 때|걷는"),
    "check.lumbar": re.compile(r"요추|허리\s?(받침|지지대)"),
    "check.seat-depth": re.compile(r"좌판[^.\n]{0,8}깊이"),
    "check.seat-height": re.compile(r"(좌판|좌석|의자)[^.\n]{0,8}높이|발(바닥)?이 바닥"),
    "check.armrest": re.compile(r"팔걸이"),
    "check.back-gap": re.compile(r"허리가?[^.\n]{0,12}(뜨|꺼지)"),
    "check.pressure": re.compile(r"(어깨|골반|엉덩이)[^.\n]{0,14}(눌리|압박|배기)"),
    "check.motion": re.compile(r"(움직임|흔들림)[^.\n]{0,12}(전달|적)"),
    "check.toe": re.compile(r"발가락|발톱"),
    "check.heel": re.compile(r"뒤꿈치"),
    "check.foot-width": re.compile(r"발볼|발등"),
}

MINUTES = re.compile(r"(\d{1,2})\s*(?:[~∼–-]\s*(\d{1,2}))?\s*분")


def sentences(text: str) -> list[str]:
    parts = re.split(r"(?<=[.!?])\s+|\n+", text.replace("**", ""))
    return [part.strip() for part in parts if part.strip()]


def is_try(sentence: str) -> bool:
    return bool(TRY.search(NOT_BODY.sub("", sentence)))


def minutes(sentence: str) -> tuple[int, int] | None:
    """몸으로 해 보는 시간. 배송이나 산행 시간을 세지 않도록 해 보라는 문장에서만 읽는다."""
    match = MINUTES.search(sentence) if is_try(sentence) else None
    if not match:
        return None
    low = int(match[1])
    return low, int(match[2] or low)


def read_answer(text: str) -> dict:
    """답변 하나에서 해 보라는 문장, 단계별 근거 문장, 시간을 뽑는다."""
    tries: list[str] = []
    steps: dict[str, str] = {}
    spans: list[tuple[int, int]] = []
    for sentence in sentences(text):
        if is_try(sentence):
            tries.append(sentence)
        span = minutes(sentence)
        if span:
            spans.append(span)
        if is_try(sentence) or DIRECTIVE.search(sentence):
            for key, pattern in STEPS.items():
                if pattern.search(sentence):
                    steps.setdefault(key, sentence)
    return {"tries": tries, "steps": steps, "minutes": spans}
