import { describe, it, expect } from 'vitest';
import { parse, type ParseOptions } from '../src/index.js';

// F3 grain·ranges (작업 1에서 예문을 먼저 적고, 작업 2·3에서 구현하며 skip을 푼다)
// 기준: 2026-10-30 (금) 14:00
const ref = new Date(2026, 9, 30, 14, 0);
const d = (y: number, m: number, day: number, h = 0, min = 0) => new Date(y, m - 1, day, h, min);
const p = (s: string, o: ParseOptions = {}) => parse(s, { referenceDate: ref, ...o });
const r = (s: string) => p(s, { ranges: true });
const grain = (s: string) => p(s)?.grain;

describe('grain: 표현의 단위 (작업 2)', () => {
  it('내일 3시', () => expect(grain('내일 3시')).toBe('time'));
  it('3시', () => expect(grain('3시')).toBe('time'));
  it('30분 뒤', () => expect(grain('30분 뒤')).toBe('time'));
  it('다음 주 3시 (주 + 시각은 시각)', () => expect(grain('다음 주 3시')).toBe('time'));
  it('내일', () => expect(grain('내일')).toBe('day'));
  it('금요일', () => expect(grain('금요일')).toBe('day'));
  it('다음 주 월요일', () => expect(grain('다음 주 월요일')).toBe('day'));
  it('11월 5일', () => expect(grain('11월 5일')).toBe('day'));
  it('3일 뒤', () => expect(grain('3일 뒤')).toBe('day'));
  it('다음 주', () => expect(grain('다음 주')).toBe('week'));
  it('이번 주', () => expect(grain('이번 주')).toBe('week'));
  it('지난주', () => expect(grain('지난주')).toBe('week'));
  it('11월', () => expect(grain('11월')).toBe('month'));
  it('다음 달', () => expect(grain('다음 달')).toBe('month'));
  it('11월 초', () => expect(grain('11월 초')).toBe('month'));
  it('2027년 3월', () => expect(grain('2027년 3월')).toBe('month'));
  it('2027년', () => expect(grain('2027년')).toBe('year'));
  it('올해', () => expect(grain('올해')).toBe('year'));
  it('내년', () => expect(grain('내년')).toBe('year'));
  it('매주 월요일 (반복도 값이 있다)', () => expect(grain('매주 월요일')).toBe('day'));
  it('매주 월요일 3시', () => expect(grain('매주 월요일 3시')).toBe('time'));
  it('11월 1일부터 3일까지 (구간)', () => expect(grain('11월 1일부터 3일까지')).toBe('day'));
  it('11월까지 (마감은 마감 말의 단위)', () => expect(grain('11월까지')).toBe('month'));
});

describe('ranges: true면 기간의 끝을 채운다 (작업 3)', () => {
  it('11월', () => expect([r('11월')?.date, r('11월')?.end]).toEqual([d(2026, 11, 1), d(2026, 11, 30, 23, 59)]));
  it('다음 달', () => expect(r('다음 달')?.end).toEqual(d(2026, 11, 30, 23, 59)));
  it('2027년 2월 (말일 28일)', () => expect(r('2027년 2월')?.end).toEqual(d(2027, 2, 28, 23, 59)));
  it('다음 주 (월~일)', () => expect([r('다음 주')?.date, r('다음 주')?.end]).toEqual([d(2026, 11, 2), d(2026, 11, 8, 23, 59)]));
  it('이번 주', () => expect([r('이번 주')?.date, r('이번 주')?.end]).toEqual([d(2026, 10, 26), d(2026, 11, 1, 23, 59)]));
  it('올해', () => expect([r('올해')?.date, r('올해')?.end]).toEqual([d(2026, 1, 1), d(2026, 12, 31, 23, 59)]));
  it('2027년', () => expect(r('2027년')?.end).toEqual(d(2027, 12, 31, 23, 59)));
  // 초순·중순·하순 = 1~10 / 11~20 / 21~말일 (루프 가정, INBOX)
  it('11월 초', () => expect([r('11월 초')?.date, r('11월 초')?.end]).toEqual([d(2026, 11, 1), d(2026, 11, 10, 23, 59)]));
  it('11월 중순', () => expect([r('11월 중순')?.date, r('11월 중순')?.end]).toEqual([d(2026, 11, 11), d(2026, 11, 20, 23, 59)]));
  it('11월 말', () => expect([r('11월 말')?.date, r('11월 말')?.end]).toEqual([d(2026, 11, 21), d(2026, 11, 30, 23, 59)]));
  it('interval도 붙는다', () => expect(r('11월')?.interval).toMatch(/^2026-11-01T00:00.*\/2026-11-30T23:59/));
  it('내일 (하루는 end 없음)', () => expect(r('내일')?.end).toBeUndefined());
  it('다음 주 3시 (시각이 있으면 end 없음)', () => expect(r('다음 주 3시')?.end).toBeUndefined());
  it('매주 월요일 (반복은 그대로)', () => expect(r('매주 월요일')?.end).toBeUndefined());
  it('11월까지 (마감은 그대로)', () => expect([r('11월까지')?.date, r('11월까지')?.end]).toEqual([ref, d(2026, 11, 30, 23, 59)]));
  it('11월 1일부터 12월 31일까지 (구간은 그대로)', () =>
    expect([r('11월 1일부터 12월 31일까지')?.date, r('11월 1일부터 12월 31일까지')?.end]).toEqual([d(2026, 11, 1), d(2026, 12, 31, 23, 59)]));
});

// 지금도 통과해야 하는 것: 옵션이 없으면 결과가 그대로
describe('기본값에서는 end가 없다 (규칙 불변)', () => {
  for (const s of ['11월', '다음 주', '이번 주', '올해', '2027년', '11월 초', '다음 달']) {
    it(s, () => expect(p(s)?.end).toBeUndefined());
  }
  it('11월 중순은 15일 하루', () => expect(p('11월 중순')?.date).toEqual(d(2026, 11, 15)));
  it('11월 말은 말일 하루', () => expect(p('11월 말')?.date).toEqual(d(2026, 11, 30)));
  it('ranges: false는 옵션 없음과 같다', () => expect(p('11월', { ranges: false })).toEqual(p('11월')));
});

// 작업 4: ranges일 때만 읽는 기간 표현. 주 초·중반·후반 = 월~수 / 수~목 / 목~일, 해 초·말 = 1월 / 12월,
// "앞으로 N일" = 내일 ~ N일 뒤, "지난 N일 동안" = N일 전 ~ 어제 (루프 가정, DECISIONS)
const span = (s: string) => {
  const x = r(s);
  return x && [x.text, x.date, x.end];
};
describe('ranges: 기간 표현 (작업 4)', () => {
  it('이번 주 초', () => expect(span('이번 주 초')).toEqual(['이번 주 초', d(2026, 10, 26), d(2026, 10, 28, 23, 59)]));
  it('이번 주 후반', () => expect(span('이번 주 후반')).toEqual(['이번 주 후반', d(2026, 10, 29), d(2026, 11, 1, 23, 59)]));
  it('다음 주 초반', () => expect(span('다음 주 초반')).toEqual(['다음 주 초반', d(2026, 11, 2), d(2026, 11, 4, 23, 59)]));
  it('다음 주 중반', () => expect(span('다음 주 중반')).toEqual(['다음 주 중반', d(2026, 11, 4), d(2026, 11, 5, 23, 59)]));
  it('다음 주 후반에 보자', () => expect(span('다음 주 후반에 보자')).toEqual(['다음 주 후반', d(2026, 11, 5), d(2026, 11, 8, 23, 59)]));
  it('올해 초 (1월)', () => expect(span('올해 초')).toEqual(['올해 초', d(2026, 1, 1), d(2026, 1, 31, 23, 59)]));
  it('내년 말 (12월)', () => expect(span('내년 말')).toEqual(['내년 말', d(2027, 12, 1), d(2027, 12, 31, 23, 59)]));
  it('연말', () => expect(span('연말')).toEqual(['연말', d(2026, 12, 1), d(2026, 12, 31, 23, 59)]));
  it('앞으로 사흘 동안', () => expect(span('앞으로 사흘 동안')).toEqual(['앞으로 사흘 동안', d(2026, 10, 31), d(2026, 11, 2, 23, 59)]));
  it('앞으로 3일', () => expect(span('앞으로 3일')).toEqual(['앞으로 3일', d(2026, 10, 31), d(2026, 11, 2, 23, 59)]));
  it('향후 일주일', () => expect(span('향후 일주일')).toEqual(['향후 일주일', d(2026, 10, 31), d(2026, 11, 6, 23, 59)]));
  it('앞으로 2주 동안', () => expect(span('앞으로 2주 동안')).toEqual(['앞으로 2주 동안', d(2026, 10, 31), d(2026, 11, 13, 23, 59)]));
  it('앞으로 한 달', () => expect(span('앞으로 한 달')).toEqual(['앞으로 한 달', d(2026, 10, 31), d(2026, 11, 30, 23, 59)]));
  it('지난 3일 동안', () => expect(span('지난 3일 동안')).toEqual(['지난 3일 동안', d(2026, 10, 27), d(2026, 10, 29, 23, 59)]));
  it('최근 일주일', () => expect(span('최근 일주일')).toEqual(['최근 일주일', d(2026, 10, 23), d(2026, 10, 29, 23, 59)]));
  it('지난 2주간', () => expect(span('지난 2주간')).toEqual(['지난 2주간', d(2026, 10, 16), d(2026, 10, 29, 23, 59)]));
  it('지난 5년 동안', () => expect(span('지난 5년 동안')).toEqual(['지난 5년 동안', d(2021, 10, 30), d(2026, 10, 29, 23, 59)]));
  it('지난 5년 동안 grain은 year', () => expect(r('지난 5년 동안')?.grain).toBe('year'));
  it('지난 3일에 (동안 없는 지난 N일은 기간으로 안 읽음)', () => expect(r('지난 3일에')?.text).not.toBe('지난 3일'));
});

describe('기간 표현: 기본값은 지금 그대로', () => {
  it('이번 주 후반 → 이번 주 월요일, end 없음', () => expect([p('이번 주 후반')?.text, p('이번 주 후반')?.date, p('이번 주 후반')?.end]).toEqual(['이번 주', d(2026, 10, 26), undefined]));
  it('앞으로 사흘 동안 → null', () => expect(p('앞으로 사흘 동안')).toBeNull());
  it('지난 5년 동안 → null', () => expect(p('지난 5년 동안')).toBeNull());
  it('올해 초 → 1월 1일', () => expect([p('올해 초')?.date, p('올해 초')?.end]).toEqual([d(2026, 1, 1), undefined]));
  it('앞으로 3일 → 지금처럼 3일', () => expect(p('앞으로 3일')?.text).toBe('3일'));
});
