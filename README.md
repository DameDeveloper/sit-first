# 앉아 보라길래

https://sit-first.vercel.app

AI에게 "허리에 좋은 사무용 의자 추천해 줘"라고 물으면 답변 24편 중 19편이 직접 앉아 보라고 합니다. 노트북은 120편 중 0편입니다(이번 수집 범위 기준. 질문 수와 내용이 달라 같은 조건의 비교는 아닙니다).
(GenRank.com, 2026년 12월 6일 주부터 12월 27일 주까지 4주. 의자는 질문 1개, 노트북은 질문 5개의 답변입니다. 화면의 숫자는 매주 최근 4주 답변으로 바뀝니다.)

같은 품목도 묻는 말에 따라 다릅니다. 매트리스는 "허리가 안 좋은 사람에게 좋은 매트리스 브랜드는?"이라고 물으면 24편 중 23편이 누워 보라고 하지만, "50만원 이하 퀸사이즈 매트리스 추천해 줘"라고 물으면 3편뿐입니다.

그래서 매트리스는 AI에게 물어볼 말을 먼저 고릅니다. 그 질문의 답변이 말한 확인을 앞에 두고, 그렇게 물었다면 놓쳤을 확인을 뒤에 더해 순서를 짭니다. 같은 기간에 "라텍스 매트리스 추천해 줘"를 고르면 답변에 나온 3가지부터 묻고, 빠진 2가지(옆으로 눕기, 허리)를 더합니다.

이 서비스는 AI가 해 보라고 한 것을 순서대로 안내합니다. 지금 앉은 의자로 먼저 해 보고, 매장 의자와 비교합니다.

![휴대폰 화면 세 장. 첫 화면에서 첫 질문에 답하고, 두 번째 질문에 답하고, 매장 의자와 비교한 결과를 본다.](docs/phone.webp)

휴대폰 화면(390×844)입니다. 왼쪽부터 첫 화면, 두 번째 질문, 비교 결과이며 결과의 답은 예시입니다.

## 쓰는 GenRank.com API v2

`pipeline/collect.py`가 `https://www.genrank.com`에서 부르고, 받은 답변은 `web/data/steps.json`을 거쳐 화면의 숫자와 인용문이 됩니다.

| 경로 | 쓰는 곳 |
|---|---|
| `GET /api/v2/runs` | 측정이 끝난 가장 최근 주 확인 |
| `GET /api/v2/categories` | 품목에 맞는 카테고리 찾기 |
| `GET /api/v2/categories/{key}/questions` | 카테고리의 질문 목록 |
| `GET /api/v2/questions/results` | 최근 주 답변을 한 번에 받기 |
| `GET /api/v2/questions/{slug}/results` | 지난 주 답변 받기 |

답변 원문은 `data/raw/`에만 저장하며 저장소에 올리지 않습니다.

## 오류와 빈 결과

| 상황 | 화면 |
|---|---|
| 새 답변 확인이 늦을 때 | 1.5초가 지나면 확인 중이라고 알리고, 저장된 답변으로 바로 해 볼 수 있다고 적습니다. |
| 확인에 실패했을 때 | 확인하지 못했다고 알리고 `다시 확인하기`를 보여 줍니다. |
| API에서 새 답변을 받지 못했거나 갱신이 멈췄을 때 | 받지 못한 날짜나 까닭과 함께, 지금 어느 주의 답변을 보여 주는지 적습니다. |
| 답변에서 단계를 찾지 못했을 때 | 해 볼 단계가 없다고 알리고 다른 품목의 테스트로 잇습니다. |
| 3D 모형을 그릴 수 없을 때 | 2D 도면으로 대신합니다. |
| 기기에 저장할 수 없을 때 | 창을 닫으면 결과가 사라진다고 미리 알립니다. |
| 결과를 보내지 못했을 때 | 직접 복사할 수 있게 글을 보여 줍니다. |

화면 코드는 위에서부터 세 줄이 `web/components/Freshness.tsx`, 단계가 없을 때가 `web/components/ItemPage.tsx`, 3D가 `web/components/Stage.tsx`, 저장과 보내기가 `web/components/TestFlow.tsx`에 있습니다.

## 쓰는 순서

1. 첫 화면에서 첫 질문에 바로 답하고, 지금 앉은 의자로 다섯 단계를 해 봅니다. 이 결과가 내 기준이 됩니다.
2. 불편한 곳이 있으면 AI가 말한 기준에 맞춰 의자를 조절하고 다시 답합니다. 조절할 수 없거나 조절해도 불편한 곳은 매장에서 찾을 것으로 남습니다.
3. 매장 의자에 이름을 붙이고 같은 순서로 해 봅니다.
4. 내 의자보다 더 편한 곳, 더 불편한 곳, 확인 못 한 곳을 보고, 문장으로 보냅니다. 여러 제품을 재면 한 표에 모아 PDF로 저장할 수 있습니다.

첫 단계에서 종류를 고르면 확인할 단계가 달라집니다. 구성이 다른 의자끼리는 양쪽에 다 있는 단계만 비교합니다.

| 종류 | 더해지는 단계 | AI 답변의 근거 |
|---|---|---|
| 의자: 목받침 | 목받침 | 없음 |
| 의자: 등 젖히기 | 등 젖히기 | 있음 |
| 의자: 다리 받침 | 다리 받침 | 없음 |
| 매트리스: 각도 조절 | 각도 올리기, 모터 소음 | 있음 |
| 매트리스: 접이식 | 접히는 선, 바닥 느낌 | 없음 |

매트리스도 같은 방식입니다. 다만 매트리스는 그 자리에서 고칠 수 없어 2번이 없습니다. 답은 쓰는 사람의 기기에만 저장됩니다. 다시 열면 첫 화면이 하던 테스트나 결과로 이어 주고, 내 기준은 링크로 다른 기기에 옮길 수 있습니다.

출처: [GenRank.com](https://www.genrank.com)

## 실행

### 화면

Node.js 20.9 이상이 필요합니다. 화면에 쓰는 자료(`web/data/steps.json`)가 들어 있어 API 키 없이 실행됩니다.

```
cd web
npm install
npm run dev
```

테스트는 `npm test`로 실행합니다(답변 받기는 저장소 맨 위에서 `python -m unittest discover pipeline`). TypeScript 파일을 바로 읽으므로 Node.js 22.18 이상이 필요합니다.

### 자료 다시 만들기

Python 3.12 이상이 필요합니다. 따로 설치할 패키지는 없습니다.

1. `.env.example`을 `.env`로 복사하고 GenRank API 키를 적습니다.
2. 답변을 받습니다. 이미 받은 답변은 건너뜁니다.

   ```
   python pipeline/collect.py
   ```

   `pipeline/items.json`의 품목이나 질문 조건을 바꿨다면 `pipeline/questions.json`을 지우고 다시 실행합니다.

3. 품목별로 "직접 해 보라"는 답과 테스트 단계를 셉니다. 근거로 잡힌 문장은 `data/raw/review.txt`에서 모두 읽을 수 있습니다.

   ```
   python pipeline/check.py
   ```

4. 화면에 쓸 자료를 만듭니다.

   ```
   python pipeline/export.py
   ```

### 매주 자동으로 바꾸기

Claude Code의 클라우드 예약 작업이 월·수·금요일 오전 10시 30분에 `pipeline/refresh.py`를 실행합니다. 새 측정 주가 끝났으면 답변을 받아 `web/data/steps.json`을 다시 만들고, 테스트와 빌드가 되면 커밋해 올립니다.

다음 가운데 하나라도 있으면 자료를 바꾸지 않고 사람이 확인할 때까지 멈춥니다.

- 새 주의 답변이 모자란 질문이 있을 때(질문마다 4편 미만)
- "직접 해 보라"는 비율이 이미 공개한 주들보다 25%p 이상 달라졌을 때(한 주 답변이 6편뿐인 의자는 40%p)
- 노트북 답변에서 직접 해 보라는 말이 새로 나왔을 때
- 단계가 사라지거나 새로 생겼을 때

멈춘 주는 이렇게 확인합니다.

1. 멈춘 실행이 남긴 출력에서 이유를 봅니다.
2. `python pipeline/collect.py`와 `python pipeline/check.py`를 실행하고 `data/raw/review.txt`에서 근거 문장을 읽습니다. 잘못 센 문장이 있으면 `pipeline/extract.py`를 고칩니다.
3. 새로 생긴 단계가 있으면 화면에서 묻는 말을 `web/lib/prompts.ts`에 적습니다. 없으면 빌드가 멈춥니다.
4. `python pipeline/refresh.py --accept`를 실행하고, 바뀐 `web/data/steps.json`과 `web/public/refresh.json`을 커밋합니다.

결과는 `web/public/refresh.json`에 남고, 화면은 이 파일을 읽어 새 답변이 있는지, 갱신이 늦어지거나 실패했는지 알립니다. 이 파일을 읽지 못해도 테스트는 그대로 할 수 있습니다.

GenRank.com이 어떤 주에 재지 않은 질문은 그 주의 답변이 없는 것으로 두고 셉니다. 그 주가 새 주이면 답변이 모자란 것으로 보고 멈춥니다.

GitHub Actions(`.github/workflows/refresh.yml`)에서도 손으로 실행할 수 있습니다. 레포 Settings의 Secrets and variables > Actions에 `GENRANK_API_KEY`를 등록해야 합니다.

## 휴대폰 화면

집과 매장에서 휴대폰으로 쓰는 것을 먼저 생각하고 만들었습니다.

- 폭 320px까지 옆으로 밀리거나 답이 꺾이지 않습니다. 첫 질문과 답 버튼은 320×640 화면에서도 내리지 않고 보입니다.
- 한 화면에 한 질문만 두고, 답 버튼은 높이 52px 이상입니다. 답하면 짧게 진동합니다(지원하는 기기).
- 시간 재기는 화면이 꺼졌다 켜져도 시작한 때부터 계산하고, 끝나면 소리와 진동으로 알립니다.
- PC에서는 숫자 키 1, 2, 3으로 답할 수 있습니다. 동작 줄이기를 켠 기기에서는 움직임을 줄입니다.

## 도면과 3D 모형

테스트는 본문을 덮는 전체 화면에서 한 번에 한 질문씩 합니다. 주소 끝의 `#test`로 여닫으므로 뒤로 가기로도 닫히고, 답하던 것은 남아 있어 이어서 할 수 있습니다. 단계마다 확인할 곳을 짚는 3D 모형이 먼저 보이고, `도면`을 누르면 2D 개념도로 바뀝니다. 결과는 본문의 한 구역에 남습니다.

화면의 의자(메시, 패드, 척추 뼈대, 게이밍, 리클라이너)와 매트리스(스프링, 메모리폼, 라텍스, 접이식, 각도 조절)는 `web/public/models/`의 GLB를 three.js로 그립니다. 3D로 보면 모형 전체가 보이고 지금 확인하는 부품만 오렌지로 켜집니다. 고치는 단계에서는 해당 부품이 움직이고, 3D를 그릴 수 없으면 도면만 보여 줍니다. 사무용 의자의 목받침과 다리 받침은 `chair-*-parts.glb`에 따로 있고, 게이밍 의자의 다리 받침은 메시 의자의 것을 씁니다. 리클라이너 발판은 링크마다 도는 각이 달라 `web/lib/legrest.ts`가 자리를 계산합니다. 각도 조절 침대를 내리고 옆으로 눕는 단계에서는 메모리폼 매트리스를 `adjust-frame-flat.glb`(내린 침대틀) 위에 올립니다. 보기용 모형이며 눌림은 하중 계산이 아닙니다.

원본 GLB는 저장소에 없습니다. 바뀐 원본은 아래처럼 줄여 넣습니다. 부품 이름으로 움직이므로 `join`과 `flatten`은 꺼야 합니다.

```
npx @gltf-transform/cli@4 optimize 원본.glb web/public/models/이름.glb --compress meshopt --texture-compress webp --texture-size 512 --join false --flatten false --palette false --instance false --simplify-ratio 0.15 --simplify-error 0.0008
```

공유 그림의 의자·매트리스는 `web/og-art/`에 있는, 사이트의 3D 화면을 찍은 그림입니다. 같은 폴더의 `share-font.ttf`는 공유 그림용으로, Wanted Sans에서 그림 생성기가 읽지 못하는 레이아웃 표(GSUB, GPOS, GDEF)를 빼고 이름을 바꾼 것입니다(SIL OFL, `OFL.txt`).

## 단계를 고르는 기준

- 최근 4주 답변 가운데 2편 이상이 말한 단계만 보여 줍니다.
- "요추 지지대 높이를 조절할 수 있습니다" 같은 제품 설명은 세지 않고, "허리받침이 허리에 맞는지 확인하세요"처럼 몸으로 확인하라는 문장만 셉니다. "추천 이유: 매장에서 누워보고 살 수 있다는 장점" 같은 매장 설명과 후기 제목도 세지 않습니다.
- 단계 후보는 `pipeline/extract.py`에 규칙으로 적어 두었고, 답변에서 확인된 것만 남습니다. 답변 수, 시간, 발췌문은 API 답변에서 나옵니다. 화면에서 묻는 말은 `web/lib/prompts.ts`에 적은 틀입니다.
- 질문을 고르면 그 질문의 답변 2편 이상이 말한 단계를 많이 말한 순서로 앞에 둡니다. 시간 재기는 다른 단계로 가면 멈추므로 그 가운데 마지막에 둡니다. 나머지 단계는 빼지 않고 뒤에 두며, 여기까지만 하고 끝낼 수도 있습니다. 2편 이상이 말한 단계가 없는 질문은 기본 순서로 묻습니다(`web/lib/protocol.ts`).
- 의자는 답변을 받는 질문이 하나뿐이라 물어볼 말을 고르지 않습니다.
- 근거 문장에는 그 문장을 말한 AI와 측정 주, 그 답변이 인용한 곳을 적습니다. 인용은 답변 전체에 붙은 것이라 문장마다의 출처는 아닙니다.
- 고치는 법은 조절할 부위와 몸에 맞는 기준을 함께 말한 답변이 2편 이상일 때만 보여 줍니다. "높이 조절이 가능한 제품이 좋습니다"처럼 제품을 고르라는 문장은 세지 않습니다.
- 기본 단계나 고치는 법에 출처가 없으면 빌드가 멈춥니다.
- 종류별 단계(`web/lib/shapes.ts`)는 근거를 찾지 못해도 보여 주되, 화면에 "AI 답변에는 없는 일반 확인"이라고 적고, 리포트에서도 AI 답변과 섞지 않고 "저희가 더한 확인"에 따로 둡니다. 새 주에 근거가 생기거나 사라지면 표시도 저절로 바뀝니다.

## 답변을 받은 질문

- 의자: [허리에 좋은 사무용 의자 추천해 줘](https://www.genrank.com/ko-kr/q/home-furniture-best-office-chair)
- 각도 조절 침대(종류별 단계에만 쓰고 매트리스 답변 수에는 넣지 않음): [모션베드 괜찮은 브랜드 추천해 줘](https://www.genrank.com/ko-kr/q/home-mattresses-best-motion-bed)
- 노트북(비교용): [대학생 노트북 추천해 줘](https://www.genrank.com/ko-kr/q/electronics-computers-best-general), [가성비 좋은 고성능 노트북은?](https://www.genrank.com/ko-kr/q/budget-laptops-strong-performance-ko), [게이밍 노트북 추천해 줘](https://www.genrank.com/ko-kr/q/electronics-computers-best-general-2), [일상 업무에 가장 좋은 노트북은?](https://www.genrank.com/ko-kr/q/laptops-everyday-productivity-ko), [소프트웨어 개발에 가장 좋은 노트북은?](https://www.genrank.com/ko-kr/q/laptops-software-development-ko)
- 매트리스: [가장 좋은 매트리스는?](https://www.genrank.com/ko-kr/q/mattresses-overall-ko), [가성비 좋은 매트리스는?](https://www.genrank.com/ko-kr/q/affordable-mattresses-ko), [허리가 안 좋은 사람에게 좋은 매트리스 브랜드는?](https://www.genrank.com/ko-kr/q/mattress-brands-back-pain), [라텍스 매트리스 추천해 줘](https://www.genrank.com/ko-kr/q/home-mattresses-best-latex), [50만원 이하 퀸사이즈 매트리스 추천해 줘](https://www.genrank.com/ko-kr/q/home-mattresses-transactional-memory-foam), [스프링 매트리스 좋은 브랜드 추천해 줘](https://www.genrank.com/ko-kr/q/home-mattresses-best-spring)

각도 조절 침대를 뺀 질문 12개는 `/q/{질문 이름}` 주소에 페이지가 하나씩 있습니다. 주별 답변 수, 그 질문의 답변이 확인하라고 한 것, 다르게 물었을 때의 차이를 보여 줍니다. 같은 매트리스라도 허리를 물으면 24편 중 23편이, 50만원 이하를 물으면 24편 중 3편이 누워 보라고 했습니다.

공유 그림(`/og/*.png`)은 빌드할 때 같은 자료로 그립니다.

## 쓴 도구

- Claude Code: 데이터 수집·추출 스크립트, 화면 코드와 그림, 문서 초안 작성
- Next.js, React, TypeScript, three.js, Framer Motion, Lucide, Python 표준 라이브러리
- 글꼴: 화면은 IBM Plex Sans KR (IBM, SIL OFL), 인용문은 Noto Serif KR (Google, SIL OFL), 공유 그림은 Wanted Sans (원티드랩, SIL OFL)
