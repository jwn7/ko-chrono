import { describe, it, expect } from 'vitest';
import { format } from '../src/format.js';
import { parse } from '../src/index.js';

// F2 날짜 → 한국어 (작업 1에서 예문을 먼저 적고 작업 2~4에서 구현)
// 기준: 2026-10-30 (금) 14:00
const ref = new Date(2026, 9, 30, 14, 0);
const d = (y: number, m: number, day: number, h = 0, min = 0) => new Date(y, m - 1, day, h, min);
const f = (x: Date, time?: boolean) => format(x, { referenceDate: ref, time });
const rel = (x: Date) => format(x, { referenceDate: ref, style: 'relative' });

describe('날짜 말', () => {
  it('오늘', () => expect(f(d(2026, 10, 30))).toBe('오늘'));
  it('내일', () => expect(f(d(2026, 10, 31))).toBe('내일'));
  it('모레 (다음 주 일요일이 아니라)', () => expect(f(d(2026, 11, 1))).toBe('모레'));
  it('어제', () => expect(f(d(2026, 10, 29))).toBe('어제'));
  it('그저께', () => expect(f(d(2026, 10, 28))).toBe('그저께'));
  it('이번 주 월요일 (지난 날도 같은 주면)', () => expect(f(d(2026, 10, 26))).toBe('이번 주 월요일'));
  it('다음 주 월요일 (글피가 아니라)', () => expect(f(d(2026, 11, 2))).toBe('다음 주 월요일'));
  it('다음 주 화요일', () => expect(f(d(2026, 11, 3))).toBe('다음 주 화요일'));
  it('다음 주 일요일', () => expect(f(d(2026, 11, 8))).toBe('다음 주 일요일'));
  it('지난주 금요일', () => expect(f(d(2026, 10, 23))).toBe('지난주 금요일'));
  it('11월 9일 (다다음 주는 날짜로)', () => expect(f(d(2026, 11, 9))).toBe('11월 9일'));
  it('12월 25일', () => expect(f(d(2026, 12, 25))).toBe('12월 25일'));
  it('2026년 10월 1일 (지난 날짜는 연도를 붙임)', () => expect(f(d(2026, 10, 1))).toBe('2026년 10월 1일'));
  it('2027년 3월 1일', () => expect(f(d(2027, 3, 1))).toBe('2027년 3월 1일'));
  it('2025년 12월 31일', () => expect(f(d(2025, 12, 31))).toBe('2025년 12월 31일'));
});

describe('시각 말', () => {
  it('내일 오후 3시', () => expect(f(d(2026, 10, 31, 15))).toBe('내일 오후 3시'));
  it('내일 오후 3시 30분', () => expect(f(d(2026, 10, 31, 15, 30))).toBe('내일 오후 3시 30분'));
  it('오늘 오전 9시', () => expect(f(d(2026, 10, 30, 9))).toBe('오늘 오전 9시'));
  it('내일 오전 1시 (1시만 쓰면 오후로 읽힌다)', () => expect(f(d(2026, 10, 31, 1))).toBe('내일 오전 1시'));
  it('내일 낮 12시', () => expect(f(d(2026, 10, 31, 12))).toBe('내일 낮 12시'));
  it('내일 0시 (time: true)', () => expect(f(d(2026, 10, 31), true)).toBe('내일 0시'));
  it('어제 오후 11시 5분', () => expect(f(d(2026, 10, 29, 23, 5))).toBe('어제 오후 11시 5분'));
  it('다음 주 목요일 오후 3시 30분', () => expect(f(d(2026, 11, 5, 15, 30))).toBe('다음 주 목요일 오후 3시 30분'));
  it('12월 25일 오후 6시', () => expect(f(d(2026, 12, 25, 18))).toBe('12월 25일 오후 6시'));
  it('오후 3시 시각 없이 (time: false)', () => expect(f(d(2026, 10, 31, 15), false)).toBe('내일'));
});

describe('상대 말 (style: relative)', () => {
  it('3일 뒤', () => expect(rel(d(2026, 11, 2, 14))).toBe('3일 뒤'));
  it('3일 전', () => expect(rel(d(2026, 10, 27, 14))).toBe('3일 전'));
  it('2시간 뒤', () => expect(rel(d(2026, 10, 30, 16))).toBe('2시간 뒤'));
  it('30분 전', () => expect(rel(d(2026, 10, 30, 13, 30))).toBe('30분 전'));
  it('1시간 30분 뒤', () => expect(rel(d(2026, 10, 30, 15, 30))).toBe('1시간 30분 뒤'));
  it('지금', () => expect(rel(ref)).toBe('지금'));
});

// 서머타임이 끝나는 날(미국은 11월 첫 일요일) 새벽 1시대는 두 번 온다. 같은 벽시계 시각을 다시 만들면
// 앞의 것이 나오므로, 그와 다르면 뒤의 1시대다. 말("오전 1시")로는 둘을 구별할 수 없어 parse는 앞의 것을 낸다
const repeated = (x: Date) =>
  new Date(x.getFullYear(), x.getMonth(), x.getDate(), x.getHours(), x.getMinutes()).getTime() !== x.getTime();

// 왕복: format한 말을 다시 parse하면 원래 시각. 실패하면 문장과 함께 목록으로 보여 준다.
// 반복되는 1시간은 벽시계 시각이 같으면 맞은 것으로 본다
function roundTrip(dates: Date[], time?: boolean): string[] {
  const bad: string[] = [];
  for (const x of dates) {
    const s = format(x, { referenceDate: ref, time });
    const r = parse(s, { referenceDate: ref });
    const same = r && (r.date.getTime() === x.getTime() || (repeated(x) && r.date.toLocaleString('sv') === x.toLocaleString('sv')));
    if (!same) bad.push(`${x.toLocaleString('sv')} → "${s}" → ${r ? r.date.toLocaleString('sv') : 'null'}`);
  }
  return bad;
}

// 반복 시간 처리가 실제로 일하는지: LA에서는 위 범위(-30~+30일)에 반복되는 1시간(15분 간격 4개)이 들어 있다
it('반복되는 1시간을 알아본다 (LA에서만 4개, 서울·UTC는 0개)', () => {
  const all = days(-30, 30).flatMap((x) => Array.from({ length: 96 }, (_, k) => new Date(x.getTime() + k * 15 * 60_000)));
  const n = all.filter(repeated).length;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const want: Record<string, number> = { 'America/Los_Angeles': 4, 'Asia/Seoul': 0, UTC: 0 };
  if (zone in want) expect(n).toBe(want[zone]);
});
const days = (from: number, to: number, h = 0, min = 0) =>
  Array.from({ length: to - from + 1 }, (_, i) => d(2026, 10, 30 + from + i, h, min));

describe('왕복 parse(format(d)) === d', () => {
  // "이번 주"·"다음 주"는 기준일의 요일에 따라 달라진다. 기준일을 월~일로 바꿔 가며 본다
  it('날짜만: 기준일이 월~일일 때 각각 -60일 ~ +60일', () => {
    const bad: string[] = [];
    for (let w = 0; w < 7; w++) {
      const base = d(2026, 10, 26 + w, 14);
      for (let k = -60; k <= 60; k++) {
        const x = d(2026, 10, 26 + w + k);
        const s = format(x, { referenceDate: base });
        const r = parse(s, { referenceDate: base });
        if (!r || r.date.getTime() !== x.getTime()) bad.push(`기준 ${base.toDateString()}: ${x.toDateString()} → "${s}" → ${r?.date.toDateString()}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it('날짜만: 기준일 -400일 ~ +400일', () => expect(roundTrip(days(-400, 400))).toEqual([]));
  it('시각: -30일 ~ +30일 × 15분 간격 하루 96개', () => {
    const all = days(-30, 30).flatMap((x) => Array.from({ length: 96 }, (_, k) => new Date(x.getTime() + k * 15 * 60_000)));
    expect(roundTrip(all, true)).toEqual([]);
  });
  // 하루 미만은 시각까지, 하루 이상("3일 뒤")은 parse가 그날 0시를 내므로 날짜만 비교한다
  it('상대 말: -48시간 ~ +48시간 × 30분 간격 (지금 제외)', () => {
    const bad: string[] = [];
    for (let k = -96; k <= 96; k++) {
      if (k === 0) continue;
      const x = new Date(ref.getTime() + k * 30 * 60_000);
      const s = rel(x);
      const r = parse(s, { referenceDate: ref });
      const same = r && (Math.abs(k) < 48 ? r.date.getTime() === x.getTime() : r.date.toDateString() === x.toDateString());
      if (!same) bad.push(`${x.toLocaleString('sv')} → "${s}" → ${r ? r.date.toLocaleString('sv') : 'null'}`);
    }
    expect(bad).toEqual([]);
  });
});
