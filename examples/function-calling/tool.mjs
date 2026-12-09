// LLM 도구 호출(function calling)에 ko-chrono를 붙이는 처리기.
// 모델은 사용자 문장에서 날짜 부분을 그대로 넘기고, 계산은 이 함수가 한다.
//
//   npm run build
//   node examples/function-calling/tool.mjs "내일 오후 3시에 보자"
//
// API 키도 네트워크 호출도 없다. 각 SDK에 넘기는 모양은 README.md 참고.

import { pathToFileURL } from 'node:url';
import { parse } from 'ko-chrono';

/** 도구 정의. 제공사마다 감싸는 모양만 다르고 JSON Schema는 같다 (README.md) */
export const dateTool = {
  name: 'resolve_korean_date',
  description:
    '한국어 문장 속 날짜·시간 표현("다음주 화요일 오후 3시", "금요일까지")을 실제 시각으로 바꾼다. ' +
    '날짜를 직접 계산하지 말고 사용자가 쓴 말을 그대로 text에 넣어 호출할 것. ' +
    '결과의 needsLLM이 true면 사용자에게 다시 묻거나 문맥으로 판단할 것.',
  parameters: {
    type: 'object',
    properties: {
      text: { type: 'string', description: '날짜·시간이 들어 있는 사용자 문장 원문' },
      timezone: { type: 'string', description: "IANA 시간대. 예: 'Asia/Seoul'. 없으면 서버 시간대" },
    },
    required: ['text'],
    additionalProperties: false,
  },
};

/**
 * 도구 처리기. 기준 시각(now)은 모델에게 받지 않는다: 모델이 지어낸 "오늘"이 끼어들지 않게.
 * 시각은 Date를 그대로 내면 JSON에서 UTC(...Z)가 되어 모델이 잘못 읽기 쉽다.
 * 그래서 interval과 같은 '2026-10-31T15:00+09:00' 형식 문자열로 낸다.
 * @param {{ text: string, timezone?: string }} input 모델이 보낸 도구 입력
 * @param {Date} [now] 기준 시각 (서버 시각)
 */
export function resolveKoreanDate({ text, timezone }, now = new Date()) {
  const r = parse(text, { referenceDate: now, ...(timezone && { timezone }) });
  if (!r) return { found: false, needsLLM: true };
  const at = (d) => wallClock(d, timezone);
  return {
    found: true,
    text: r.text,
    date: at(r.date),
    end: r.end ? at(r.end) : null,
    hasTime: r.hasTime,
    recurrence: r.recurrence?.rrule ?? null,
    needsLLM: Boolean(r.ambiguity),
    ...(r.ambiguity && { ambiguity: r.ambiguity.reason, alternatives: r.ambiguity.alternatives.map(at) }),
  };
}

/** Date → 'YYYY-MM-DDTHH:mm±HH:MM' (그 시간대의 벽시계 + 오프셋) */
function wallClock(date, timeZone) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'longOffset',
    }).formatToParts(date).map((x) => [x.type, x.value]),
  );
  const offset = p.timeZoneName === 'GMT' ? '+00:00' : p.timeZoneName.slice(3); // 'GMT+09:00' → '+09:00'
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}${offset}`;
}

// 직접 실행했을 때만: 모델이 보낸 tool 호출 입력이라고 보고 결과 JSON을 찍는다
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const text = process.argv.slice(2).join(' ') || '다음주 수요일 저녁 7시에 강남에서 볼까?';
  console.log(JSON.stringify(resolveKoreanDate({ text, timezone: 'Asia/Seoul' }), null, 2));
}
