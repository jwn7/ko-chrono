import type { Ambiguity, ParseResult, Recurrence } from './types.js';

/** parseEvent()의 결과: 할 일·일정 한 줄을 제목과 시점으로 나눈 것 */
export interface ParsedEvent {
  /** 날짜 부분을 뺀 나머지 ("내일 3시 치과" → "치과"). 없으면 '' */
  title: string;
  /** 첫 번째 날짜 표현의 date. 날짜가 없으면 null */
  date: Date | null;
  /** 구간의 끝이나 마감 */
  end?: Date;
  /** end가 있을 때 ISO 8601 기간 문자열 ('2026-10-30T14:00+09:00/2026-11-06T23:59+09:00') */
  interval?: string;
  hasTime: boolean;
  /** 반복 일정이면 그 규칙 */
  recurrence?: Recurrence;
  /** 해석이 갈릴 수 있으면 그 이유와 다른 후보 ("3시" → 15시, 후보 3시) */
  ambiguity?: Ambiguity;
  /** 과거형 문장이면 'past' ("어제 3시에 만났어") */
  tense?: 'past';
}

// 날짜 바로 뒤에 붙은 조사: "3시에", "모레까지는", "주말엔", "내일로", "금요일으로", "내일이", "내일만", "월요일이나 화요일", "3시랑 5시"
// 뒤에 공백·구두점·끝이 와야 조사다 ("내일이사", "3시가량"은 그대로). 긴 것을 앞에 (까지만 > 까지, 이나 > 이)
const TRAILING_PARTICLE =
  /^(?:에는|에도|에|엔|까지는|까지만|까지|부터는|부터|으로는|으로|로는|로|이나|나|이랑|랑|하고|과|와|마다|만|은|는|이|가|도|쯤|께|경)(?=[\s,.!?]|$)/;

// 두 날짜 사이에만 있는 연결어: "월요일 또는 화요일", "3시 혹은 4시", "월요일 아니면 화요일"
const BETWEEN_DATES = /^\s+(?:또는|혹은|아니면|내지)\s+$/;

/**
 * 문장에서 날짜로 인식된 부분과 거기 붙은 조사를 빼서 제목을 만든다 (규칙 28).
 * 장소("강남역에서")나 동사("만나기")는 그대로 남긴다.
 */
export function toEvent(text: string, results: ParseResult[]): ParsedEvent {
  // 지울 구간: 날짜 + 바로 뒤 조사, 그리고 두 날짜 사이의 "또는"·"혹은"·"아니면"
  const spans = [...results]
    .sort((a, b) => a.index - b.index)
    .map((r) => {
      const end = r.index + r.text.length;
      return [r.index, end + (TRAILING_PARTICLE.exec(text.slice(end))?.[0].length ?? 0)];
    });
  for (let i = spans.length - 1; i > 0; i--) {
    if (BETWEEN_DATES.test(text.slice(spans[i - 1][1], spans[i][0]))) spans[i - 1][1] = spans[i][0];
  }
  let rest = text;
  // 뒤에서부터 지워야 앞쪽 index가 어긋나지 않는다
  for (const [start, end] of spans.reverse()) rest = rest.slice(0, start) + ' ' + rest.slice(end);
  const title = rest
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.!?])/g, '$1')
    .replace(/^[\s,]+|[\s,]+$/g, '');

  const first = results[0];
  if (!first) return { title, date: null, hasTime: false };
  const event: ParsedEvent = { title, date: first.date, hasTime: first.hasTime };
  if (first.end) event.end = first.end;
  if (first.interval) event.interval = first.interval;
  if (first.recurrence) event.recurrence = first.recurrence;
  if (first.ambiguity) event.ambiguity = first.ambiguity;
  if (first.tense) event.tense = first.tense;
  return event;
}
