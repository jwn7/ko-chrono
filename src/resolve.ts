import type { Ambiguity, Components, Fragment, Grain, ParseResult, ResolveOptions, WeekStart } from './types.js';
import { toRRule } from './parsers/recurrence.js';
import { lunarHoliday, lunarToSolar } from './util/lunarHolidays.js';
import { addBusinessDays } from './holidays.js';

function startOfWeek(d: Date, weekStart: WeekStart): Date {
  const r = new Date(d);
  r.setHours(0, 0, 0, 0);
  const dow = r.getDay(); // 0=일
  const diff = weekStart === 'monday' ? (dow + 6) % 7 : dow;
  r.setDate(r.getDate() - diff);
  return r;
}

function lastDayOfMonth(y: number, m0: number): number {
  return new Date(y, m0 + 1, 0).getDate();
}

/** 그 달의 N번째 요일이 며칠인지. nth = -1이면 마지막. 없으면 null ("다섯째 주 토요일") */
function nthWeekdayOfMonth(y: number, m0: number, weekday: number, nth: number): number | null {
  const last = lastDayOfMonth(y, m0);
  let day = 1 + ((weekday - new Date(y, m0, 1).getDay() + 7) % 7);
  if (nth > 0) day += (nth - 1) * 7;
  else while (day + 7 <= last) day += 7;
  return day > last ? null : day;
}

/** 규칙 20: 오전/오후 없는 1~6시는 오후 ("3시에 보자" → 15시). 7~11시는 그대로 */
function clockHour(c: Components): number {
  const h = c.hour!;
  return !c.meridiem && h >= 1 && h <= 6 ? h + 12 : h;
}

/** 기준일의 "일"을 유지하되 그 달에 없으면 말일로 (2월 29일 + 1년 → 2월 28일) */
function sameDayIn(y: number, m0: number, day: number): Date {
  return new Date(y, m0, Math.min(day, lastDayOfMonth(y, m0)));
}

// 조각 사이에 와도 같은 표현으로 묶는 것: "내일 오후", "내일은 오후", "토요일쯤 저녁", "모레도 2시"
// "이나/아니면/랑"은 다른 선택지일 수 있어 묶지 않는다.
const JOINER = /^(?:\s|,|에|의|엔|은|는|도|쯤|경|께|부터)*$/;

/**
 * 인접한 조각(fragment)을 하나로 합친다.
 * 예: "다음주 화요일" + "오후 3시" → 하나의 결과.
 * 인접 기준: 사이에 공백/쉼표/조사(에,의,엔,은,는,도)/어림말(쯤,경,께)만 있을 때.
 */
export function groupFragments(fragments: Fragment[], text: string): Fragment[][] {
  const sorted = [...fragments].sort((a, b) => a.index - b.index);
  const groups: Fragment[][] = [];
  for (const [i, f] of sorted.entries()) {
    const g = groups[groups.length - 1];
    if (g) {
      const last = g[g.length - 1];
      const between = text.slice(last.index + last.text.length, f.index);
      const conflict = hasConflict(merge(g.map((x) => x.components)), f.components);
      if (JOINER.test(between) && !conflict && !opensNext(f, sorted[i + 1], between, text)) {
        g.push(f);
        continue;
      }
    }
    groups.push([f]);
  }
  return groups;
}

/**
 * "5월부터 2020년 10월까지"의 "2020년"은 앞의 "5월"이 아니라 뒤의 "10월"과 한 날짜다.
 * "부터" 뒤에 연도만 있고 바로 다음 조각이 월이면 새 묶음을 시작한다.
 */
function opensNext(f: Fragment, next: Fragment | undefined, between: string, text: string): boolean {
  if (!between.includes('부터') || f.components.year === undefined || f.components.month !== undefined || !next) return false;
  const gap = text.slice(f.index + f.text.length, next.index);
  return /^\s*$/.test(gap) && next.components.month !== undefined;
}

export function merge(list: Components[]): Components {
  return Object.assign({}, ...list);
}

const DATE_KEYS: (keyof Components)[] = [
  'year', 'yearOffset', 'month', 'day', 'dayOffset', 'weekOffset', 'weekday', 'monthOffset', 'monthPart',
  'lunar', 'lunarDate',
];

/** n 영업일(business) 또는 n 평일(weekday) 뒤 */
function shiftWorkingDays(d: Date, n: number, mode: 'business' | 'weekday'): Date | null {
  if (mode === 'business') return addBusinessDays(d, n);
  const out = new Date(d);
  for (let left = n; left > 0; ) {
    out.setDate(out.getDate() + 1);
    if (out.getDay() !== 0 && out.getDay() !== 6) left--;
  }
  return out;
}

/** 날짜 정보 없이 시각만 있는 조각인지 ("5시까지", "17:00") */
export function isTimeOnly(c: Components): boolean {
  return (
    c.hour !== undefined &&
    c.recur === undefined &&
    c.hourOffset === undefined &&
    c.minuteOffset === undefined &&
    !DATE_KEYS.some((k) => c[k] !== undefined)
  );
}

/** 날짜 정보가 요일뿐인 조각인지 ("금요일까지") */
export function isWeekdayOnly(c: Components): boolean {
  return c.weekday !== undefined && DATE_KEYS.every((k) => k === 'weekday' || c[k] === undefined);
}

/** 날짜 정보가 "N일"뿐인 조각인지 ("3일까지") */
export function isDayOnly(c: Components): boolean {
  return c.day !== undefined && DATE_KEYS.every((k) => k === 'day' || c[k] === undefined);
}

/** 일·초중말·N째 주·요일 없이 달까지만 있는 조각인지 ("12월", "2027년 2월") */
export function isMonthOnly(c: Components): boolean {
  return (
    c.month !== undefined &&
    c.day === undefined &&
    c.monthPart === undefined &&
    c.weekday === undefined &&
    c.nthWeek === undefined &&
    !c.sameDay
  );
}

/**
 * 표현의 단위 (F3). 작은 단위부터 본다: 시각이 있으면 time, 하루를 가리키는 말이 있으면 day,
 * 초·중순·말은 month, 주만 있으면 week, 달까지면 month, 해만이면 year
 */
export function grainOf(c: Components, hasTime: boolean): Grain {
  if (hasTime) return 'time';
  if (c.span) return c.span.unit === 'day' ? 'day' : c.span.unit;
  const day =
    c.day !== undefined || c.weekday !== undefined || c.dayOffset !== undefined || c.weekend ||
    c.lunar !== undefined || c.lunarDate !== undefined || c.recur !== undefined || c.sameDay;
  if (day) return 'day';
  if (c.monthPart !== undefined) return 'month';
  if (c.weekOffset !== undefined || c.nthWeek !== undefined) return 'week';
  if (c.month !== undefined || c.monthOffset !== undefined) return 'month';
  if (c.year !== undefined || c.yearOffset !== undefined) return 'year';
  return 'day';
}

/**
 * ranges 옵션 (F3): 주·달·해 표현의 시작과 끝(마지막 날 23:59). 하루·시각이면 undefined.
 * 초·중순·말은 1~10 / 11~20 / 21~말일 (루프 가정, .loop/research/2026-12-05-grain.md)
 */
export function periodRange(c: Components, grain: Grain, date: Date): { start: Date; end: Date } | undefined {
  const y = date.getFullYear(), m0 = date.getMonth();
  const at = (yy: number, mm: number, dd: number, h = 0, mi = 0) => new Date(yy, mm, dd, h, mi);
  if (grain === 'week') return { start: date, end: at(y, m0, date.getDate() + 6, 23, 59) };
  if (grain === 'year') return { start: at(y, 0, 1), end: at(y, 11, 31, 23, 59) };
  if (grain !== 'month') return undefined;
  // "올해 초", "연말": 해의 초·말은 그 달(1월·12월) 전체
  if (c.yearPart) return { start: at(y, m0, 1), end: monthEnd(date) };
  if (c.monthPart === 'start') return { start: at(y, m0, 1), end: at(y, m0, 10, 23, 59) };
  if (c.monthPart === 'middle') return { start: at(y, m0, 11), end: at(y, m0, 20, 23, 59) };
  if (c.monthPart === 'end') return { start: at(y, m0, 21), end: monthEnd(date) };
  return { start: at(y, m0, 1), end: monthEnd(date) };
}

/** ranges 옵션: "이번 주 초반·중반·후반" = 월~수 / 수~목 / 목~일 (루프 가정). monday는 그 주의 첫날 */
export function weekPartRange(monday: Date, part: 'start' | 'middle' | 'end'): { start: Date; end: Date } {
  const [from, to] = part === 'start' ? [0, 2] : part === 'middle' ? [2, 3] : [3, 6];
  const y = monday.getFullYear(), m0 = monday.getMonth(), d0 = monday.getDate();
  return { start: new Date(y, m0, d0 + from), end: new Date(y, m0, d0 + to, 23, 59) };
}

/**
 * "앞으로 사흘 동안" = 내일 ~ 사흘 뒤 23:59, "지난 5년 동안" = 5년 전 같은 날 ~ 어제 23:59 (오늘은 빼고 센다).
 * 달·해는 같은 날을 유지하고, 그 달에 없는 날이면 말일 (규칙 24와 같은 기준)
 */
function resolveSpan(group: Fragment[], s: NonNullable<Components['span']>, ref: Date): ParseResult {
  const y = ref.getFullYear(), m0 = ref.getMonth(), d0 = ref.getDate();
  const k = s.n * s.dir;
  const far =
    s.unit === 'day' ? new Date(y, m0, d0 + k) :
    s.unit === 'week' ? new Date(y, m0, d0 + 7 * k) :
    s.unit === 'month' ? sameDayIn(y, m0 + k, d0) : sameDayIn(y + k, m0, d0);
  const [start, end] = s.dir === 1
    ? [new Date(y, m0, d0 + 1), new Date(far.getFullYear(), far.getMonth(), far.getDate(), 23, 59)]
    : [far, new Date(y, m0, d0 - 1, 23, 59)];
  const last = group[group.length - 1];
  const result: ParseResult = { date: start, end, text: '', index: group[0].index, hasTime: false };
  (result as ParseResult & { _end: number })._end = last.index + last.text.length;
  return result;
}

/** 그 달 말일 23:59 */
export function monthEnd(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), lastDayOfMonth(d.getFullYear(), d.getMonth()), 23, 59);
}

/**
 * 시 범위의 끝을 시작에 맞춘다 (규칙 16).
 * 끝을 시작과 같은 날에 놓고, 시작보다 이르면 오전/오후를 이어받거나(+12h) 다음날로 넘긴다.
 * "오후 3~5시" → 17시, "오후 11시부터 1시까지" → 다음날 1시, "오후 3시부터 오전 1시까지" → 다음날 1시
 */
export function alignEnd(start: Date, end: Components): Date {
  const hour = end.hour!;
  const r = new Date(start);
  r.setHours(hour, end.minute ?? 0, 0, 0);
  if (r <= start) {
    if (!end.meridiem && hour < 12 && hour + 12 > start.getHours()) r.setHours(hour + 12);
    else r.setDate(r.getDate() + 1);
  }
  return r;
}

/** 같은 종류의 정보가 두 번 나오면 다른 날짜 표현으로 본다 (예: "3일 5일"). */
function hasConflict(a: Components, b: Components): boolean {
  const dayKeys: (keyof Components)[] = ['day', 'dayOffset', 'weekday', 'monthPart'];
  const timeKeys: (keyof Components)[] = ['hour'];
  const both = (keys: (keyof Components)[]) =>
    keys.some((k) => a[k] !== undefined) && keys.some((k) => b[k] !== undefined);
  // 규칙 15: "내일" + "30분 후"는 서로 다른 표현
  const dateKeys = DATE_KEYS;
  const relKeys: (keyof Components)[] = ['hourOffset', 'minuteOffset'];
  const has = (x: Components, keys: (keyof Components)[]) => keys.some((k) => x[k] !== undefined);
  const dateVsRel = (has(a, dateKeys) && has(b, relKeys)) || (has(a, relKeys) && has(b, dateKeys));
  // "11월 5일 목요일": 날짜 뒤의 요일은 덧붙이는 말이라 충돌이 아니다
  const weekdayNote = (x: Components, y: Components) =>
    x.day !== undefined && y.weekday !== undefined && !y.weekend &&
    y.weekOffset === undefined && y.day === undefined && y.dayOffset === undefined && y.monthPart === undefined;
  const dayConflict = both(dayKeys) && !weekdayNote(a, b) && !weekdayNote(b, a);
  // 규칙 34: "다음주부터 매주 월요일"의 날짜는 반복의 시작·끝이라 따로 해석한 뒤 parseAll이 묶는다
  const recurVsDate = (a.recur !== undefined && has(b, dateKeys)) || (b.recur !== undefined && has(a, dateKeys));
  // "11월부터 2월까지", "2026년 11월부터 2027년 2월까지": 월·연도를 둘 다 말했으면 서로 다른 날짜다
  const monthConflict = both(['month', 'monthOffset']) || both(['year', 'yearOffset']);
  return dayConflict || both(timeKeys) || dateVsRel || recurVsDate || monthConflict;
}

export function resolve(group: Fragment[], opts: ResolveOptions): ParseResult | null {
  const c = merge(group.map((f) => f.components));
  const ref = opts.referenceDate;
  // "내일 이 시간" → 기준 시각의 시:분. "다음 주 이 시간"은 7일 뒤 (그 주 월요일이 아니라)
  if (c.sameTime && c.hour === undefined) {
    c.hour = ref.getHours();
    c.minute = ref.getMinutes();
    c.meridiem = true;
    if (c.weekOffset !== undefined && c.weekday === undefined) c.sameDay = true;
  }
  if (c.recur) return resolveRecurrence(group, c, opts);
  if (c.span) return resolveSpan(group, c.span, ref);
  let d = new Date(ref);
  d.setSeconds(0, 0);
  let dateSet = false;
  // 연도·달·주를 말하지 않아 "가까운 쪽"으로 고른 날짜의 주기. 과거형에서 한 주기 되돌릴 때 쓴다
  let bare: 'week' | 'day' | 'year' | undefined;
  const hasTime = c.hour !== undefined || c.hourOffset !== undefined || c.minuteOffset !== undefined;

  // 0. 음력 명절·음력 날짜 (규칙 29, 32): 연도를 말했으면 그 음력 해, 아니면 (연휴까지) 지나지 않은 가장 가까운 것.
  //    음력 12월은 양력으로 다음 해 1월이라 작년 음력부터 본다. 표에 없는 날짜는 null
  const hasYear = c.year !== undefined || c.yearOffset !== undefined;
  const isLunar = c.lunar !== undefined || c.lunarDate !== undefined;
  if (isLunar) {
    const said = c.year ?? (c.yearOffset !== undefined ? ref.getFullYear() + c.yearOffset : undefined);
    const tail = (c.dayOffset ?? 0) + (c.durationDays ? c.durationDays - 1 : 0);
    const y0 = ref.getFullYear();
    // 과거형(규칙 37)이면 거꾸로: 이미 시작된 가장 가까운 것
    const years = said !== undefined ? [said] : c.past ? [y0 + 1, y0, y0 - 1, y0 - 2] : [y0 - 1, y0, y0 + 1, y0 + 2];
    const solarOf = (y: number) =>
      c.lunar ? lunarHoliday(y, c.lunar) : lunarToSolar(y, c.lunarDate!.month, c.lunarDate!.day, c.lunarDate!.leap);
    let found: Date | null = null;
    for (const y of years) {
      const s = solarOf(y);
      if (!s) continue; // 그 해에 없는 날 ("음력 2월 30일", 윤달)
      const lastMoment = new Date(s.getFullYear(), s.getMonth(), s.getDate() + tail, 23, 59);
      if (said !== undefined || (c.past ? s <= ref : lastMoment >= ref)) {
        found = s;
        break;
      }
    }
    if (!found) return null;
    d = found;
    dateSet = true;
  }

  // 1. 절대 날짜
  if (!isLunar && (hasYear || c.month !== undefined || c.day !== undefined)) {
    let y = c.year ?? ref.getFullYear() + (c.yearOffset ?? 0);
    // "작년", "내년"처럼 연도만 있으면 1월 1일. "내년 이맘때", "1년 뒤"는 오늘 날짜 유지
    let m0 = c.month !== undefined ? c.month - 1 : hasYear && !c.sameDay ? 0 : ref.getMonth();
    // "5일까지"처럼 일만 있으면: 오늘이 그날을 넘었으면 다음 달, 아니면 이번 달 (오늘 포함).
    // 그 달에 없는 날("11월에 31일")은 아래에서 null
    if (!hasYear && c.month === undefined && c.day !== undefined && c.monthOffset === undefined && c.nthWeek === undefined) {
      // 과거형(규칙 37)이면 반대로: 아직 안 온 날이면 지난달
      if (c.past ? c.day > ref.getDate() : c.day < ref.getDate()) m0 += c.past ? -1 : 1;
      y += Math.floor(m0 / 12);
      m0 = (m0 + 12) % 12;
      bare = 'day';
    }
    // 연도 미지정 + 이미 지났으면 내년으로.
    // 월일("3월 1일")은 그 날이, 월("3월", "2월 말")은 그 달이 통째로 지났을 때.
    if (!hasYear && c.month !== undefined) {
      const lastDay = c.day ?? lastDayOfMonth(y, m0);
      // 과거형(규칙 37)이면 반대로: 그 날(달)이 아직 시작되지 않았으면 작년
      if (c.past ? new Date(y, m0, c.day ?? 1) > ref : new Date(y, m0, lastDay, 23, 59) < ref) y += c.past ? -1 : 1;
      bare = 'year';
    }
    let day = c.day ?? (c.month !== undefined || (hasYear && !c.sameDay) ? 1 : ref.getDate());
    if (c.monthPart) day = partDay(y, m0, c.monthPart);
    if (c.sameDay) day = Math.min(day, lastDayOfMonth(y, m0));
    // 2월 30일, 11월 31일처럼 없는 날짜는 다음 달로 넘기지 않고 버린다
    if (day > lastDayOfMonth(y, m0)) return null;
    d = new Date(y, m0, day);
    dateSet = true;
  }

  // 2. 상대 월
  if (c.monthOffset !== undefined) {
    const y = ref.getFullYear();
    const m0 = ref.getMonth() + c.monthOffset;
    const day = c.monthPart ? partDay(y, m0, c.monthPart) : c.day ?? 1;
    if (day > lastDayOfMonth(y, m0)) return null;
    // "다음달 이맘때" → 오늘 날짜 유지
    d = c.sameDay ? sameDayIn(y, m0, ref.getDate()) : new Date(y, m0, day);
    dateSet = true;
  }

  // 3. N째 주 (규칙 22): 달은 1·2단계에서 정해진 달, 없으면 기준 달
  if (c.nthWeek !== undefined) {
    const y = dateSet ? d.getFullYear() : ref.getFullYear();
    const m0 = dateSet ? d.getMonth() : ref.getMonth();
    const target = c.weekday ?? (opts.weekStart === 'monday' ? 1 : 0);
    const day = nthWeekdayOfMonth(y, m0, target, c.nthWeek);
    // "11월 다섯째 주 토요일"처럼 없는 날짜는 null
    if (day === null) return null;
    d = new Date(y, m0, day);
    dateSet = true;
  } else if (c.weekday !== undefined && c.weekOffset === undefined && c.day !== undefined) {
    // 4. 주 + 요일. "11월 5일 목요일": 날짜가 우선. 요일이 안 맞으면 어느 쪽이 맞는지 모르므로 null
    if (d.getDay() !== c.weekday) return null;
  } else if (c.weekOffset !== undefined || c.weekday !== undefined) {
    if (c.weekOffset !== undefined && c.sameDay) {
      // "다음주 이맘때" → 7일 뒤
      d = new Date(ref);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() + c.weekOffset * 7);
    } else if (c.weekOffset !== undefined) {
      const sow = startOfWeek(ref, opts.weekStart);
      sow.setDate(sow.getDate() + c.weekOffset * 7);
      if (c.weekday !== undefined) {
        const offsetInWeek = opts.weekStart === 'monday' ? (c.weekday + 6) % 7 : c.weekday;
        sow.setDate(sow.getDate() + offsetInWeek);
      }
      d = sow;
    } else {
      // 요일 단독: 오늘 포함, 가장 가까운 미래의 그 요일
      const today = new Date(ref);
      today.setHours(0, 0, 0, 0);
      const dow = today.getDay();
      // "주말" 단독인데 오늘이 일요일이면 오늘
      let diff = c.weekend && dow === 0 ? 0 : (c.weekday! - dow + 7) % 7;
      // "다음 금요일"은 오늘 제외 미래, "지난 금요일"은 오늘 제외 과거
      if (c.weekdayDir === 'next' && diff === 0) diff = 7;
      if (c.weekdayDir === 'past') diff = diff === 0 ? -7 : diff - 7;
      // 과거형(규칙 37): 오늘 포함 가장 가까운 과거의 그 요일
      if (c.past && c.weekdayDir === undefined) {
        if (diff > 0) diff -= 7;
        bare = 'week';
      }
      today.setDate(today.getDate() + diff);
      d = today;
    }
    dateSet = true;
  }

  // 5. 일 단위 상대 이동
  if (c.dayOffset !== undefined) {
    if (!dateSet) {
      d = new Date(ref);
      d.setHours(0, 0, 0, 0);
    }
    if (c.businessDays) {
      // "영업일 기준 3일", "주말 빼고 3일": 오늘은 세지 않고 다음 영업일(평일)부터 센다. 음력 표 밖이면 null
      const moved = shiftWorkingDays(d, c.dayOffset, c.businessDays);
      if (!moved) return null;
      d = moved;
    } else d.setDate(d.getDate() + c.dayOffset);
    dateSet = true;
  }

  // 6. 시각
  if (c.hour !== undefined) {
    const hour = clockHour(c);
    if (!dateSet) {
      d = new Date(ref);
      // 시간만 있고 날짜가 없으면: 오늘, 이미 지났으면 내일
      d.setHours(hour, c.minute ?? 0, 0, 0);
      // 과거형(규칙 37)이면 반대로: 아직 안 왔으면 어제
      if (c.past) {
        if (d > ref) d.setDate(d.getDate() - 1);
      } else if (d < ref) d.setDate(d.getDate() + 1);
    } else {
      d.setHours(hour, c.minute ?? 0, 0, 0);
      // "내일 자정" = 내일이 끝나는 시점
      if (c.midnight) d.setDate(d.getDate() + 1);
      // 과거형(규칙 37): "금요일 5시에 냈어"(금요일 14시)처럼 오늘로 잡았는데 시각이 아직이면 한 주기 앞으로
      if (c.past && bare && d > ref) {
        const back = stepBack(d, bare);
        if (!back) return null;
        d = back;
      }
    }
  } else if (c.hourOffset !== undefined || c.minuteOffset !== undefined) {
    d = new Date(ref);
    d.setSeconds(0, 0);
    if (c.hourOffset) d.setHours(d.getHours() + c.hourOffset);
    if (c.minuteOffset) d.setMinutes(d.getMinutes() + c.minuteOffset);
  } else if (dateSet) {
    d.setHours(opts.defaultHour, 0, 0, 0);
  } else {
    return null;
  }

  // 안전장치: 어떤 경로로든 계산이 깨진 날짜는 내보내지 않는다
  if (Number.isNaN(d.getTime())) return null;
  const ambiguity = ambiguityOf(c, d, dateSet, opts);

  const first = group[0];
  const last = group[group.length - 1];
  // text는 parseAll()에서 원문 slice로 채운다. _end는 그때 쓰는 내부 값.
  const result: ParseResult = { date: d, text: '', index: first.index, hasTime };
  if (ambiguity) result.ambiguity = ambiguity;
  if (c.past) result.tense = 'past';
  (result as ParseResult & { _end: number })._end = last.index + last.text.length;

  // "오늘부터 3일간", "3시부터 2시간 동안": 시작일을 포함한 기간의 끝
  if (c.durationDays !== undefined || c.durationMonths !== undefined || c.durationMinutes !== undefined) {
    if (!dateSet && !hasTime) return null;
    const end = new Date(d);
    if (c.durationMinutes !== undefined) {
      end.setMinutes(end.getMinutes() + c.durationMinutes);
    } else {
      if (c.durationMonths !== undefined) end.setMonth(end.getMonth() + c.durationMonths);
      if (c.durationDays !== undefined) end.setDate(end.getDate() + c.durationDays);
      end.setDate(end.getDate() - 1);
      end.setHours(23, 59, 0, 0);
    }
    result.end = end;
    return result;
  }

  if (c.isEnd || c.whole) {
    // "~까지", "~이내": 시작은 기준 시각, 끝은 해당 시점(시간 없으면 그날 23:59)
    // "~내내": 시작은 그 기간의 시작, 끝은 기간의 끝
    result.end = hasTime ? new Date(d) : periodEnd(d, c);
    // "이번 주말 내내" → 토요일부터 일요일까지
    if (c.whole && c.weekend && !hasTime && result.end.getDay() === 6) result.end.setDate(result.end.getDate() + 1);
    // 규칙 30: "어제까지"처럼 이미 지난 마감은 구간이 아니라 그 시점 (date = end)
    if (c.isEnd) result.date = result.end < ref ? new Date(result.end) : new Date(ref);
  }
  return result;
}

/** 날짜 표현이 가리키는 기간의 마지막 시각. "이번 주" → 일요일, "이번달"·"12월" → 말일, "올해" → 12/31, 그 외는 그날 23:59 */
function periodEnd(d: Date, c: Components): Date {
  let end = new Date(d);
  if (c.weekOffset !== undefined && c.weekday === undefined) end.setDate(end.getDate() + 6);
  else if (c.monthOffset !== undefined && c.monthPart === undefined && c.day === undefined && !c.sameDay)
    end = new Date(end.getFullYear(), end.getMonth(), lastDayOfMonth(end.getFullYear(), end.getMonth()));
  // "12월까지", "11월 안에", "11월부터 2월까지"의 끝 = 그 달 말일 (규칙 38). 일·초중말·N째 주·요일이 붙으면 그날
  else if (isMonthOnly(c))
    end = new Date(end.getFullYear(), end.getMonth(), lastDayOfMonth(end.getFullYear(), end.getMonth()));
  else if ((c.year !== undefined || c.yearOffset !== undefined) && c.month === undefined && !c.sameDay)
    end = new Date(end.getFullYear(), 11, 31);
  end.setHours(23, 59, 0, 0);
  return end;
}

/**
 * 반복 일정 (규칙 27): date = 기준 시각 이후 첫 발생.
 * 시각이 있으면 지난 시각은 건너뛰고, 날짜만 있으면 오늘도 포함한다.
 * "매달 31일"은 31일이 없는 달을 건너뛴다 (RRULE과 같은 동작).
 * 주기 말만 있으면("매주", "2개월마다") 오늘부터. 요일·날짜는 RRULE에 넣지 않고 첫 발생일(DTSTART)을 따른다.
 */
function resolveRecurrence(group: Fragment[], c: Components, opts: ResolveOptions): ParseResult | null {
  const r = c.recur!;
  // "매주 14일": 매주와 며칠은 같이 올 수 없다. 추측하지 않는다
  if (r.freq === 'WEEKLY' && c.day !== undefined) return null;
  const ref = opts.referenceDate;
  const hasTime = c.hour !== undefined;
  const today = new Date(ref);
  today.setHours(0, 0, 0, 0);
  const at = (day: Date) => {
    const x = new Date(day);
    x.setHours(hasTime ? clockHour(c) : opts.defaultHour, hasTime ? c.minute ?? 0 : 0, 0, 0);
    return x;
  };
  const ok = (x: Date) => (hasTime ? x >= ref : x >= today);

  let d: Date | null = null;
  if (r.freq === 'MINUTELY' || r.freq === 'HOURLY') {
    d = new Date(ref);
    d.setSeconds(0, 0);
    d.setMinutes(d.getMinutes() + r.interval * (r.freq === 'HOURLY' ? 60 : 1));
  } else if (r.freq === 'DAILY' || (!r.byWeekday?.length && r.byMonthDay === undefined && r.byMonth === undefined)) {
    d = at(today);
    if (!ok(d)) d.setDate(d.getDate() + 1);
  } else if (r.freq === 'WEEKLY') {
    for (let i = 0; i < 14 && !d; i++) {
      const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
      if (r.byWeekday?.includes(day.getDay()) && ok(at(day))) d = at(day);
    }
  } else if (r.freq === 'MONTHLY') {
    for (let k = 0; k < 24 && !d; k++) {
      const y = today.getFullYear(), m0 = today.getMonth() + k;
      const dom = r.byWeekdayNth !== undefined
        ? nthWeekdayOfMonth(y, m0, r.byWeekday![0], r.byWeekdayNth)
        : r.byMonthDay === -1 ? lastDayOfMonth(y, m0) : r.byMonthDay!;
      if (dom === null || dom > lastDayOfMonth(y, m0)) continue;
      const x = at(new Date(y, m0, dom));
      if (ok(x)) d = x;
    }
  } else {
    // YEARLY: 2월 29일은 다음 윤년까지
    for (let k = 0; k < 9 && !d; k++) {
      const y = today.getFullYear() + k, m0 = r.byMonth! - 1;
      if (r.byMonthDay! > lastDayOfMonth(y, m0)) continue;
      const x = at(new Date(y, m0, r.byMonthDay!));
      if (ok(x)) d = x;
    }
  }
  if (!d) return null;

  // 규칙 34: "10주 동안 매주 월요일" → 오늘(또는 "A부터"의 A)부터 그 기간의 마지막 날 23:59까지
  const rule = { ...r };
  if (c.durationDays !== undefined || c.durationMonths !== undefined) {
    // N달 뒤 같은 날의 전날까지. 그 달에 없는 날이면 말일로 맞춘다 (11/30 + 3달 → 2/28의 전날)
    const until = sameDayIn(today.getFullYear(), today.getMonth() + (c.durationMonths ?? 0), today.getDate());
    until.setDate(until.getDate() + (c.durationDays ?? 0) - 1);
    until.setHours(23, 59, 0, 0);
    if (until < d) return null;
    rule.until = until;
  }

  const last = group[group.length - 1];
  const timed = hasTime || r.freq === 'HOURLY' || r.freq === 'MINUTELY';
  const result: ParseResult = {
    date: d,
    text: '',
    index: group[0].index,
    hasTime: timed,
    recurrence: { ...rule, rrule: toRRule(rule, !timed) },
  };
  (result as ParseResult & { _end: number })._end = last.index + last.text.length;
  return result;
}

/** 규칙 31: 해석이 갈릴 수 있는 지점과 다른 후보 */
function ambiguityOf(c: Components, d: Date, dateSet: boolean, opts: ResolveOptions): Ambiguity | undefined {
  const ref = opts.referenceDate;
  // 오전/오후 없는 1~12시: 반대쪽 12시간이 후보 (날짜가 없으면 규칙 4대로 다음 발생)
  if (c.hour !== undefined && !c.meridiem && !c.midnight && c.hour >= 1 && c.hour <= 12) {
    const used = clockHour(c);
    const altHour = used === 12 ? 0 : used < 12 ? used + 12 : used - 12;
    const alt = new Date(dateSet ? d : ref);
    alt.setHours(altHour, c.minute ?? 0, 0, 0);
    if (!dateSet && c.past) {
      if (alt > ref) alt.setDate(alt.getDate() - 1);
    } else if (!dateSet && alt < ref) alt.setDate(alt.getDate() + 1);
    return { reason: 'meridiem', alternatives: [alt] };
  }
  // "다음 토요일": 규칙 23(오늘 제외 가장 가까운)과 "다음 주 토요일"이 다르면 후보로
  if (c.weekdayDir === 'next' && c.weekday !== undefined) {
    const alt = startOfWeek(ref, opts.weekStart);
    alt.setDate(alt.getDate() + 7 + (opts.weekStart === 'monday' ? (c.weekday + 6) % 7 : c.weekday));
    alt.setHours(d.getHours(), d.getMinutes(), 0, 0);
    if (alt.getTime() !== d.getTime()) return { reason: 'next-weekday', alternatives: [alt] };
  }
  if (c.approximateDay) return { reason: 'approximate-day', alternatives: [] };
  if (c.approximate) return { reason: 'approximate-time', alternatives: [] };
  return undefined;
}

/** 과거형(규칙 37): 같은 요일·일·월일의 바로 앞 것. 그 달·해에 없는 날이면 null */
function stepBack(d: Date, unit: 'week' | 'day' | 'year'): Date | null {
  const r = new Date(d);
  if (unit === 'week') {
    r.setDate(r.getDate() - 7);
    return r;
  }
  if (unit === 'day') r.setMonth(r.getMonth() - 1);
  else r.setFullYear(r.getFullYear() - 1);
  // 없는 날짜는 JS가 다음 달로 넘긴다 (3/31 - 1달 → 3/3). 추측하지 않는다
  return r.getDate() === d.getDate() ? r : null;
}

function partDay(y: number, m0: number, part: NonNullable<Components['monthPart']>): number {
  if (part === 'start') return 1;
  if (part === 'middle') return 15;
  return lastDayOfMonth(y, m0);
}
