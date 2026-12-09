import { describe, it, expect } from 'vitest';
import { parseEvent } from '../src/index.js';

// 기준: 2026-10-30 (금) 14:00
const ref = new Date(2026, 9, 30, 14, 0);
const ev = (s: string) => parseEvent(s, { referenceDate: ref });
const d = (y: number, m: number, day: number, h = 0, min = 0) => new Date(y, m - 1, day, h, min);

// 규칙 28: 제목 = 날짜로 인식된 부분과 거기 붙은 조사를 뺀 나머지
describe('parseEvent: 제목 분리', () => {
  it('내일 오후 3시 치과', () => expect(ev('내일 오후 3시 치과')).toEqual({ title: '치과', date: d(2026, 10, 31, 15), hasTime: true }));
  it('치과 예약 내일 3시', () => expect(ev('치과 예약 내일 3시')).toMatchObject({ title: '치과 예약', date: d(2026, 10, 31, 15) }));
  it('치과 내일 3시 (모호성도 전달)', () =>
    expect(ev('치과 내일 3시').ambiguity).toEqual({ reason: 'meridiem', alternatives: [d(2026, 10, 31, 3)] }));
  it('다음주 금요일까지 보고서 제출', () =>
    expect(ev('다음주 금요일까지 보고서 제출')).toMatchObject({
      title: '보고서 제출',
      date: ref,
      end: d(2026, 11, 6, 23, 59),
      hasTime: false,
    }));
  it('내일 오후 3시에 강남역에서 친구 만나기', () =>
    expect(ev('내일 오후 3시에 강남역에서 친구 만나기').title).toBe('강남역에서 친구 만나기'));
  it('모레까지는 꼭 끝내기', () => expect(ev('모레까지는 꼭 끝내기').title).toBe('꼭 끝내기'));
  it('11월 1일부터 3일까지 제주도 여행', () =>
    expect(ev('11월 1일부터 3일까지 제주도 여행')).toMatchObject({
      title: '제주도 여행',
      date: d(2026, 11, 1),
      end: d(2026, 11, 3, 23, 59),
      hasTime: false,
    }));
  it('오늘부터 3일간 휴가', () => expect(ev('오늘부터 3일간 휴가').title).toBe('휴가'));
  it('매주 월요일 오전 9시 팀 회의', () => {
    const e = ev('매주 월요일 오전 9시 팀 회의');
    expect(e.title).toBe('팀 회의');
    expect(e.date).toEqual(d(2026, 11, 2, 9));
    expect(e.recurrence?.rrule).toBe('FREQ=WEEKLY;BYDAY=MO');
  });
  it('팀 회의, 매주 월요일', () => expect(ev('팀 회의, 매주 월요일').title).toBe('팀 회의'));
  // 날짜 바로 뒤의 조사도 뺀다 (로·으로·이·가·만·마다·까지만·부터는, 두 날짜를 잇는 이나·랑·하고·과·와)
  const titles: [string, string][] = [
    ['내일로 미루자', '미루자'],
    ['회의 3시로 옮겼어', '회의 옮겼어'],
    ['금요일으로 바꿔', '바꿔'],
    ['11월 5일로 예약', '예약'],
    ['내일이 마감', '마감'],
    ['3시가 좋아', '좋아'],
    ['내일만 쉬자', '쉬자'],
    ['내일까지만 받아요', '받아요'],
    ['다음주부터는 출근', '출근'],
    ['매주 월요일마다 운동', '운동'],
    ['다음주 월요일이나 화요일', ''],
    ['3시랑 5시 회의', '회의'],
    ['오늘과 내일 휴가', '휴가'],
    ['오늘하고 내일 출장', '출장'],
    // 두 날짜 사이의 "또는·혹은·아니면"도 날짜 표현의 일부
    ['월요일 또는 화요일 미팅', '미팅'],
    ['3시 혹은 4시 통화', '통화'],
    ['월요일 아니면 화요일', ''],
    ['회의는 금요일 또는 다음주', '회의는'],
    // 날짜 사이가 아니면 남긴다
    ['내일 또는 다른 날', '또는 다른 날'],
    // 조사 뒤에 낱말이 이어지면 조사가 아니다
    ['내일이사 가', '이사 가'],
    ['3시가량 도착', '가량 도착'],
  ];
  for (const [input, title] of titles) it(input, () => expect(ev(input).title).toBe(title));
  it('우유 사기 (날짜 없음)', () => expect(ev('우유 사기')).toEqual({ title: '우유 사기', date: null, hasTime: false }));
  it('내일 (제목 없음)', () => expect(ev('내일')).toMatchObject({ title: '', date: d(2026, 10, 31) }));
  it('timezone 옵션도 전달된다', () => {
    const e = parseEvent('내일 오후 3시 치과', { referenceDate: new Date(Date.UTC(2026, 9, 30, 5)), timezone: 'Asia/Seoul' });
    expect(e.date).toEqual(new Date(Date.UTC(2026, 9, 31, 6)));
  });
});
