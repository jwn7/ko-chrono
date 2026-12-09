import type { ParseResult } from './types.js';
import { parseKoreanNumber } from './util/number.js';
import { isPastClause } from './tense.js';

/**
 * 일정 변경의 종류.
 * - reschedule: 다른 때로 옮김 ("3시에서 4시로 미루자", "금요일 말고 목요일에", "내일로 미뤄줘")
 * - shift: 얼마만큼 밀거나 당김 ("하루 당기자", "30분 늦게 시작")
 * - cancel: 없앰 ("회의 취소", "오늘 약속 캔슬")
 */
export type ChangeAction = 'reschedule' | 'shift' | 'cancel';

/** parseChange()의 결과 */
export interface ParsedChange {
  action: ChangeAction;
  /** 원래 일정. 문장에 없으면 없음 ("내일로 미뤄줘") */
  from?: ParseResult;
  /** 새 일정. reschedule이면 늘 있고, shift는 from이 있을 때 from + delta */
  to?: ParseResult;
  /** shift의 이동량. 미루기·늦추기는 +, 당기기·일찍은 − ("하루 당기자" → { days: -1 }) */
  delta?: { days?: number; minutes?: number };
}

// "회의 취소", "취소할게요", "약속 캔슬", "없던 걸로 하자", "없던 일로".
// "취소선", "취소된 회의"(꾸밈말), "취소 수수료"(명사)는 아니다
const CANCEL = /(취소|캔슬|없던\s*(?:걸로|것으로|일로))(?!선|된\s|\s*수수료)/;
// 바로 뒤의 부정: "취소하지 마", "취소하면 안 돼", "캔슬 안 해"
const NEGATED = /^\s*(?:를|은|는)?\s*(?:하지\s*(?:마|말|않)|시키지\s*(?:마|말)|하면\s*안|안\s*(?:해|할|하))/;

// 옮기는 말: "미루자", "미뤄줘", "연기", "옮겨줘", "바꿔도", "변경", "당겨", "앞당기자", "땡겨"
const MOVE = /(미루|미뤄|미룰|미룹|연기|옮기|옮겨|옮길|옮깁|바꾸|바꿔|바꿀|바꿉|변경|조정|당기|당겨|당길|앞당|땡기|땡겨)/;
// 옮기는 말 바로 뒤의 부정: "미루지 마", "옮기지 말자", "바꾸면 안 돼"
const MOVE_NEGATED = /^[가-힣]?\s*(?:지\s*(?:마|말|않)|면\s*안)/;
// 새 일정 바로 뒤의 "로"/"으로": "모레로 옮겨줘", "4시로", "다음 주로"
const TO = /^\s*(?:으)?로(?![가-힣])/;
// 두 날짜 사이의 "말고"·"대신": "금요일 말고 목요일에", "3시 말고 4시", "3시 대신 4시"
const INSTEAD = /^\s*(?:은|는)?\s*(?:말고|대신(?:에)?)\s*$/;

// 이동량 + (뒤로·앞으로) + 미루는 말: "한 시간 뒤로 미루자", "하루 당기자", "이틀 미루자", "30분 늦게", "한 시간 앞당기자", "일주일 연기", "10분 일찍", "1시간 정도 미뤄"
const DELTA =
  /(?<![가-힣\d])(?:(\d+|[한두세네다섯여섯일곱여덟아홉열]+)\s*(시간|분|일|주일|주)|(하루|이틀|사흘|나흘|닷새|일주일))\s*(?:(?:정도|쯤|만)\s*)?(?:(?:더|좀)\s*)?(?:(?:뒤|앞)\s*(?:으)?로\s*)?(미루|미뤄|미룰|늦추|늦춰|늦게|연기|당기|당겨|당길|앞당|땡기|땡겨|일찍)/;

/** 시각만 있는 결과("5시")인지. index.ts가 파서 조각으로 판단해 넘긴다 */
export type TimeOnly = (r: ParseResult) => boolean;

/**
 * parseAll 결과와 문장으로 변경 의도를 읽는다. 변경이 아니면 null (규칙 10: 오탐보다 미탐).
 * 순서: 취소 → 밀기·당기기(이동량이 있으면) → 옮기기. 한 문장에 변경이 여럿이면 이 순서로 하나만 낸다
 */
export function toChange(text: string, results: ParseResult[], timeOnly: TimeOnly = () => false): ParsedChange | null {
  const cancel = CANCEL.exec(text);
  if (cancel && !NEGATED.test(text.slice(cancel.index + cancel[0].length))) {
    // 원래 일정은 취소 낱말에 가장 가까운 앞 날짜 ("월요일 아침 회의 취소", "내일 회의 모레로 미루고 월요일 회의는 취소")
    const from = results.filter((r) => r.index < cancel.index).at(-1);
    return from ? { action: 'cancel', from } : { action: 'cancel' };
  }
  return shift(text, results) ?? reschedule(text, results, timeOnly);
}

// 하루 단위 낱말
const DAY_WORDS: Record<string, number> = { 하루: 1, 이틀: 2, 사흘: 3, 나흘: 4, 닷새: 5, 일주일: 7 };

/**
 * 밀기·당기기: 이동량 + 미루는 말 ("하루 당기자", "30분 늦게", "1시간 미루자", "일주일 연기").
 * "일찍·늦게"는 이동량이 붙을 때만 ("아침 일찍 출발"은 아니다). 앞에 원래 일정이 있으면 to = from + delta
 */
function shift(text: string, results: ParseResult[]): ParsedChange | null {
  const m = DELTA.exec(text);
  if (!m || MOVE_NEGATED.test(text.slice(m.index + m[0].length))) return null;
  // "5분 일찍 도착했어", "10분 늦게 왔어"는 지난 일을 말한 것이지 일정을 옮기는 말이 아니다
  if (/일찍|늦게/.test(m[4]) && isPastClause(text.slice(m.index + m[0].length))) return null;
  const n = m[1] ? parseKoreanNumber(m[1]) : DAY_WORDS[m[3]];
  if (n == null || n < 1) return null;
  const sign = /당|땡|일찍/.test(m[4]) ? -1 : 1;
  const unit = m[2] ?? '일';
  const delta = unit === '분' ? { minutes: sign * n } : unit === '시간' ? { minutes: sign * n * 60 }
    : { days: sign * n * (unit.startsWith('주') ? 7 : 1) };
  // 원래 일정: 이동량 앞에 있고 이동량과 겹치지 않는 날짜 ("내일 3시 회의 1시간 미루자")
  const from = results.filter((r) => r.index + r.text.length <= m.index).at(-1);
  if (!from) return { action: 'shift', delta };
  const d = new Date(from.date);
  if (delta.minutes !== undefined) d.setMinutes(d.getMinutes() + delta.minutes);
  else d.setDate(d.getDate() + delta.days);
  return { action: 'shift', from, to: { ...from, date: d }, delta };
}

/**
 * 옮기기: "A 말고 B"는 동사 없이도, "(A …) B로 + 옮기는 말"은 동사가 있을 때만.
 * 새 일정이 시각뿐이면 원래 일정의 날짜를 이어받는다 ("내일 3시에서 5시로" → 내일 17시)
 */
function reschedule(text: string, results: ParseResult[], timeOnly: TimeOnly): ParsedChange | null {
  const after = (r: ParseResult) => text.slice(r.index + r.text.length);
  for (let i = 0; i < results.length; i++) {
    const b = results[i];
    const a = results[i - 1] as ParseResult | undefined;
    const instead = a !== undefined && INSTEAD.test(text.slice(a.index + a.text.length, b.index));
    let moved = false;
    const to = TO.exec(after(b));
    if (to) {
      const rest = after(b).slice(to[0].length);
      const verb = MOVE.exec(rest);
      moved = verb !== null && !MOVE_NEGATED.test(rest.slice(verb.index + verb[0].length));
    }
    if (!instead && !moved) continue;
    if (!a) return { action: 'reschedule', to: b };
    return { action: 'reschedule', from: a, to: timeOnly(b) ? onDayOf(a, b) : b };
  }
  return null;
}

/** b의 시각을 a의 날짜에 놓는다 */
function onDayOf(a: ParseResult, b: ParseResult): ParseResult {
  const d = a.date, t = b.date;
  return { ...b, date: new Date(d.getFullYear(), d.getMonth(), d.getDate(), t.getHours(), t.getMinutes()) };
}
