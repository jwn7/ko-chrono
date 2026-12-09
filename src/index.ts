import type { Components, Fragment, ParseOptions, ParseResult, ResolveOptions } from './types.js';
import { relativeDay } from './parsers/relativeDay.js';
import { offset } from './parsers/offset.js';
import { weekday } from './parsers/weekday.js';
import { absoluteDate } from './parsers/absoluteDate.js';
import { relativeMonth } from './parsers/relativeMonth.js';
import { relativeYear } from './parsers/relativeYear.js';
import { time } from './parsers/time.js';
import { duration } from './parsers/duration.js';
import { recurrence, toRRule } from './parsers/recurrence.js';
import { holiday } from './parsers/holiday.js';
import { businessDay } from './parsers/businessDay.js';
import { span } from './parsers/span.js';
import { alignEnd, grainOf, groupFragments, periodRange, weekPartRange, isDayOnly, isMonthOnly, isTimeOnly, isWeekdayOnly, merge, monthEnd, resolve } from './resolve.js';
import { fromWallClock, toISOWithOffset, toWallClock } from './util/timezone.js';
import { parseKoreanNumber } from './util/number.js';
import { toEvent, type ParsedEvent } from './event.js';
import { toChange, type ParsedChange } from './change.js';
import { isPastClause } from './tense.js';

export type { Ambiguity, Frequency, Grain, ParseOptions, ParseResult, Recurrence, WeekStart } from './types.js';
export type { ParsedEvent } from './event.js';
export type { ChangeAction, ParsedChange } from './change.js';
export { toICS, type ICSOptions } from './ics.js';
export { format, type FormatOptions } from './format.js';
export {
  addBusinessDays,
  holidaysIn,
  isBusinessDay,
  isHoliday,
  nextBusinessDay,
  type Holiday,
  type HolidayKind,
  type HolidayOptions,
} from './holidays.js';

const PARSERS = [relativeDay, offset, weekday, absoluteDate, relativeMonth, relativeYear, time, duration, recurrence, holiday, businessDay];

// "~까지" / "~부터" 접미 감지. "3시~5시"의 "~"도 시작 표시로 본다. "다음주 중", "오늘 중에"도 마감
const UNTIL = /^\s*(전까지|까지|이내|안에|안으로|내로|중으로|중에(?![가-힣])|중(?![가-힣]))/;
const FROM = /^\s*(부터|~)\s*/;
// "이번 주 내내" → 그 기간 전체
const WHOLE = /^\s*내내/;
// 반복 일정과 그 앞뒤 날짜 사이 (규칙 34): "다음달까지 매주 월요일", "매주 월요일, 12월 20일까지"
const GAP = /^[\s,]*$/;
// "다음주부터 매주 월요일"
const FROM_GAP = /^\s*부터[\s,]*$/;
// 두 날짜 표현이 한 절에 있다고 보는 사이 글자: "1시에 점심 먹었어"의 "에 "
const SAME_CLAUSE = /^(?:\s|에|엔|은|는|도|쯤)*$/;
// "총 8회", "10번 반복", "총 열 번". "매일 3번"은 하루 횟수일 수 있어 "총"이나 "반복"이 있을 때만
const COUNT = /^[\s,]*(?:총\s*(\d{1,3}|[한두세네다섯여섯일곱여덟아홉열스무]+)\s*(?:번|회)(?:\s*반복)?|(\d{1,3}|[한두세네다섯여섯일곱여덟아홉열스무]+)\s*(?:번|회)\s*반복)/;

// 주 표현 바로 뒤의 " 초", " 초반", " 중반", " 후반" ("이번 주 후반에"). "초밥"처럼 뒤에 다른 글자가 붙으면 아니다
const WEEK_PART = /^\s*(초반|초|중반|후반)(?=[에쯤까부은는도엔]|[^가-힣]|$)/;

function withDefaults(opts?: ParseOptions): ResolveOptions {
  return {
    referenceDate: opts?.referenceDate ?? new Date(),
    weekStart: opts?.weekStart ?? 'monday',
    defaultHour: opts?.defaultHour ?? 0,
    ranges: opts?.ranges ?? false,
  };
}

/** 겹치는 조각 제거: 더 긴 것 우선 */
function dedupe(frags: Fragment[]): Fragment[] {
  const sorted = [...frags].sort((a, b) => b.text.length - a.text.length);
  const kept: Fragment[] = [];
  for (const f of sorted) {
    const s = f.index, e = f.index + f.text.length;
    if (kept.some((k) => s < k.index + k.text.length && e > k.index)) continue;
    kept.push(f);
  }
  return kept;
}

/**
 * 문장에서 모든 날짜/시간 표현을 찾는다. 등장 순서대로 반환하며, 없으면 빈 배열.
 *
 * @example
 * parseAll('내일 10시 아니면 모레 2시');
 * // → [{ date: 내일 10:00, text: '내일 10시', ... }, { date: 모레 14:00, text: '모레 2시', ... }]
 *
 * @example
 * parseAll('11월 1일부터 11월 3일까지');
 * // → [{ date: 11-01 00:00, end: 11-03 00:00, ... }]  "A부터 B까지"는 하나의 구간으로 합쳐진다
 */
export function parseAll(text: string, options?: ParseOptions): ParseResult[] {
  const opts = withDefaults(options);
  const timezone = options?.timezone;
  if (timezone === undefined) return parseLocal(text, opts).map((r) => withInterval(r));
  // 그 시간대의 벽시계로 계산하고, 결과를 실제 시점으로 되돌린다 (util/timezone.ts)
  const local = parseLocal(text, { ...opts, referenceDate: toWallClock(opts.referenceDate, timezone) });
  return local.map((r) => {
    const out: ParseResult = { ...r, date: fromWallClock(r.date, timezone) };
    if (r.end) out.end = fromWallClock(r.end, timezone);
    // rrule의 UNTIL은 벽시계 그대로 두고, Date 값만 실제 시점으로
    if (r.recurrence?.until) out.recurrence = { ...r.recurrence, until: fromWallClock(r.recurrence.until, timezone) };
    if (r.ambiguity) {
      out.ambiguity = { ...r.ambiguity, alternatives: r.ambiguity.alternatives.map((a) => fromWallClock(a, timezone)) };
    }
    return withInterval(out, timezone);
  });
}

/** end가 있으면 ISO 8601 기간 문자열을 붙인다. 시간대 변환이 끝난 실제 시점으로 만든다 */
function withInterval(r: ParseResult, timezone?: string): ParseResult {
  if (!r.end) return r;
  return { ...r, interval: `${toISOWithOffset(r.date, timezone)}/${toISOWithOffset(r.end, timezone)}` };
}

/** 실행 환경의 로컬 시간대로 계산 */
function parseLocal(text: string, opts: ResolveOptions): ParseResult[] {
  // ranges 옵션에서만 읽는 기간 표현 ("앞으로 사흘 동안"). 기본값에서는 지금 결과 그대로
  const frags = dedupe((opts.ranges ? [...PARSERS, span] : PARSERS).flatMap((p) => p(text)));
  const groups = groupFragments(frags, text);
  const results: ParseResult[] = [];
  const comps: Components[] = [];
  const resultGroups: Fragment[][] = [];

  // 규칙 37: 표현 뒤의 말이 과거형인지. 뒤에서부터 본다. "1시에 점심 먹었어"처럼 다음 표현이
  // 조사만 사이에 두고 이어지면 같은 절이라 그쪽 시제를 따른다
  const pastOf: boolean[] = [];
  for (let gi = groups.length - 1; gi >= 0; gi--) {
    const last = groups[gi][groups[gi].length - 1];
    const next = groups[gi + 1];
    const tail = text.slice(last.index + last.text.length, next?.[0].index ?? text.length);
    pastOf[gi] = next !== undefined && SAME_CLAUSE.test(tail) ? pastOf[gi + 1] : isPastClause(tail);
  }

  for (let gi = 0; gi < groups.length; gi++) {
    const g = groups[gi];
    const last = g[g.length - 1];
    const tail = text.slice(last.index + last.text.length);
    const until = UNTIL.exec(tail) ?? WHOLE.exec(tail);
    if (until && until[0].includes('내내')) last.components.whole = true;
    else if (until) last.components.isEnd = true;
    if (FROM.test(tail)) last.components.isStart = true;
    // 규칙 37: 마감·구간이 아닌 표현 뒤의 말이 과거형이면 가까운 과거로 해석한다
    if (!until && !last.components.isStart && pastOf[gi]) last.components.past = true;

    const r = resolve(g, opts);
    if (!r) continue;
    let end = (r as ParseResult & { _end: number })._end;
    if (until) end += until[0].length;
    delete (r as Partial<ParseResult & { _end: number }>)._end;
    // 조각이 공백으로 시작할 수 있다 ("오후 3시" 앞의 공백). index는 첫 글자를 가리키게
    const raw = text.slice(g[0].index, end);
    r.index = g[0].index + (raw.length - raw.trimStart().length);
    r.text = raw.trim();
    const c = merge(g.map((f) => f.components));
    r.grain = grainOf(c, r.hasTime);
    // ranges 옵션: 기간의 시작·끝을 붙여 두고, 구간 합치기·반복 묶기가 끝난 뒤 end가 없을 때만 쓴다
    let range = opts.ranges ? periodRange(c, r.grain, r.date) : undefined;
    // "이번 주 후반": 주 뒤의 초반·중반·후반은 ranges에서만 읽는다
    const part = range && r.grain === 'week' ? WEEK_PART.exec(text.slice(end)) : null;
    if (range && part) {
      range = weekPartRange(range.start, part[1].startsWith('초') ? 'start' : part[1] === '중반' ? 'middle' : 'end');
      end += part[0].length;
      r.text = text.slice(r.index, end).trim();
    }
    if (range) (r as ParseResult & { _range?: typeof range })._range = range;
    results.push(r);
    comps.push(c);
    resultGroups.push(g);
  }

  // "A부터 B까지", "A~B" → 하나의 구간으로 합침
  const merged: ParseResult[] = [];
  const mergedGroups: Fragment[][] = [];
  const mergedComps: Components[] = [];
  for (let i = 0; i < results.length; i++) {
    mergedGroups.push(resultGroups[i]);
    mergedComps.push(comps[i]);
    const a = results[i], b = results[i + 1];
    const from = FROM.exec(text.slice(a.index + a.text.length));
    // "~"는 바로 뒤에 B가 붙어 있을 때만. "부터"는 B가 "까지"로 끝나거나,
    // 바로 뒤에 붙은 B가 시각·일뿐일 때 ("2시부터 4시", "1일부터 3일")
    const adjacent = b !== undefined && from !== null && b.index === a.index + a.text.length + from[0].length;
    const tilde = from?.[1] === '~' && adjacent;
    const bareFrom = from?.[1] === '부터' && adjacent && (isTimeOnly(comps[i + 1]) || isDayOnly(comps[i + 1]));
    if (b && from && (b.end || tilde || bareFrom)) {
      const bc = comps[i + 1];
      let end = b.end ?? b.date;
      if (isTimeOnly(bc)) {
        end = alignEnd(a.date, bc);
      } else {
        // "11월 1일부터 3일까지": 끝에 일만 있으면 시작의 연월을 이어받는다
        // ("11월 28일부터 2일까지"처럼 시작보다 이르면 다음 달)
        if (isDayOnly(bc)) {
          const y = a.date.getFullYear(), m0 = a.date.getMonth();
          end = new Date(y, m0, bc.day!, end.getHours(), end.getMinutes());
          if (end < a.date) end = new Date(y, m0 + 1, bc.day!, end.getHours(), end.getMinutes());
        }
        // "월요일부터 금요일까지": 끝 요일이 시작보다 앞이면 다음 주
        if (isWeekdayOnly(bc) && end < a.date) end.setDate(end.getDate() + 7);
        // "11월~12월": 끝이 달뿐이면 "M월까지"처럼 그 달 말일 (규칙 38)
        if (!b.end && isMonthOnly(bc)) end = monthEnd(end);
        else if (!b.end && !b.hasTime) end = new Date(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59);
      }
      // "추석 ~ 11월"처럼 끝이 시작보다 앞이면 구간이 아니라 별개 표현
      if (end < a.date) {
        merged.push(a);
        continue;
      }
      merged.push({ ...a, end, text: text.slice(a.index, b.index + b.text.length).trim() });
      i++;
    } else {
      merged.push(a);
    }
  }
  return bindRecurrence(text, merged, mergedGroups, mergedComps, opts).map(withRange);
}

/** ranges 옵션: 마감·구간·반복이 아닌 기간 표현에만 시작·끝을 채운다 */
function withRange(r: ParseResult): ParseResult {
  const { _range: range, ...rest } = r as ParseResult & { _range?: { start: Date; end: Date } };
  if (!range || rest.end || rest.recurrence) return rest;
  return { ...rest, date: range.start, end: range.end };
}

/**
 * 반복 일정 앞뒤의 날짜를 시작·끝으로 묶는다 (규칙 34).
 * - 앞이나 뒤의 마감·구간 ("다음달까지", "11월 1일부터 12월 31일까지") → 그 시작 이후 첫 발생, 끝은 UNTIL
 * - 앞의 "A부터" → A 이후 첫 발생
 * - 뒤의 "총 N회", "N번 반복" → COUNT
 * 끝이 첫 발생보다 앞이면 묶지 않는다 ("어제까지 매주 월요일").
 */
function bindRecurrence(
  text: string,
  results: ParseResult[],
  groups: Fragment[][],
  comps: Components[],
  opts: ResolveOptions,
): ParseResult[] {
  const out: ParseResult[] = [];
  for (let i = 0; i < results.length; i++) {
    let r = results[i];
    if (!r.recurrence) {
      out.push(r);
      continue;
    }
    let from = r.index;
    let to = r.index + r.text.length;
    let bound = false;

    // 시작·끝이 되는 날짜를 적용해 첫 발생을 다시 계산한다
    // 시각만 있는 마감("5시까지 매일")은 그날 하루의 끝이지 반복의 끝이 아니다
    const bindTo = (other: ParseResult, j: number): boolean => {
      if (isTimeOnly(comps[j])) return false;
      // 마감("다음달까지")의 date는 기준 시각이라 그대로, 지난 시작("지난주부터")은 기준 시각부터
      const begin = other.date > opts.referenceDate ? other.date : opts.referenceDate;
      const again = resolve(groups[i], { ...opts, referenceDate: begin });
      if (!again?.recurrence) return false;
      // "N주 동안"은 새 시작부터 다시 센 값(again)을 쓴다
      const until = again.recurrence.until ?? other.end;
      if (until && until < again.date) return false;
      const shift = again.date.getTime() - r.date.getTime();
      r = { ...r, date: again.date, recurrence: { ...again.recurrence, until } };
      if (r.end) r.end = new Date(r.end.getTime() + shift);
      return true;
    };

    const prev = out[out.length - 1];
    const prevIndex = results.indexOf(prev);
    if (prev && !prev.recurrence) {
      const gap = text.slice(prev.index + prev.text.length, r.index);
      if ((prev.end ? GAP : FROM_GAP).test(gap) && bindTo(prev, prevIndex)) {
        from = prev.index;
        out.pop();
        bound = true;
      }
    }
    const next = results[i + 1];
    if (!r.recurrence!.until && next?.end && !next.recurrence && GAP.test(text.slice(to, next.index)) && bindTo(next, i + 1)) {
      to = next.index + next.text.length;
      bound = true;
      i++;
    }
    const count = COUNT.exec(text.slice(to));
    const n = count ? parseKoreanNumber(count[1] ?? count[2]) : null;
    if (n && !r.recurrence!.until) {
      r = { ...r, recurrence: { ...r.recurrence!, count: n } };
      to += count![0].length;
      bound = true;
    }

    if (bound) {
      const rule = r.recurrence!;
      if (rule.until === undefined) delete rule.until;
      r = { ...r, index: from, text: text.slice(from, to).trim(), recurrence: { ...rule, rrule: toRRule(rule, !r.hasTime) } };
    }
    out.push(r);
  }
  return out;
}

/**
 * 문장에서 첫 번째 날짜/시간 표현을 찾는다. 없으면 null.
 *
 * @example
 * parse('그럼 다음주 수요일 저녁 7시에 강남에서 볼까?');
 * // → { date: 다음주 수요일 19:00, text: '다음주 수요일 저녁 7시', index: 3, hasTime: true }
 *
 * @example
 * parse('이번달 말까지 보내주세요');
 * // → { date: 기준 시각, end: 이번달 마지막날 23:59, text: '이번달 말까지', hasTime: false, ... }
 *
 * @example
 * parse('오후 3시', { referenceDate: new Date(2026, 9, 30, 14) });
 * // → 2026-10-30 15:00 (시간만 있으면 오늘, 이미 지났으면 내일)
 */
export function parse(text: string, options?: ParseOptions): ParseResult | null {
  return parseAll(text, options)[0] ?? null;
}

/**
 * parse()의 date만 돌려주는 단축형. 구간이면 시작 시각.
 *
 * @example
 * parseDate('다음주 화요일 오후 3시'); // → Date
 * parseDate('아무 날짜도 없음');       // → null
 */
export function parseDate(text: string, options?: ParseOptions): Date | null {
  return parse(text, options)?.date ?? null;
}

/**
 * 할 일·일정 한 줄을 제목과 시점으로 나눈다. 날짜로 인식된 부분과 거기 붙은 조사를 뺀 나머지가 제목.
 *
 * @example
 * parseEvent('다음주 금요일까지 보고서 제출');
 * // → { title: '보고서 제출', date: 기준 시각, end: 금요일 23:59, hasTime: false }
 *
 * @example
 * parseEvent('매주 월요일 오전 9시 팀 회의');
 * // → { title: '팀 회의', date: 다음 월요일 09:00, hasTime: true, recurrence: { rrule: 'FREQ=WEEKLY;BYDAY=MO', ... } }
 *
 * @example
 * parseEvent('우유 사기');  // → { title: '우유 사기', date: null, hasTime: false }
 */
export function parseEvent(text: string, options?: ParseOptions): ParsedEvent {
  return toEvent(text, parseAll(text, options));
}

/**
 * 일정 변경 문장을 읽는다: 옮기기(reschedule)·밀고 당기기(shift)·취소(cancel). 변경이 아니면 null.
 *
 * @example
 * parseChange('3시에서 4시로 미루자');
 * // → { action: 'reschedule', from: { date: 오늘 15:00, ... }, to: { date: 오늘 16:00, ... } }
 *
 * @example
 * parseChange('하루 당기자'); // → { action: 'shift', delta: { days: -1 } }
 * parseChange('회의 취소');   // → { action: 'cancel' }
 */
export function parseChange(text: string, options?: ParseOptions): ParsedChange | null {
  // 새 일정이 시각뿐인지("5시")는 파서 조각으로 본다. 결과의 날짜만으로는 "오늘 5시"와 구별이 안 된다
  const timeOnly = (r: ParseResult) => isTimeOnly(merge(dedupe(PARSERS.flatMap((p) => p(r.text))).map((f) => f.components)));
  const timezone = options?.timezone;
  if (timezone === undefined) return toChange(text, parseAll(text, options), timeOnly);
  // "내일 8시에서 9시로", "하루 미뤄"의 날짜 계산은 그 시간대의 벽시계로 하고 결과를 실제 시점으로 되돌린다
  const wall = parseAll(text, options).map((r) => ({ ...r, date: toWallClock(r.date, timezone) }));
  const c = toChange(text, wall, timeOnly);
  if (!c) return null;
  const back = (r: ParseResult | undefined) => r && { ...r, date: fromWallClock(r.date, timezone) };
  const out: ParsedChange = { action: c.action };
  if (c.from) out.from = back(c.from);
  if (c.to) out.to = back(c.to);
  if (c.delta) out.delta = c.delta;
  return out;
}
