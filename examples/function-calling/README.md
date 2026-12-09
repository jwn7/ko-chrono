# LLM 도구 호출(function calling)에 붙이기

LLM은 "다음주 금요일"이 며칠인지 자주 틀립니다. 우리 [벤치](../../bench/RESULTS.md)에서는 기준 시각과 요일을 프롬프트에 넣어 줘도
Gemini Flash-Lite가 112문장 중 98개만 맞혔습니다. 날짜 계산은 ko-chrono에 맡기고, 모델은 사용자가 쓴 말을 그대로 넘기게 하는 예제입니다.

```sh
npm run build
node examples/function-calling/tool.mjs "다음주 금요일까지 보고서"
```

```json
{
  "found": true,
  "text": "다음주 금요일까지",
  "date": "2026-10-30T14:00+09:00",
  "end": "2026-11-06T23:59+09:00",
  "hasTime": false,
  "recurrence": null,
  "needsLLM": false
}
```

(결과는 실행한 날에 따라 다릅니다. 위는 2026-10-30(금) 14:00 기준)

[tool.mjs](./tool.mjs)에 두 가지가 있습니다.

- `dateTool`: 도구 정의. 이름은 `resolve_korean_date`, 입력은 `{ text, timezone? }`
- `resolveKoreanDate(input)`: 모델이 보낸 입력을 받아 결과 객체를 돌려주는 처리기

API 키도 네트워크 호출도 없습니다. 아래처럼 쓰는 SDK에 맞게 감싸서 넘기면 됩니다.

## 설계

- **기준 시각은 처리기가 정합니다.** 입력에 "오늘 날짜"를 받지 않습니다. 모델이 지어낸 오늘이 끼어들지 않게 서버 시각을 씁니다.
- **시각은 문자열로 냅니다.** `Date`를 그대로 JSON에 넣으면 `2026-10-31T06:00:00.000Z`(UTC)가 되어 모델이 서울 15시를 6시로 말하기 쉽습니다. 그래서 `interval`과 같은 `2026-10-31T15:00+09:00` 형식으로 냅니다.
- **`needsLLM`이 true면 모델이 판단합니다.** 날짜를 못 찾았거나(`found: false`), "3시"처럼 오전·오후가 애매할 때(`ambiguity`, `alternatives`)입니다. 모델이 문맥으로 고르거나 사용자에게 다시 묻게 하면 됩니다.

## Anthropic (Claude)

도구 정의의 스키마 필드는 `input_schema`입니다. 결과는 `tool_use_id`를 붙인 `tool_result` 블록으로 돌려줍니다.

```js
import { dateTool, resolveKoreanDate } from './tool.mjs';

const tools = [{ name: dateTool.name, description: dateTool.description, input_schema: dateTool.parameters }];

// 응답의 tool_use 블록마다
const toolResult = {
  type: 'tool_result',
  tool_use_id: block.id,
  content: JSON.stringify(resolveKoreanDate(block.input)),
};
// toolResult를 다음 user 메시지의 content 맨 앞에 넣어 보낸다
```

## OpenAI (Responses API)

도구 정의는 `{ type: 'function', name, description, parameters }`입니다. 결과는 `call_id`를 붙인 `function_call_output`으로 돌려주고, `output`은 문자열입니다.

```js
const tools = [{ type: 'function', ...dateTool }];

// 응답의 function_call 항목마다
const output = {
  type: 'function_call_output',
  call_id: item.call_id,
  output: JSON.stringify(resolveKoreanDate(JSON.parse(item.arguments))),
};
```

`strict: true`를 쓰려면 OpenAI 문서대로 모든 속성을 `required`에 넣어야 합니다. `timezone`은 선택값이라 이 예제는 strict를 켜지 않았습니다.

## Gemini

`dateTool.parameters`는 JSON Schema 그대로라 Gemini의 함수 선언에도 넣을 수 있습니다. 다만 Gemini 문서는 2026-12-05 현재 Interactions API로 바뀌는 중이라 필드 이름은 [공식 문서](https://ai.google.dev/gemini-api/docs/function-calling)에서 확인하세요.

## 확인한 문서 (2026-12-05)

- Anthropic: [Define tools](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools)
- OpenAI: [Function calling](https://developers.openai.com/api/docs/guides/function-calling)
- Gemini: [Function calling](https://ai.google.dev/gemini-api/docs/function-calling)

`npm test`가 이 처리기를 [데이터셋](../../data/README.md) 294문장으로 검사합니다(`tests/examples.test.ts`).
