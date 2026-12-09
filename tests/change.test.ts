import { describe, it, expect } from 'vitest';
import { parseChange } from '../src/index.js';

// F4 일정 변경 문장 (작업 1에서 예문을 먼저 적고, 작업 2~4에서 구현하며 skip을 푼다)
// 기준: 2026-10-30 (금) 14:00
const ref = new Date(2026, 9, 30, 14, 0);
const d = (y: number, m: number, day: number, h = 0, min = 0) => new Date(y, m - 1, day, h, min);
// 비교하기 쉽게 action·from.date·to.date·delta만 꺼낸다
const c = (s: string) => {
  const r = parseChange(s, { referenceDate: ref });
  if (!r) return null;
  return { action: r.action, from: r.from?.date, to: r.to?.date, delta: r.delta };
};

describe('취소 (작업 2)', () => {
  it('회의 취소', () => expect(c('회의 취소')).toEqual({ action: 'cancel' }));
  it('일정 취소할게요', () => expect(c('일정 취소할게요')).toEqual({ action: 'cancel' }));
  it('오늘 약속 캔슬', () => expect(c('오늘 약속 캔슬')).toEqual({ action: 'cancel', from: d(2026, 10, 30) }));
  it('내일 미팅 없던 걸로 하자', () => expect(c('내일 미팅 없던 걸로 하자')).toEqual({ action: 'cancel', from: d(2026, 10, 31) }));
  it('월요일 아침 회의 취소', () => expect(c('월요일 아침 회의 취소')).toEqual({ action: 'cancel', from: d(2026, 11, 2, 8) }));
});

describe('옮기기 (작업 3)', () => {
  it('3시에서 4시로 미루자', () => expect(c('3시에서 4시로 미루자')).toEqual({ action: 'reschedule', from: d(2026, 10, 30, 15), to: d(2026, 10, 30, 16) }));
  it('내일로 미뤄줘', () => expect(c('내일로 미뤄줘')).toEqual({ action: 'reschedule', to: d(2026, 10, 31) }));
  it('금요일 말고 목요일에 보자', () => expect(c('금요일 말고 목요일에 보자')).toEqual({ action: 'reschedule', from: d(2026, 10, 30), to: d(2026, 11, 5) }));
  it('회의를 다음 주로 연기', () => expect(c('회의를 다음 주로 연기')).toEqual({ action: 'reschedule', to: d(2026, 11, 2) }));
  it('내일 회의 모레로 옮겨줘', () => expect(c('내일 회의 모레로 옮겨줘')).toEqual({ action: 'reschedule', from: d(2026, 10, 31), to: d(2026, 11, 1) }));
  it('2시 미팅 3시로 변경', () => expect(c('2시 미팅 3시로 변경')).toEqual({ action: 'reschedule', from: d(2026, 10, 30, 14), to: d(2026, 10, 30, 15) }));
  it('3시 말고 4시', () => expect(c('3시 말고 4시')).toEqual({ action: 'reschedule', from: d(2026, 10, 30, 15), to: d(2026, 10, 30, 16) }));
  it('다음 주 화요일로 바꿔도 될까요', () => expect(c('다음 주 화요일로 바꿔도 될까요')).toEqual({ action: 'reschedule', to: d(2026, 11, 3) }));
  // to에 날짜가 없으면 from의 날짜를 이어받는다
  it('내일 3시에서 5시로 옮길게요', () => expect(c('내일 3시에서 5시로 옮길게요')).toEqual({ action: 'reschedule', from: d(2026, 10, 31, 15), to: d(2026, 10, 31, 17) }));
  it('월요일 미팅 수요일로 미뤄요', () => expect(c('월요일 미팅 수요일로 미뤄요')).toEqual({ action: 'reschedule', from: d(2026, 11, 2), to: d(2026, 11, 4) }));
});

describe('밀기·당기기 (작업 4)', () => {
  it('하루 당기자', () => expect(c('하루 당기자')).toEqual({ action: 'shift', delta: { days: -1 } }));
  it('이틀 미루자', () => expect(c('이틀 미루자')).toEqual({ action: 'shift', delta: { days: 2 } }));
  it('30분 늦게 시작', () => expect(c('30분 늦게 시작')).toEqual({ action: 'shift', delta: { minutes: 30 } }));
  it('한 시간 앞당기자', () => expect(c('한 시간 앞당기자')).toEqual({ action: 'shift', delta: { minutes: -60 } }));
  it('회의 일주일 연기', () => expect(c('회의 일주일 연기')).toEqual({ action: 'shift', delta: { days: 7 } }));
  it('10분 일찍 시작하자', () => expect(c('10분 일찍 시작하자')).toEqual({ action: 'shift', delta: { minutes: -10 } }));
  // 원래 일정이 같이 있으면 to = from + delta
  it('내일 3시 회의 1시간 미루자', () =>
    expect(c('내일 3시 회의 1시간 미루자')).toEqual({ action: 'shift', from: d(2026, 10, 31, 15), to: d(2026, 10, 31, 16), delta: { minutes: 60 } }));
  it('금요일 일정 하루 미뤄줘', () =>
    expect(c('금요일 일정 하루 미뤄줘')).toEqual({ action: 'shift', from: d(2026, 10, 30), to: d(2026, 10, 31), delta: { days: 1 } }));
});

// 변경이 아닌 문장: 지금도 통과해야 한다 (규칙 10)
describe('변경이 아니면 null', () => {
  for (const s of [
    '3시에 보자',
    '내일 회의',
    '취소선 긋기',
    '미루지 말고 오늘 하자',
    '예약 취소하지 마',
    '내일 아침 일찍 출발하자',
    '늦게 일어났어',
    '자리 좀 옮기자',
    '이 옷 바꿔 줘',
    '프린터 설정 변경',
    '숙제 미루는 버릇',
    '강남역에서 만나자',
    '오늘 회의 잘 끝났어',
    '캔슬 안 해',
    '취소된 회의 다시 잡자',
    '예매 취소 수수료',
    '5분 일찍 도착했어',
    '하루 미루지 말자',
    '10분 늦을 것 같아',
  ]) {
    it(s, () => expect(c(s)).toBeNull());
  }
});

// timezone 옵션: 서버가 UTC여도 서울 날짜로 이어받고 민다 (기준 서울 2026-10-30 14:00 = 05:00Z)
describe('timezone 옵션', () => {
  const seoul = (s: string) => {
    const r = parseChange(s, { referenceDate: new Date(Date.UTC(2026, 9, 30, 5)), timezone: 'Asia/Seoul' });
    return r && [r.from?.date.toISOString(), r.to?.date.toISOString()];
  };
  it('내일 오전 8시에서 오전 9시로 옮기자', () => expect(seoul('내일 오전 8시에서 오전 9시로 옮기자')).toEqual(['2026-10-30T23:00:00.000Z', '2026-10-31T00:00:00.000Z']));
  it('금요일 일정 하루 미뤄줘', () => expect(seoul('금요일 일정 하루 미뤄줘')).toEqual(['2026-10-29T15:00:00.000Z', '2026-10-30T15:00:00.000Z']));
});

// F4 평가에서 찾은 것
describe('평가 때 더한 예문', () => {
  it('회의 한 시간 뒤로 미루자', () => expect(c('회의 한 시간 뒤로 미루자')).toEqual({ action: 'shift', delta: { minutes: 60 } }));
  it('하루 앞으로 당기자', () => expect(c('하루 앞으로 당기자')).toEqual({ action: 'shift', delta: { days: -1 } }));
  it('내일 3시 대신 4시', () => expect(c('내일 3시 대신 4시')).toEqual({ action: 'reschedule', from: d(2026, 10, 31, 15), to: d(2026, 10, 31, 16) }));
  // 취소할 일정은 취소 낱말에 가장 가까운 앞 날짜
  it('내일 회의 모레로 미루고 월요일 회의는 취소', () =>
    expect(c('내일 회의 모레로 미루고 월요일 회의는 취소')).toEqual({ action: 'cancel', from: d(2026, 11, 2) }));
});
