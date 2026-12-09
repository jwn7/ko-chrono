/**
 * 한국 관공서 공휴일과 영업일 계산.
 *
 * 근거: 「관공서의 공휴일에 관한 규정」(2026 개정으로 노동절·제헌절 추가), 대체공휴일은 같은 규정 제3조.
 * 음력 명절은 util/lunarHolidays.ts 표(KASI 2025~2028)에서 찾는다. 표에 없는 연도는 공휴일을 다 알 수 없어서
 * 추측하지 않고 null을 낸다 (규칙 29와 같은 기준).
 * 임시공휴일은 미리 알 수 없으므로 `extraHolidays` 옵션으로만 받는다.
 * 리서치: .loop/research/2026-12-05-holidays.md
 */
import { LUNAR_YEARS, lunarHoliday } from './util/lunarHolidays.js';

/** 공휴일의 종류 */
export type HolidayKind =
  /** 법정 공휴일 (신정, 설·추석 연휴, 국경일, 노동절, 어린이날, 부처님 오신 날, 현충일, 성탄절) */
  | 'public'
  /** 대체공휴일 */
  | 'substitute'
  /** 임기만료에 의한 선거의 선거일 */
  | 'election'
  /** 사용자가 `extraHolidays`로 넣은 날 (임시공휴일, 회사 휴무일 등) */
  | 'extra';

export interface Holiday {
  /** 그 날 00:00 (현지 시각) */
  date: Date;
  /** "설날", "대체공휴일(광복절)", "제22대 국회의원 선거" */
  name: string;
  kind: HolidayKind;
}

export interface HolidayOptions {
  /** 임시공휴일·회사 휴무일처럼 더 쉬는 날. 시각은 무시하고 날짜만 본다 */
  extraHolidays?: Date[];
}

/**
 * 그 해의 공휴일 목록 (날짜순). 음력 표에 없는 연도면 null.
 * @example holidaysIn(2026) // [{ date: 2026-01-01, name: '신정', kind: 'public' }, ...]
 */
export function holidaysIn(year: number, options: HolidayOptions = {}): Holiday[] | null {
  if (!LUNAR_YEARS.includes(year)) return null;
  const seol = lunarHoliday(year, 'seollal'), chuseok = lunarHoliday(year, 'chuseok'), buddha = lunarHoliday(year, 'buddha');
  if (!seol || !chuseok || !buddha) return null;

  const days: Day[] = [];
  const fixed = (m: number, d: number, name: string, rule: SubstituteRule) => days.push({ date: new Date(year, m - 1, d), name, rule });
  const around = (center: Date, name: string) => {
    for (const [offset, label] of [[-1, `${name} 전날`], [0, name], [1, `${name} 다음날`]] as const)
      days.push({ date: addDays(center, offset), name: label, rule: 'sunday', group: name });
  };
  fixed(1, 1, '신정', 'none');
  around(seol, '설날');
  fixed(3, 1, '삼일절', 'weekend');
  // 노동절·제헌절은 2026 개정으로 공휴일이 됐다
  if (year >= 2026) fixed(5, 1, '노동절', 'weekend');
  fixed(5, 5, '어린이날', 'weekend');
  days.push({ date: buddha, name: '부처님 오신 날', rule: 'weekend' });
  fixed(6, 6, '현충일', 'none');
  if (year >= 2026) fixed(7, 17, '제헌절', 'weekend');
  fixed(8, 15, '광복절', 'weekend');
  around(chuseok, '추석');
  fixed(10, 3, '개천절', 'weekend');
  fixed(10, 9, '한글날', 'weekend');
  fixed(12, 25, '성탄절', 'weekend');

  const out: Holiday[] = days.map((x) => ({ date: x.date, name: x.name, kind: 'public' }));
  for (const [key, name] of Object.entries(ELECTIONS)) {
    const [y, m, d] = key.split('-').map(Number);
    if (y === year) out.push({ date: new Date(y, m - 1, d), name, kind: 'election' });
  }
  out.push(...substitutes(days, out));
  for (const e of options.extraHolidays ?? []) {
    if (e.getFullYear() === year) out.push({ date: startOfDay(e), name: '휴일', kind: 'extra' });
  }
  return out.sort((a, b) => a.date.getTime() - b.date.getTime());
}

/** 대체공휴일 규칙: weekend = 토·일과 겹치면, sunday = 일요일과 겹치면 (설·추석 연휴), none = 대체 없음 (신정·현충일) */
type SubstituteRule = 'weekend' | 'sunday' | 'none';
interface Day {
  date: Date;
  name: string;
  rule: SubstituteRule;
  /** 설·추석처럼 사흘을 한 묶음으로 보는 연휴 이름 */
  group?: string;
}

// 임기만료에 의한 선거의 선거일 (공직선거법 제34조, 관공서의 공휴일에 관한 규정 제2조). 임시공휴일인 보궐·조기 선거는 넣지 않는다
const ELECTIONS: Record<string, string> = {
  '2026-06-03': '제9회 전국동시지방선거',
  '2028-04-12': '제23대 국회의원 선거',
};

/**
 * 「관공서의 공휴일에 관한 규정」 제3조. 공휴일이 토·일(설·추석 연휴는 일요일)과 겹치거나 다른 공휴일과 겹치면
 * 그 뒤 첫 비공휴일(토·일·공휴일·대체공휴일 아닌 날)이 대체공휴일. 같은 날 겹친 공휴일들은 대체를 하루만 준다
 * (2025-05-05 어린이날·부처님 오신 날 → 5/6 하루).
 */
function substitutes(days: Day[], taken: Holiday[]): Holiday[] {
  const key = (d: Date) => d.toDateString();
  const count = new Map<string, number>();
  for (const x of days) count.set(key(x.date), (count.get(key(x.date)) ?? 0) + 1);
  const busy = new Set(taken.map((h) => key(h.date)));
  const groups = new Map<string, Day[]>();
  for (const x of days) {
    const g = x.group ?? `${key(x.date)} ${x.name}`;
    groups.set(g, [...(groups.get(g) ?? []), x]);
  }
  const out: Holiday[] = [];
  const overlapDone = new Set<string>();
  for (const group of [...groups.values()].sort((a, b) => a[0].date.getTime() - b[0].date.getTime())) {
    const rule = group[0].rule;
    if (rule === 'none') continue;
    const weekend = group.some((x) => (rule === 'sunday' ? x.date.getDay() === 0 : isWeekend(x.date)));
    const overlap = group.find((x) => count.get(key(x.date))! > 1);
    if (!weekend && !overlap) continue;
    if (!weekend && overlap) {
      if (overlapDone.has(key(overlap.date))) continue;
      overlapDone.add(key(overlap.date));
    }
    let d = addDays(group[group.length - 1].date, 1);
    while (isWeekend(d) || busy.has(key(d))) d = addDays(d, 1);
    busy.add(key(d));
    out.push({ date: d, name: `대체공휴일(${group[0].group ?? group[0].name})`, kind: 'substitute' });
  }
  return out;
}

const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

// 연도별 법정 목록 캐시 (extraHolidays 없이). 영업일 계산이 하루씩 걸으며 여러 번 묻는다
const yearCache = new Map<number, Set<string> | null>();
function publicDays(year: number): Set<string> | null {
  if (!yearCache.has(year)) {
    const list = holidaysIn(year);
    yearCache.set(year, list && new Set(list.map((h) => h.date.toDateString())));
  }
  return yearCache.get(year)!;
}

/** 공휴일인지. 토·일은 공휴일이 아니다(영업일 여부는 isBusinessDay). 모르는 연도면 null */
export function isHoliday(date: Date, options: HolidayOptions = {}): boolean | null {
  const days = publicDays(date.getFullYear());
  if (!days) return null;
  const key = date.toDateString();
  return days.has(key) || (options.extraHolidays ?? []).some((e) => e.toDateString() === key);
}

/** 토·일·공휴일이 아닌 날인지. 모르는 연도면 null */
export function isBusinessDay(date: Date, options: HolidayOptions = {}): boolean | null {
  const holiday = isHoliday(date, options);
  if (holiday === null) return null;
  return !holiday && !isWeekend(date);
}

/**
 * n 영업일 뒤 (음수면 앞). 오늘은 세지 않는다: 금요일 + 1 = 다음 월요일 (루프 가정, INBOX).
 * 시각은 그대로 둔다. 지나가는 연도 중 모르는 해가 있으면 null.
 */
export function addBusinessDays(date: Date, n: number, options: HolidayOptions = {}): Date | null {
  const step = Math.sign(n);
  let left = Math.abs(Math.trunc(n));
  const d = new Date(date);
  while (left > 0) {
    d.setDate(d.getDate() + step);
    const open = isBusinessDay(d, options);
    if (open === null) return null;
    if (open) left--;
  }
  return d;
}

/** 오늘을 빼고 가장 가까운 다음 영업일 = addBusinessDays(date, 1) */
export function nextBusinessDay(date: Date, options: HolidayOptions = {}): Date | null {
  return addBusinessDays(date, 1, options);
}
