"""AI 답변 원문에서 "직접 해 보라"는 말과 몸으로 확인하라는 단계를 찾는다."""

import re

BODY = r"(앉아|누워|신어|써|착용해|만져|들어|입어|걸어|타|쳐|눌러)\s?(보|봐|봤|본)"
VISIT = r"(직접|매장|오프라인|쇼룸|가능하면|가능하다면)[^\n]{0,25}(시착|착용|체험|시승|청음|착석|테스트)"
TRY = re.compile(BODY + "|" + VISIT + r"|(착석|시착)\s?(테스트|체험)")

# 몸을 쓰지 않는 말. "써볼 수 있는 가격", "후기를 살펴보세요"처럼 겉모양만 비슷하다.
NOT_BODY = re.compile(
    r"(예를|이야기를|설명을|말을)\s?들어|살펴\s?보|알아\s?보|(써|타|입어|신어)\s?볼 수 있|볼 만|봤(다|던)|써본|후기를|리뷰를"
    r"|(써|타|신어|입어)\s?보고 (싶을 때|고른)"
)
# 권하거나 시키는 말. 이 말이 없으면 제품 설명으로 본다.
ADVICE = re.compile(
    r"세요|좋(습니다|아요|은 방법|고)|권(해|합|하|장)|추천|중요|필수|정확|안전|편이|해야|도움|확실|확인|방법|낮추|줄이|야 (합|돼|해)|맞춥"
)
# 해 보라는 말이 아니라 제품이나 매장을 설명하는 말. "추천 이유: 누워보고 살 수 있다는 장점", 후기 제목이 여기에 든다.
DESCRIBES = re.compile(r"추천 (대상|이유)|장점이|(구매|비교)하기 좋|후기$")
LINK = re.compile(r"\[([^\]]*)\]\([^)]*\)|https?://\S+")
MINUTES = re.compile(r"(\d{1,2})\s*(?:[~∼–-]\s*(\d{1,2}))?\s*분")

# 단계마다 "무엇이 몸에 어떻게 닿는지"를 말한 문장만 맞는다.
# "요추 지지대 높이 조절이 됩니다"처럼 제품 기능만 말한 문장은 맞지 않는다.
STEPS: dict[str, dict[str, re.Pattern[str]]] = {
    "chair": {
        "check.lumbar": re.compile(
            r"(허리\s?받침|요추|럼버|등받이|지지대|받침 위치)[^\n]{0,60}"
            r"(맞는지|맞아떨어|맞춰야|받쳐주는지|받치는지|받쳐주도록|닿는지|밀어내지|받쳐줘야)"
        ),
        "check.knee-back": re.compile(r"(무릎 뒤|오금)[^\n]{0,30}(누르|눌리|압박|여유|손가락)|다리 길이에 맞는지"),
        "check.feet": re.compile(r"발바닥이[^\n]{0,20}(닿|바닥)"),
        "check.armrest": re.compile(r"(어깨가|팔꿈치)[^\n]{0,20}(들리|들썩|떠|편하게 놓)"),
        # part로 시작하는 단계는 그 부분이 있는 의자나 매트리스에서만 묻는다.
        "part.recline": re.compile(
            r"(기댔|기대었|기울였|젖혔)을 때[^\n]{0,40}(받치|받쳐|넘어가|떨어지|뜨)"
            r"|등(판|받이)[^\n]{0,15}(움직이|기울이|젖히)[^\n]{0,10}편한지"
        ),
    },
    "motion": {
        "part.raise": re.compile(
            r"자주 (쓸|쓰는|사용할) (각도|동작|자세)[^\n]{0,20}(누워|자연스러운지|체험)"
            r"|상체를 (올렸|세웠)을 때[^\n]{0,30}(뜨|불편)|무중력[^\n]{0,20}체험해 보"
        ),
        "part.noise": re.compile(r"(매장|체험)[^\n]*소음[^\n]*(확인|비교)|소음[^\n]{0,40}(느껴지는지|직접 확인)"),
    },
    "mattress": {
        "gear.pillow": re.compile(r"(평소|쓰던|사용하는)[^\n]{0,12}베개"),
        "posture.usual": re.compile(r"(평소|실제)[^\n]{0,12}자세(로|\([^)]*\)로)"),
        "move.turn-side": re.compile(r"돌아누워|옆으로 (누운 자세|누웠을 때|잘 때)|옆으로도 누"),
        "check.back-gap": re.compile(r"허리가[^\n]{0,18}(뜨|꺼지|가라앉)"),
        "check.pressure": re.compile(r"(어깨|골반|엉덩이)[^\n]{0,18}(눌리|배기|압박|편한)"),
        "check.motion": re.compile(r"움직임이[^\n]{0,14}전달되는지"),
    },
}
# 단계가 맞지 않을 때 고치는 법. 조절할 부위와 몸에 맞는 기준을 함께 말한 문장만 맞는다.
# "높이 조절이 가능한 제품이 좋습니다"처럼 제품을 고르라는 문장은 맞지 않는다.
FIXES: dict[str, dict[str, re.Pattern[str]]] = {
    "chair": {
        "check.lumbar": re.compile(r"^(?!.*(수 있어|제품))(?=.*(조절|높낮이)).*(허리 곡선|굴곡|움푹|오목)"),
        "check.knee-back": re.compile(r"좌판 깊이.*(무릎 뒤|오금|다리 길이)|무릎 뒤.*좌판 깊이"),
        "check.feet": re.compile(r"발바닥.*(높이를 맞추|닿는 높이|발\s?받침)"),
        "check.armrest": re.compile(r"팔걸이.*(높이|조절).*(어깨가|팔꿈치)|어깨가.*(팔걸이 높이|높이로)"),
    },
}
TIMED = {"chair": re.compile(r"앉|착석|체험"), "mattress": re.compile(r"누워|누웠|체험")}
# 매트리스는 "눌림을 줄이는 폼이 좋다" 같은 제품 설명이 많아, 해 보거나 살피라는 말이 있을 때만 단계로 본다.
LYING = re.compile(r"누워\s?(보|봐|본|서)|체험|체감|확인|살펴|느낌이 (없|드)는지")


def sentences(text: str) -> list[str]:
    plain = LINK.sub(r"\1", text).replace("**", "").replace("\\", "")
    parts = re.split(r"(?<=[.!?])\s+|\n+", plain)
    return [part.strip() for part in parts if part.strip()]


def is_try(sentence: str) -> bool:
    """몸으로 해 보라고 권하는 문장인지 본다."""
    if not ADVICE.search(sentence) or DESCRIBES.search(sentence):
        return False
    if NOT_BODY.search(sentence) and not re.search(r"직접|매장", sentence):
        return False
    return bool(TRY.search(NOT_BODY.sub("", sentence)))


def minutes(sentence: str) -> tuple[int, int] | None:
    match = MINUTES.search(sentence)
    if not match:
        return None
    low = int(match[1])
    return low, int(match[2] or low)


def read_answer(text: str, item: str) -> dict:
    """답변 하나에서 해 보라는 문장, 단계별 근거 문장, 단계별 고치는 법, 해 보는 시간을 뽑는다."""
    tries: list[str] = []
    steps: dict[str, list[str]] = {}
    fixes: dict[str, list[str]] = {}
    span: tuple[int, int] | None = None
    for sentence in sentences(text):
        tried = is_try(sentence)
        if tried:
            tries.append(sentence)
        if item in TIMED and tried and TIMED[item].search(sentence) and minutes(sentence):
            span = span or minutes(sentence)
            steps.setdefault("duration.stay", []).append(sentence)
        if item == "mattress" and not LYING.search(sentence):
            continue
        if ADVICE.search(sentence):
            for key, pattern in STEPS.get(item, {}).items():
                if pattern.search(sentence):
                    steps.setdefault(key, []).append(sentence)
            for key, pattern in FIXES.get(item, {}).items():
                if pattern.search(sentence):
                    fixes.setdefault(key, []).append(sentence)
    return {"tries": tries, "steps": steps, "fixes": fixes, "minutes": span}
