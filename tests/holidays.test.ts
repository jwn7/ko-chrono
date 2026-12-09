import { describe, it, expect } from 'vitest';
import { parse } from '../src/index.js';
import { addBusinessDays, holidaysIn, isBusinessDay, isHoliday, nextBusinessDay } from '../src/holidays.js';

// F1 영업일·공휴일 (작업 1에서 예문을 먼저 적고 작업 2~4에서 구현)
// 공식 목록: 2025~2027은 우주항공청 월력요항·KASI 표와 대조 (.loop/research/2026-12-05-holidays.md)
const d = (y: number, m: number, day: number, h = 0, min = 0) => new Date(y, m - 1, day, h, min);
const ymd = (x: Date) =>
  `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
// 같은 날 두 공휴일(2025-05-05 어린이날·부처님 오신 날)은 목록에 둘 다 있으므로 날짜는 중복을 뺀다
const datesOf = (y: number) => [...new Set(holidaysIn(y)!.map((h) => ymd(h.date)))];

// 임시공휴일(2025-01-27, 2025-06-03 조기 대선)은 법정 목록에 없다 → extraHolidays로만
const OFFICIAL: Record<number, string[]> = {
  2025: ['2025-01-01', '2025-01-28', '2025-01-29', '2025-01-30', '2025-03-01', '2025-03-03', '2025-05-05', '2025-05-06', '2025-06-06', '2025-08-15', '2025-10-03', '2025-10-05', '2025-10-06', '2025-10-07', '2025-10-08', '2025-10-09', '2025-12-25'],
  2026: ['2026-01-01', '2026-02-16', '2026-02-17', '2026-02-18', '2026-03-01', '2026-03-02', '2026-05-01', '2026-05-05', '2026-05-24', '2026-05-25', '2026-06-03', '2026-06-06', '2026-07-17', '2026-08-15', '2026-08-17', '2026-09-24', '2026-09-25', '2026-09-26', '2026-10-03', '2026-10-05', '2026-10-09', '2026-12-25'],
  2027: ['2027-01-01', '2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09', '2027-03-01', '2027-05-01', '2027-05-03', '2027-05-05', '2027-05-13', '2027-06-06', '2027-07-17', '2027-07-19', '2027-08-15', '2027-08-16', '2027-09-14', '2027-09-15', '2027-09-16', '2027-10-03', '2027-10-04', '2027-10-09', '2027-10-11', '2027-12-25', '2027-12-27'],
};

describe('holidaysIn: 공식 목록과 대조', () => {
  it('2025년', () => expect(datesOf(2025)).toEqual(OFFICIAL[2025]));
  it('2026년 (노동절·제헌절·지방선거)', () => expect(datesOf(2026)).toEqual(OFFICIAL[2026]));
  it('2027년', () => expect(datesOf(2027)).toEqual(OFFICIAL[2027]));
  // 2028은 월력요항 발표 전(2027년 6월쯤 예정). 규칙으로 계산한 예측값이라 발표 후 대조한다
  it('2028년 예측: 추석·개천절이 겹친 10/3의 대체는 10/5 하루, 4/12 국회의원 선거', () => {
    const ds = datesOf(2028);
    expect(ds).toContain('2028-04-12');
    expect(ds).toContain('2028-10-05');
    expect(ds).not.toContain('2028-10-06');
  });
  it('음력 표에 없는 연도는 null', () => {
    expect(holidaysIn(2024)).toBeNull();
    expect(holidaysIn(2029)).toBeNull();
  });
});

describe('holidaysIn: 대체공휴일 규칙', () => {
  it('같은 날 겹친 어린이날·부처님 오신 날은 대체 하루 (2025-05-06만)', () => {
    const subs = holidaysIn(2025)!.filter((h) => h.kind === 'substitute').map((h) => ymd(h.date));
    expect(subs).toEqual(['2025-03-03', '2025-05-06', '2025-10-08']);
  });
  it('설 연휴가 토요일과만 겹치면 대체 없음, 일요일과 겹치면 대체 (2027-02-09)', () => {
    expect(datesOf(2027)).toContain('2027-02-09');
  });
  it('신정·현충일은 주말이어도 대체 없음 (2026-06-06 토)', () => {
    expect(datesOf(2026)).not.toContain('2026-06-08');
  });
  it('노동절·제헌절은 2026년부터', () => {
    expect(datesOf(2025)).not.toContain('2025-05-01');
    expect(datesOf(2026)).toContain('2026-05-01');
    expect(datesOf(2027)).toContain('2027-07-19');
  });
  it('같은 날 두 공휴일은 이름을 둘 다 남긴다', () =>
    expect(holidaysIn(2025)!.filter((h) => ymd(h.date) === '2025-05-05').map((h) => h.name)).toEqual(['어린이날', '부처님 오신 날']));
  it('대체공휴일 이름에 원래 공휴일', () => {
    const h = holidaysIn(2026)!.find((x) => ymd(x.date) === '2026-08-17')!;
    expect(h).toMatchObject({ name: '대체공휴일(광복절)', kind: 'substitute' });
  });
  it('선거일은 election', () => {
    expect(holidaysIn(2026)!.find((x) => ymd(x.date) === '2026-06-03')!.kind).toBe('election');
  });
  it('extraHolidays는 extra로 들어가고 날짜순', () => {
    const hs = holidaysIn(2025, { extraHolidays: [d(2025, 1, 27, 15)] })!;
    expect(hs[1]).toMatchObject({ date: d(2025, 1, 27), kind: 'extra' });
  });
});

describe('isHoliday · isBusinessDay', () => {
  it('광복절 대체 2026-08-17은 공휴일', () => expect(isHoliday(d(2026, 8, 17, 9))).toBe(true));
  it('토요일은 공휴일이 아니지만 영업일도 아니다', () => {
    expect(isHoliday(d(2026, 10, 31))).toBe(false);
    expect(isBusinessDay(d(2026, 10, 31))).toBe(false);
  });
  it('평일은 영업일', () => expect(isBusinessDay(d(2026, 10, 30))).toBe(true));
  it('임시공휴일은 extraHolidays로', () => {
    expect(isHoliday(d(2025, 1, 27))).toBe(false);
    expect(isHoliday(d(2025, 1, 27), { extraHolidays: [d(2025, 1, 27)] })).toBe(true);
  });
  it('모르는 연도는 null', () => expect(isHoliday(d(2030, 1, 1))).toBeNull());
});

describe('addBusinessDays · nextBusinessDay', () => {
  it('금요일 + 1 = 월요일 (오늘은 세지 않음)', () =>
    expect(addBusinessDays(d(2026, 10, 30, 14), 1)).toEqual(d(2026, 11, 2, 14)));
  it('금요일 + 3 = 수요일', () => expect(addBusinessDays(d(2026, 10, 30), 3)).toEqual(d(2026, 11, 4)));
  it('추석 연휴 건너뛰기: 2026-09-23(수) + 1 = 9/28(월)', () =>
    expect(addBusinessDays(d(2026, 9, 23), 1)).toEqual(d(2026, 9, 28)));
  it('개천절 대체 건너뛰기: 2026-10-02(금) + 1 = 10/6(화)', () =>
    expect(addBusinessDays(d(2026, 10, 2), 1)).toEqual(d(2026, 10, 6)));
  it('해를 넘김: 2026-12-31(목) + 1 = 2027-01-04(월)', () =>
    expect(addBusinessDays(d(2026, 12, 31), 1)).toEqual(d(2027, 1, 4)));
  it('음수: 2026-10-06(화) - 1 = 10/2(금)', () =>
    expect(addBusinessDays(d(2026, 10, 6), -1)).toEqual(d(2026, 10, 2)));
  it('0이면 그대로', () => expect(addBusinessDays(d(2026, 10, 31), 0)).toEqual(d(2026, 10, 31)));
  it('주말에서 시작: 토요일 + 1 = 월요일', () =>
    expect(addBusinessDays(d(2026, 10, 31), 1)).toEqual(d(2026, 11, 2)));
  it('모르는 연도로 넘어가면 null', () => expect(addBusinessDays(d(2028, 12, 29), 2)).toBeNull());
  it('extraHolidays도 건너뜀', () =>
    expect(addBusinessDays(d(2026, 10, 30), 1, { extraHolidays: [d(2026, 11, 2)] })).toEqual(d(2026, 11, 3)));
  it('nextBusinessDay: 설 연휴 전날 2026-02-13(금) → 2/19(목)', () =>
    expect(nextBusinessDay(d(2026, 2, 13))).toEqual(d(2026, 2, 19)));
});

// 작업 4: 문장 파싱. 기준 2026-10-30 (금) 14:00
const ref = d(2026, 10, 30, 14);
const p = (s: string) => parse(s, { referenceDate: ref });
describe('영업일 문장', () => {
  it('영업일 기준 3일 이내 회신', () => {
    const r = p('영업일 기준 3일 이내 회신')!;
    expect(r.date).toEqual(ref);
    expect(r.end).toEqual(d(2026, 11, 4, 23, 59));
  });
  it('영업일로 5일 뒤', () => expect(p('영업일로 5일 뒤')!.date).toEqual(d(2026, 11, 6)));
  it('주말 빼고 3일 뒤', () => expect(p('주말 빼고 3일 뒤')!.date).toEqual(d(2026, 11, 4)));
  it('공휴일 빼고 이틀 뒤', () => expect(p('공휴일 빼고 이틀 뒤')!.date).toEqual(d(2026, 11, 3)));
  it('다음 영업일에 처리', () => expect(p('다음 영업일에 처리')!.date).toEqual(d(2026, 11, 2)));
  it('3영업일 내 배송', () => expect(p('3영업일 내 배송')!.end).toEqual(d(2026, 11, 4, 23, 59)));
  // "영업일"이 없는 문장은 그대로
  it('3일 이내 회신 (그대로)', () => expect(p('3일 이내 회신')!.end).toEqual(d(2026, 11, 2, 23, 59)));
  it('영업시간 안내 (날짜 아님)', () => expect(p('영업시간 안내')).toBeNull());
});
