# 앉아 보라길래

AI에게 의자를 추천받으면 "매장에서 직접 앉아 보라"는 말이 자주 붙습니다.
이 서비스는 AI가 해 보라고 한 것을 순서대로 안내합니다. 지금 앉은 의자로 먼저 해 보고, 매장 의자와 견줍니다.

지금은 데이터를 확인하는 단계이며, 화면은 아직 없습니다.

출처: [GenRank.com](https://www.genrank.com)

## 실행

Python 3.12 이상이 필요합니다. 따로 설치할 패키지는 없습니다.

1. `.env.example`을 `.env`로 복사하고 GenRank API 키를 적습니다.
2. 답변을 받습니다. 이미 받은 답변은 건너뜁니다.

   ```
   python pipeline/collect.py
   ```

3. 품목별로 "직접 해 보라"는 답과 테스트 단계를 셉니다.

   ```
   python pipeline/check.py
   ```

## 쓰는 GenRank.com API v2

| 경로 | 쓰는 곳 |
|---|---|
| `GET /runs` | 측정이 끝난 가장 최근 주 확인 |
| `GET /categories` | 품목에 맞는 카테고리 찾기 |
| `GET /categories/{key}/questions` | 카테고리의 질문 목록 |
| `GET /questions/results` | 최근 주 답변을 한 번에 받기 |
| `GET /questions/{slug}/results` | 지난 주 답변 받기 |

답변 원문은 `data/raw/`에만 저장하며 저장소에 올리지 않습니다.

## 쓴 도구

- Claude Code: 데이터 수집·추출 스크립트와 문서 초안 작성
