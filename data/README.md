# ko-temporal 데이터셋

한국어 문장 속 날짜·시간 표현과 그 기대값 294개. [ko-chrono](../README.md)의 테스트 예문
([tests/cases](../tests/cases))을 언어와 상관없이 쓸 수 있게 JSON으로 낸 것이다.
다른 언어로 만든 한국어 날짜 파서나 LLM 프롬프트를 같은 기준으로 채점할 때 쓴다.

파일: [ko-temporal.json](./ko-temporal.json)

## 형식

```json
{
  "name": "ko-temporal",
  "ref": "2026-10-30T14:00",
  "timezone": "Asia/Seoul",
  "cases": [
    { "text": "담주 월욜 점심 ㄱ?", "date": "2026-11-02T12:00", "end": null, "source": "messenger" },
    { "text": "다음주 수요일까지 제출해주세요", "date": "2026-10-30T14:00", "end": "2026-11-04T23:59", "source": "messenger" },
    { "text": "5일장 열리는 날", "date": null, "end": null, "source": "messenger" }
  ]
}
```

| 필드 | 뜻 |
|---|---|
| `name` | 데이터셋 이름 (`ko-temporal`) |
| `description` | 한 줄 설명 |
| `version` | 형식 버전. 필드의 뜻이 바뀌면 올린다 |
| `ref` | 기준 시각. 모든 문장을 이 시각에 들었다고 보고 해석한다. 2026-10-30은 **금요일** |
| `timezone` | `ref`·`date`·`end`가 어느 지역의 벽시계인지 (`Asia/Seoul`) |
| `format` | 시각 형식 설명 (아래와 같음) |
| `license` | 라이선스 (`MIT`, 저장소와 같음) |
| `source` (최상위) | 원본 예문이 있는 곳 |
| `cases` | 문장 목록 |
| `text` | 입력 문장 그대로 (오타·줄임말 포함) |
| `date` | 기대하는 시점, `YYYY-MM-DDTHH:mm` 벽시계. 날짜 표현이 없으면 `null` |
| `end` | 마감·구간의 끝. 없으면 `null` |
| `source` (문장) | `messenger`(메신저 말투 112개) 또는 `stress`(오타·업무 메일·날짜 아닌 숫자 182개) |

시각에 초와 오프셋이 없는 건 일부러다. "내일 3시"는 어느 시간대에서 듣든 그 지역의 3시이므로,
비교할 때는 `ref`를 자기 환경의 로컬 시각으로 놓고 결과도 로컬 벽시계로 비교하면 된다.

## 기대값을 정한 원칙

기대값은 사람이 판단해서 적었고, 판단 기준은 [CLAUDE.md의 확정 규칙](../CLAUDE.md)이다. 채점할 때 차이가 자주 나는 것:

- **날짜 없는 시각은 다가오는 그 시각.** 금 14시에 "9시에 보자" → 토 09:00. 이미 지났으면 다음 날 (규칙 4)
- **오전·오후 없는 1\~6시는 오후.** "3시에 보자" → 15:00. 7\~11시와 12시는 그대로 (규칙 20)
- **관례 시각:** 아침 8시, 점심 12시, 퇴근 18시, 저녁 19시, 밤 21시. 시간대 말만 있으면 오전 9시, 오후 15시 (규칙 25)
- **시각 없는 날짜는 00:00.** "다음 달 초" → 11/01 00:00
- **마감("\~까지", "\~안에")은 `date` = `ref`, `end` = 마감.** 시각이 없는 마감은 그날 23:59 (규칙 7·18)
- **주는 월요일에 시작.** "다음주 X요일"은 다음 주의 X요일, "X요일" 단독은 오늘 포함 다가오는 X요일 (규칙 1\~3)
- **애매하면 `null`.** "5일장", "3월 매출"의 "3월"처럼 날짜가 아닐 수도 있는 말은 잡지 않는 쪽이 기대값인 경우가 있다 (규칙 10). 단 "3월 매출"은 지난 달이라 내년 3월로 본다

관례 시각(저녁 18시냐 19시냐)은 정답이 하나가 아니다. 다른 구현을 채점할 때는 이 차이를 따로 세는 것을 권한다.
[bench/RESULTS.md](../bench/RESULTS.md)가 Gemini를 채점할 때 그렇게 나눴다.

## 한계

- **ko-chrono에 유리하다.** ko-chrono를 만들면서 쓰고, 틀린 것을 고쳐 온 문장이다. ko-chrono는 이 셋에서 294/294를 맞힌다.
- Claude가 쓴 문장이다. 실제 카톡·슬랙에서 모은 문장이 아니다.
- 반복 일정(`recurrence`)과 모호성(`ambiguity`)은 아직 담지 않는다. `date`·`end`만 채점한다.

## 다른 데이터셋과의 대응

[microsoft/Recognizers-Text](https://github.com/microsoft/Recognizers-Text)의 `Specs/DateTime/Korean/*.json`(MIT, 2022년 마지막 수정)에도
한국어 날짜 문장이 있다. 필드 대응은 `Input` ↔ `text`, `Context.ReferenceDateTime` ↔ `ref`,
`Results[].Resolution.values[].value` ↔ `date`(단일 시점의 경우. 구간 표현의 대응은 확인하지 않았다). 그쪽은 문장 속 위치(`Start`·`End`)와 TIMEX까지 채점하고,
문장이 "\~에 돌아갈 겁니다" 같은 문어체 위주다. 이 데이터셋은 메신저 말투와 마감 표현에 집중한다.

## 다시 만들기

원본은 `tests/cases/*.ts`다. 예문을 고친 뒤:

```sh
npm run dataset
```

`npm test`가 JSON이 원본과 같은지, ko-chrono가 JSON의 기대값을 전부 맞히는지 검사한다.
