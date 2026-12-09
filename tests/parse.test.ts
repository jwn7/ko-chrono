import { describe, it, expect } from 'vitest';
import { parse, parseAll, parseEvent } from '../src/index.js';

// 기준: 2026-10-30 (금) 14:00
const ref = new Date(2026, 9, 30, 14, 0);
const p = (s: string) => parse(s, { referenceDate: ref });
const d = (y: number, m: number, day: number, h = 0, min = 0) => new Date(y, m - 1, day, h, min);

describe('상대 일', () => {
  it('오늘/내일/모레/글피', () => {
    expect(p('오늘')!.date).toEqual(d(2026, 10, 30));
    expect(p('내일')!.date).toEqual(d(2026, 10, 31));
    expect(p('모레')!.date).toEqual(d(2026, 11, 1));
    expect(p('글피')!.date).toEqual(d(2026, 11, 2));
  });
  it('어제/그저께', () => {
    expect(p('어제')!.date).toEqual(d(2026, 10, 29));
    expect(p('그저께')!.date).toEqual(d(2026, 10, 28));
  });
  it('내일 오후 3시', () => {
    const r = p('내일 오후 3시에 치과');
    expect(r!.date).toEqual(d(2026, 10, 31, 15));
    expect(r!.text).toBe('내일 오후 3시');
    expect(r!.hasTime).toBe(true);
  });
  // 어젯밤·지난밤·간밤 = 어제 밤 (낱말 전체를 잡는다)
  it('어젯밤 일 기억나?', () => {
    const r = p('어젯밤 일 기억나?');
    expect(r!.date).toEqual(d(2026, 10, 29, 21));
    expect(r!.text).toBe('어젯밤');
  });
  it('어젯밤 11시에 잤어', () => expect(p('어젯밤 11시에 잤어')!.date).toEqual(d(2026, 10, 29, 23)));
  it('지난밤 꿈 얘기', () => expect(p('지난밤 꿈 얘기')!.date).toEqual(d(2026, 10, 29, 21)));
  it('간밤에 눈이 왔다', () => expect(p('간밤에 눈이 왔다')!.text).toBe('간밤'));
  it('어젯밤 회식 정산', () => expect(parseEvent('어젯밤 회식 정산', { referenceDate: ref })!.title).toBe('회식 정산'));
  // 밤새·밤하늘처럼 WORD가 막는 밤 앞에서는 "지난"도 잡지 않는다
  it('지난밤새 고생했어', () => expect(p('지난밤새 고생했어')).toBeNull());
  it('시간밤', () => expect(p('시간밤')!.text).toBe('밤'));
  // 엊저녁 = 어제 저녁 (낱말 전체를 잡는다)
  it('엊저녁에 만났어', () => {
    const r = p('엊저녁에 만났어');
    expect(r!.date).toEqual(d(2026, 10, 29, 19));
    expect(r!.text).toBe('엊저녁');
  });
  it('엊저녁 모임 후기', () => expect(parseEvent('엊저녁 모임 후기', { referenceDate: ref })!.title).toBe('모임 후기'));
  // 그그저께·그그제 = 그끄저께와 같은 사흘 전 (규칙 40, 낱말 전체를 잡는다)
  it('그그저께', () => {
    const r = p('그그저께');
    expect(r!.date).toEqual(d(2026, 10, 27));
    expect(r!.text).toBe('그그저께');
  });
  it('그그제 일 기억나', () => expect(p('그그제 일 기억나')!.date).toEqual(d(2026, 10, 27)));
  it('그그저께 3시', () => expect(p('그그저께 3시')!.date).toEqual(d(2026, 10, 27, 15)));
  // 엊그제·엊그저께 = 이틀 전 (규칙 40, 낱말 전체를 잡아 제목에 "엊"이 남지 않게)
  it('엊그제 만났어', () => {
    const r = p('엊그제 만났어');
    expect(r!.date).toEqual(d(2026, 10, 28));
    expect(r!.text).toBe('엊그제');
  });
  it('엊그저께 봤는데', () => expect(p('엊그저께 봤는데')!.text).toBe('엊그저께'));
  it('엊그제 산 책', () => expect(parseEvent('엊그제 산 책', { referenceDate: ref })!.title).toBe('산 책'));
  // 엊그제는 사전 뜻이 "바로 며칠 전"이라 이틀 전은 어림: ambiguity approximate-day (규칙 40)
  it('엊그제 만났어 (approximate-day)', () => expect(p('엊그제 만났어')!.ambiguity).toEqual({ reason: 'approximate-day', alternatives: [] }));
  it('엊그저께 봤는데 (approximate-day)', () => expect(p('엊그저께 봤는데')!.ambiguity?.reason).toBe('approximate-day'));
  // 모호성이 겹치면 meridiem → next-weekday → approximate-day → approximate-time 순
  it('엊그제 저녁', () => expect(p('엊그제 저녁')!.ambiguity?.reason).toBe('approximate-day'));
  it('엊그제 3시', () => expect(p('엊그제 3시')!.ambiguity?.reason).toBe('meridiem'));
  it('그저께 만났어', () => expect(p('그저께 만났어')!.ambiguity).toBeUndefined());
});

describe('그끄저께 / 그끄제 / 그글피', () => {
  it('그끄저께 갔어', () => {
    const r = p('그끄저께 갔어')!;
    expect(r.date).toEqual(d(2026, 10, 27));
    expect(r.text).toBe('그끄저께');
    expect(r.tense).toBe('past');
  });
  it('그끄제 만났어', () => expect(p('그끄제 만났어')!.date).toEqual(d(2026, 10, 27)));
  it('그글피에 보자', () => {
    const r = p('그글피에 보자')!;
    expect(r.date).toEqual(d(2026, 11, 3));
    expect(r.text).toBe('그글피');
  });
  it('그글피 오후 3시', () => expect(p('그글피 오후 3시')!.date).toEqual(d(2026, 11, 3, 15)));
  it('그글피까지 제출', () => {
    const r = p('그글피까지 제출')!;
    expect(r.date).toEqual(ref);
    expect(r.end).toEqual(d(2026, 11, 3, 23, 59));
  });
  it('그글피 회의', () => expect(parseEvent('그글피 회의', { referenceDate: ref })!.title).toBe('회의'));
});

describe('N단위 뒤/전', () => {
  it('3일 뒤', () => expect(p('3일 뒤')!.date).toEqual(d(2026, 11, 2)));
  it('2주 후', () => expect(p('2주 후')!.date).toEqual(d(2026, 11, 13)));
  // 규칙 24: N달 뒤/전은 같은 날짜, 그 달에 없으면 말일
  it('한 달 전', () => expect(p('한 달 전')!.date).toEqual(d(2026, 9, 30)));
  it('한 달 뒤', () => expect(p('한 달 뒤')!.date).toEqual(d(2026, 11, 30)));
  it('3개월 후', () => expect(p('3개월 후')!.date).toEqual(d(2027, 1, 30)));
  it('4달 뒤 (2월 30일은 없어서 말일)', () => expect(p('4달 뒤')!.date).toEqual(d(2027, 2, 28)));
  it('한 달 안에', () => expect(p('한 달 안에 갚을게')!.end).toEqual(d(2026, 11, 30, 23, 59)));
  it('5일 뒤', () => expect(p('5일 뒤')!.date).toEqual(d(2026, 11, 4)));
  it('세 시간 뒤', () => expect(p('세 시간 뒤')!.date).toEqual(d(2026, 10, 30, 17)));
  it('30분 후', () => expect(p('30분 후')!.date).toEqual(d(2026, 10, 30, 14, 30)));
  it('열흘 뒤', () => expect(p('열흘 뒤')!.date).toEqual(d(2026, 11, 9)));
  it('10분 뒤', () => expect(p('10분 뒤')!.date).toEqual(d(2026, 10, 30, 14, 10)));
  it('한 시간 반 뒤', () => {
    const r = p('한 시간 반 뒤에 출발');
    expect(r!.date).toEqual(d(2026, 10, 30, 15, 30));
    expect(r!.text).toBe('한 시간 반 뒤');
  });
  it('1시간 30분 후', () => expect(p('1시간 30분 후')!.date).toEqual(d(2026, 10, 30, 15, 30)));
  it('2시간반 전', () => expect(p('2시간반 전')!.date).toEqual(d(2026, 10, 30, 11, 30)));
});

describe('요일', () => {
  // 2026-10-30은 금요일. 월요일 시작 주 기준.
  it('다음주 화요일', () => expect(p('다음주 화요일')!.date).toEqual(d(2026, 11, 3)));
  it('이번주 일요일', () => expect(p('이번주 일요일')!.date).toEqual(d(2026, 11, 1)));
  it('다다음주 월요일', () => expect(p('다다음주 월요일')!.date).toEqual(d(2026, 11, 9)));
  it('지난주 수요일', () => expect(p('지난주 수요일')!.date).toEqual(d(2026, 10, 21)));
  it('요일 단독 → 오늘 포함 가장 가까운 미래', () => {
    expect(p('금요일')!.date).toEqual(d(2026, 10, 30));
    expect(p('월요일')!.date).toEqual(d(2026, 11, 2));
  });
  it('다음주 (요일 없음) → 그 주 월요일', () => {
    expect(p('다음주')!.date).toEqual(d(2026, 11, 2));
  });
  it('다음주 화요일 오후 3시', () => {
    expect(p('다음주 화요일 오후 3시')!.date).toEqual(d(2026, 11, 3, 15));
  });
});

describe('주말', () => {
  // 주말 = 그 주의 토요일
  it('이번 주말', () => {
    const r = p('이번 주말');
    expect(r!.date).toEqual(d(2026, 10, 31));
    expect(r!.text).toBe('이번 주말');
  });
  it('다음 주말', () => expect(p('다음 주말')!.date).toEqual(d(2026, 11, 7)));
  it('다음주말 저녁', () => expect(p('다음주말 저녁')!.date).toEqual(d(2026, 11, 7, 19)));
  it('지난 주말', () => expect(p('지난 주말')!.date).toEqual(d(2026, 10, 24)));
  it('이번 주말까지', () => expect(p('이번 주말까지')!.end).toEqual(d(2026, 10, 31, 23, 59)));
  // 규칙 11: 단독 "주말"은 다가오는 토요일 (오늘이 토/일이면 오늘)
  it('주말에 보자', () => {
    const r = p('주말에 보자');
    expect(r!.date).toEqual(d(2026, 10, 31));
    expect(r!.text).toBe('주말');
  });
  it('평일에만 가능 (잡지 않음)', () => expect(p('평일에만 가능')).toBeNull());
});

describe('지난 달 → 내년 (규칙 13)', () => {
  it('2월 말', () => expect(p('2월 말')!.date).toEqual(d(2027, 2, 28)));
  it('3월', () => expect(p('3월에 이사')!.date).toEqual(d(2027, 3, 1)));
  it('9월 말', () => expect(p('9월 말')!.date).toEqual(d(2027, 9, 30)));
  // 이번 달은 아직 안 끝났으므로 올해
  it('10월', () => expect(p('10월')!.date).toEqual(d(2026, 10, 1)));
  it('10월 초', () => expect(p('10월 초')!.date).toEqual(d(2026, 10, 1)));
  it('12월', () => expect(p('12월')!.date).toEqual(d(2026, 12, 1)));
});

describe('지난/다음 X요일', () => {
  // "지난 금요일" = 오늘을 제외한 가장 가까운 과거의 금요일
  it('지난 금요일 (오늘이 금요일)', () => expect(p('지난 금요일')!.date).toEqual(d(2026, 10, 23)));
  it('지난 금요일 (토요일 기준 → 어제)', () =>
    expect(parse('지난 금요일', { referenceDate: new Date(2026, 9, 31, 10) })!.date).toEqual(d(2026, 10, 30)));
  it('저번 수욜', () => expect(p('저번 수욜')!.date).toEqual(d(2026, 10, 28)));
  // "다음 금요일" = 오늘을 제외한 가장 가까운 미래의 금요일
  it('다음 금요일 (오늘이 금요일 → 일주일 뒤)', () => expect(p('다음 금요일')!.date).toEqual(d(2026, 11, 6)));
  it('다음 월요일', () => expect(p('다음 월요일')!.date).toEqual(d(2026, 11, 2)));
});

describe('괄호 요일 / 요일 범위', () => {
  it('11/3(화) 14:00', () => {
    const r = p('11/3(화) 14:00 킥오프');
    expect(r!.date).toEqual(d(2026, 11, 3, 14));
    expect(r!.text).toBe('11/3(화) 14:00');
  });
  it('11/3(수) (요일 불일치 → null)', () => expect(p('11/3(수)')).toBeNull());
  it('월~금', () => {
    const r = p('월~금 출근');
    expect(r!.date).toEqual(d(2026, 11, 2));
    expect(r!.end).toEqual(d(2026, 11, 6, 23, 59));
  });
  it('화~목요일', () => expect(p('화~목요일')!.end).toEqual(d(2026, 11, 5, 23, 59)));
});

describe('시각 단어 추가', () => {
  it('오전 중으로', () => {
    const r = p('오전 중으로 보내드릴게요');
    expect(r!.end).toEqual(d(2026, 10, 31, 12));
    expect(r!.text).toBe('오전 중으로');
  });
  it('내일 오후 중에', () => expect(p('내일 오후 중에')!.end).toEqual(d(2026, 10, 31, 18)));
  it('퇴근 전까지', () => expect(p('퇴근 전까지')!.end).toEqual(d(2026, 10, 30, 18)));
  it('퇴근 후에 보자', () => expect(p('퇴근 후에 보자')!.date).toEqual(d(2026, 10, 30, 18)));
  it('토요일 낮에', () => expect(p('토요일 낮에')!.date).toEqual(d(2026, 10, 31, 12)));
  it('온도가 낮다 (잡지 않음)', () => expect(p('온도가 낮다')).toBeNull());
  it('5시 10분 전', () => expect(p('5시 10분 전에 모이자')!.date).toEqual(d(2026, 10, 30, 16, 50)));
  it('30분 내로', () => expect(p('30분 내로')!.end).toEqual(d(2026, 10, 30, 14, 30)));
});

describe('고유어 일수 / 년 / 이맘때', () => {
  it('이틀 뒤', () => expect(p('이틀 뒤')!.date).toEqual(d(2026, 11, 1)));
  it('사흘 전', () => expect(p('사흘 전')!.date).toEqual(d(2026, 10, 27)));
  it('닷새 후', () => expect(p('닷새 후')!.date).toEqual(d(2026, 11, 4)));
  it('1년 뒤', () => expect(p('1년 뒤')!.date).toEqual(d(2027, 10, 30)));
  it('2년 전', () => expect(p('2년 전')!.date).toEqual(d(2024, 10, 30)));
  it('1년 뒤 (2월 29일 기준 → 2월 28일)', () =>
    expect(parse('1년 뒤', { referenceDate: new Date(2028, 1, 29, 10) })!.date).toEqual(d(2029, 2, 28)));
  it('내년 이맘때', () => expect(p('내년 이맘때')!.date).toEqual(d(2027, 10, 30)));
  it('다음달 이맘때', () => expect(p('다음달 이맘때')!.date).toEqual(d(2026, 11, 30)));
  it('다음주 이맘때', () => expect(p('다음주 이맘때')!.date).toEqual(d(2026, 11, 6)));
  it('연말 / 연초 / 월초 / 월말', () => {
    expect(p('연말')!.date).toEqual(d(2026, 12, 31));
    expect(p('연초')!.date).toEqual(d(2027, 1, 1));
    expect(p('월초')!.date).toEqual(d(2026, 10, 1));
    expect(p('월말')!.date).toEqual(d(2026, 10, 31));
  });
  it('5일장 (잡지 않음)', () => expect(p('5일장')).toBeNull());
  it('3일째 (잡지 않음)', () => expect(p('3일째 연속')).toBeNull());
});

describe('A부터 N일간 (규칙 21)', () => {
  const range = (s: string) => {
    const r = p(s);
    return [r!.date, r!.end];
  };
  it('오늘부터 3일간', () => {
    const r = p('오늘부터 3일간 휴가');
    expect([r!.date, r!.end]).toEqual([d(2026, 10, 30), d(2026, 11, 1, 23, 59)]);
    expect(r!.text).toBe('오늘부터 3일간');
  });
  it('내일부터 2주간', () => expect(range('내일부터 2주간')).toEqual([d(2026, 10, 31), d(2026, 11, 13, 23, 59)]));
  it('11월 1일부터 한 달간', () => expect(range('11월 1일부터 한 달간')).toEqual([d(2026, 11, 1), d(2026, 11, 30, 23, 59)]));
  it('내일부터 3박 4일', () => expect(range('내일부터 3박 4일')).toEqual([d(2026, 10, 31), d(2026, 11, 3, 23, 59)]));
  it('3시부터 2시간 동안', () => expect(range('3시부터 2시간 동안')).toEqual([d(2026, 10, 30, 15), d(2026, 10, 30, 17)]));
  it('내일 오전 10시부터 90분간', () =>
    expect(range('내일 오전 10시부터 90분간')).toEqual([d(2026, 10, 31, 10), d(2026, 10, 31, 11, 30)]));
});

describe('N째 주 (규칙 22)', () => {
  // 2026-10: 월 5,12,19,26 / 금 2,9,16,23,30. 2026-11: 월 2,9,16,23,30 / 토 7,14,21,28
  it('11월 첫째 주 월요일', () => expect(p('11월 첫째 주 월요일')!.date).toEqual(d(2026, 11, 2)));
  it('11월 첫째 주 일요일', () => expect(p('11월 첫째 주 일요일')!.date).toEqual(d(2026, 11, 1)));
  it('첫째 주 월요일 (이번 달)', () => expect(p('첫째 주 월요일')!.date).toEqual(d(2026, 10, 5)));
  it('11월 둘째주', () => expect(p('11월 둘째주')!.date).toEqual(d(2026, 11, 9)));
  it('둘째 주 일정 (요일 아님)', () => expect(p('둘째 주 일정')!.date).toEqual(d(2026, 10, 12)));
  it('마지막 주 금요일', () => expect(p('마지막 주 금요일')!.date).toEqual(d(2026, 10, 30)));
  it('다음 달 마지막 주 토요일', () => expect(p('다음 달 마지막 주 토요일')!.date).toEqual(d(2026, 11, 28)));
  it('11월 다섯째 주 월요일', () => expect(p('11월 다섯째 주 월요일')!.date).toEqual(d(2026, 11, 30)));
  it('11월 다섯째 주 토요일 (없음 → null)', () => expect(p('11월 다섯째 주 토요일')).toBeNull());
  it('11월 둘째 주 수요일 오후 3시', () => expect(p('11월 둘째 주 수요일 오후 3시')!.date).toEqual(d(2026, 11, 11, 15)));
  it('2월 첫째 주 (지난 달 → 내년)', () => expect(p('2월 첫째 주')!.date).toEqual(d(2027, 2, 1)));
});

describe('오탐 방지', () => {
  it('2시간짜리 영화', () => expect(p('2시간짜리 영화')).toBeNull());
  it('12시간 근무', () => expect(p('12시간 근무')).toBeNull());
  it('24시간 편의점', () => expect(p('24시간 편의점')).toBeNull());
  it('한 시간짜리', () => expect(p('한 시간짜리')).toBeNull());
  it('3일 연속', () => expect(p('3일 연속')).toBeNull());
  it('1월생', () => expect(p('1월생')).toBeNull());
  it('12월생이야', () => expect(p('12월생이야')).toBeNull());
  it('밤새 작업했어', () => expect(p('밤새 작업했어')).toBeNull());
  it('주말농장', () => expect(p('주말농장')).toBeNull());
  it('연말정산', () => expect(p('연말정산 서류')).toBeNull());
  it('주말에 (정상)', () => expect(p('주말에')!.date).toEqual(d(2026, 10, 31)));
  it('3시간 뒤 (정상)', () => expect(p('3시간 뒤')!.date).toEqual(d(2026, 10, 30, 17)));
});

describe('날짜가 아닌 합성어', () => {
  it('오늘날 기술은', () => expect(p('오늘날 기술은')).toBeNull());
  it('오늘날의 한국', () => expect(p('오늘날의 한국')).toBeNull());
  it('오늘 날씨 좋다', () => expect(p('오늘 날씨 좋다')!.date).toEqual(d(2026, 10, 30)));
  it('오늘날씨 좋다', () => expect(p('오늘날씨 좋다')!.date).toEqual(d(2026, 10, 30)));
  it('오늘날짜 알려줘', () => expect(p('오늘날짜 알려줘')!.date).toEqual(d(2026, 10, 30)));
  it('저녁놀이 예쁘다', () => expect(p('저녁놀이 예쁘다')).toBeNull());
  it('저녁노을 봤어', () => expect(p('저녁노을 봤어')).toBeNull());
  it('아침놀 사진', () => expect(p('아침놀 사진')).toBeNull());
  it('아침노을이 붉다', () => expect(p('아침노을이 붉다')).toBeNull());
  it('아침형 인간', () => expect(p('아침형 인간')).toBeNull());
  it('저녁형 인간이야', () => expect(p('저녁형 인간이야')).toBeNull());
  it('주말부부야', () => expect(p('주말부부야')).toBeNull());
  it('저녁 놀러 가자', () => expect(p('저녁 놀러 가자')!.date).toEqual(d(2026, 10, 30, 19)));
  it('저녁놀러 가자', () => expect(p('저녁놀러 가자')!.date).toEqual(d(2026, 10, 30, 19)));
  it('저녁형님 오셨어', () => expect(p('저녁형님 오셨어')).not.toBeNull());
  it('주말부터 시작', () => expect(p('주말부터 시작')!.date).toEqual(d(2026, 10, 31)));
  // 규칙 39: 인사 꾸밈말 바로 뒤의 주말은 날짜가 아니다
  it('좋은 주말 보내세요', () => expect(p('좋은 주말 보내세요')).toBeNull());
  it('즐거운 주말 되세요', () => expect(p('즐거운 주말 되세요')).toBeNull());
  it('행복한주말 보내', () => expect(p('행복한주말 보내')).toBeNull());
  it('즐거운 주말에 만나자', () => expect(p('즐거운 주말에 만나자')).toBeNull());
  it('주말 잘 보내', () => expect(p('주말 잘 보내')!.date).toEqual(d(2026, 10, 31)));
  it('좋은 소식은 주말에', () => expect(p('좋은 소식은 주말에')!.date).toEqual(d(2026, 10, 31)));
  // 규칙 39: 인사 꾸밈말 바로 뒤의 아침·저녁·밤도 시각이 아니다
  it('좋은 아침이야', () => expect(p('좋은 아침이야')).toBeNull());
  it('편안한 밤 되세요', () => expect(p('편안한 밤 되세요')).toBeNull());
  it('행복한 저녁 보내', () => expect(p('행복한 저녁 보내')).toBeNull());
  it('좋은 아침, 9시 회의 잊지 마', () => {
    const r = p('좋은 아침, 9시 회의 잊지 마');
    expect(r!.date).toEqual(d(2026, 10, 31, 9));
    expect(r!.text).toBe('9시');
  });
  it('멋진 밤 9시에 보자', () => expect(p('멋진 밤 9시에 보자')!.date).toEqual(d(2026, 10, 30, 21)));
  it('아침에 보자', () => expect(p('아침에 보자')!.date).toEqual(d(2026, 10, 31, 8)));
  // 규칙 41: 밤하늘·밤길은 시각이 아니다. 밤바다는 지금처럼 밤
  it('밤하늘 예쁘다', () => expect(p('밤하늘 예쁘다')).toBeNull());
  it('밤길 조심해', () => expect(p('밤길 조심해')).toBeNull());
  it('밤길에 만나', () => expect(p('밤길에 만나')).toBeNull());
  it('오늘 밤하늘 봤어', () => {
    const r = p('오늘 밤하늘 봤어');
    expect(r!.text).toBe('오늘');
    expect(r!.hasTime).toBe(false);
  });
  it('밤바다 보러 가자', () => expect(p('밤바다 보러 가자')!.date).toEqual(d(2026, 10, 30, 21)));
  // 규칙 41: 점심값은 시각이 아니다
  it('점심값 줄게', () => expect(p('점심값 줄게')).toBeNull());
  it('점심값은 내가', () => expect(p('점심값은 내가')).toBeNull());
  it('내일 점심값 보내줄게', () => {
    const r = p('내일 점심값 보내줄게');
    expect(r!.text).toBe('내일');
    expect(r!.hasTime).toBe(false);
  });
  it('점심 먹자', () => expect(p('점심 먹자')!.date).toEqual(d(2026, 10, 31, 12)));
  // 규칙 41: "어제오늘 일"(최근의 일)은 날짜가 아니다. 띄어 쓴 "어제 오늘"과 "어제오늘 일정"은 날짜
  it('어제오늘 일이 아니야', () => expect(p('어제오늘 일이 아니야')).toBeNull());
  it('어제오늘 일도 아닌데', () => expect(p('어제오늘 일도 아닌데')).toBeNull());
  it('어제 오늘 다 바빴어', () => expect(p('어제 오늘 다 바빴어')!.text).toBe('어제'));
  it('어제오늘 일정 확인', () => expect(p('어제오늘 일정 확인')!.text).toBe('어제'));
  it('어제오늘의 일이 아니다', () => expect(p('어제오늘의 일이 아니다')).toBeNull());
  it('어제오늘의 일정', () => expect(p('어제오늘의 일정')!.text).toBe('어제'));
});

describe('내내', () => {
  it('이번 주 내내', () => {
    const r = p('이번 주 내내 비 온대');
    expect(r!.date).toEqual(d(2026, 10, 26));
    expect(r!.end).toEqual(d(2026, 11, 1, 23, 59));
    expect(r!.text).toBe('이번 주 내내');
  });
  it('다음 달 내내', () => {
    const r = p('다음 달 내내');
    expect([r!.date, r!.end]).toEqual([d(2026, 11, 1), d(2026, 11, 30, 23, 59)]);
  });
  it('내년 내내', () => expect(p('내년 내내')!.end).toEqual(d(2027, 12, 31, 23, 59)));
  it('내일 내내', () => expect(p('내일 내내')!.end).toEqual(d(2026, 10, 31, 23, 59)));
});

describe('기간 표현은 날짜가 아니다', () => {
  it('5일간 (잡지 않음)', () => expect(p('5일간 여행')).toBeNull());
  it('3박 4일 (잡지 않음)', () => expect(p('3박 4일')).toBeNull());
  it('3일 동안 (잡지 않음)', () => expect(p('3일 동안')).toBeNull());
  it('월요일부터 금요일까지', () => {
    const r = p('월요일부터 금요일까지');
    expect(r!.date).toEqual(d(2026, 11, 2));
    expect(r!.end).toEqual(d(2026, 11, 6, 23, 59));
  });
});

describe('구어체', () => {
  it('담주 월욜', () => expect(p('담주 월욜')!.date).toEqual(d(2026, 11, 2)));
  it('화욜', () => expect(p('화욜')!.date).toEqual(d(2026, 11, 3)));
  it('낼 오후 2시', () => expect(p('낼 오후 2시')!.date).toEqual(d(2026, 10, 31, 14)));
  it('낼 봐', () => expect(p('낼 봐')!.date).toEqual(d(2026, 10, 31)));
  it('내가 낼게 (잡지 않음)', () => expect(p('내가 낼게')).toBeNull());
  it('밥값은 내가 낼 거야 (잡지 않음)', () => expect(p('밥값은 내가 낼 거야')).toBeNull());
  it('내일모레', () => expect(p('내일모레 시간 돼?')!.date).toEqual(d(2026, 11, 1)));
  it('낼모레', () => expect(p('낼모레')!.date).toEqual(d(2026, 11, 1)));
});

describe('요일 글자만 (규칙 36)', () => {
  // 요일로 본다: 뒤가 끝, 시각, 다른 요일 글자, 조사, 구두점
  it('다음주 월', () => expect(p('다음주 월')!.date).toEqual(d(2026, 11, 2)));
  it('다음주 월 2시', () => expect(p('다음주 월 2시')!.date).toEqual(d(2026, 11, 2, 14)));
  it('담주 금 저녁', () => expect(p('담주 금 저녁')!.date.getDate()).toBe(6));
  it('다음주 금에 보자', () => expect(p('다음주 금에 보자')!.date).toEqual(d(2026, 11, 6)));
  it('담주 월까지', () => expect(p('담주 월까지')!.end).toEqual(d(2026, 11, 2, 23, 59)));
  it('다음주 수, 목 가능', () => expect(p('다음주 수, 목 가능')!.date).toEqual(d(2026, 11, 4)));
  it('첫째 주 월 2시', () => expect(p('첫째 주 월 2시')!.date).toEqual(d(2026, 10, 5, 14)));
  // 요일이 아니다: 다른 단어의 첫 글자 (붙여 쓰든 띄어 쓰든) → 주만 남는다
  it('다음주 일정 공유', () => expect(p('다음주 일정 공유')!.text).toBe('다음주'));
  it('이번주 목표', () => expect(p('이번주 목표')!.date).toEqual(d(2026, 10, 26)));
  it('지난주 토론 정리', () => expect(p('지난주 토론 정리')!.date).toEqual(d(2026, 10, 19)));
  it('담주 월급날', () => expect(p('담주 월급날')!.text).toBe('담주'));
  it('다음주 일 많아', () => expect(p('다음주 일 많아')!.date).toEqual(d(2026, 11, 2)));
  it('이번주 목 아파', () => expect(p('이번주 목 아파')!.text).toBe('이번주'));
  it('다음주 화 났어', () => expect(p('다음주 화 났어')!.text).toBe('다음주'));
  it('다음주 금 모으기', () => expect(p('다음주 금 모으기')!.text).toBe('다음주'));
  it('둘째 주 일 많아', () => expect(p('둘째 주 일 많아')!.date).toEqual(d(2026, 10, 12)));
});

describe('날짜 + 요일', () => {
  it('11월 5일 목요일 오후 4시', () => {
    const r = p('11월 5일 목요일 오후 4시');
    expect(r!.date).toEqual(d(2026, 11, 5, 16));
    expect(r!.text).toBe('11월 5일 목요일 오후 4시');
  });
  it('11월 5일 수요일 (요일 불일치 → null)', () => expect(p('11월 5일 수요일')).toBeNull());
});

describe('기간 마감', () => {
  it('이번 주 안에', () => expect(p('이번 주 안에')!.end).toEqual(d(2026, 11, 1, 23, 59)));
  it('다음주 중으로', () => expect(p('다음주 중으로')!.end).toEqual(d(2026, 11, 8, 23, 59)));
  it('이번달 안에', () => expect(p('이번달 안에')!.end).toEqual(d(2026, 10, 31, 23, 59)));
  // "M월까지"·"M월 안에"·"M월 내내"의 끝은 그 달 말일 23:59 (규칙 38, "M월 말까지"와 같은 기준)
  it('12월까지 제출', () => {
    const r = p('12월까지 제출');
    expect(r!.date).toEqual(ref);
    expect(r!.end).toEqual(d(2026, 12, 31, 23, 59));
  });
  it('2월까지', () => expect(p('2월까지')!.end).toEqual(d(2027, 2, 28, 23, 59)));
  it('2027년 2월까지', () => expect(p('2027년 2월까지')!.end).toEqual(d(2027, 2, 28, 23, 59)));
  it('2028년 2월까지', () => expect(p('2028년 2월까지')!.end).toEqual(d(2028, 2, 29, 23, 59)));
  it('내년 3월까지', () => expect(p('내년 3월까지')!.end).toEqual(d(2027, 3, 31, 23, 59)));
  it('9월까지', () => expect(p('9월까지')!.end).toEqual(d(2027, 9, 30, 23, 59)));
  // 이번 달은 말일이 아직 안 지났으니 지난 마감(규칙 30)이 아니라 구간
  it('10월까지', () => {
    const r = p('10월까지');
    expect(r!.date).toEqual(ref);
    expect(r!.end).toEqual(d(2026, 10, 31, 23, 59));
  });
  it('11월 안에', () => expect(p('11월 안에')!.end).toEqual(d(2026, 11, 30, 23, 59)));
  it('11월 중으로 보고서 제출', () => expect(p('11월 중으로 보고서 제출')!.end).toEqual(d(2026, 11, 30, 23, 59)));
  it('11월 내내', () => {
    const r = p('11월 내내');
    expect(r!.date).toEqual(d(2026, 11, 1));
    expect(r!.end).toEqual(d(2026, 11, 30, 23, 59));
  });
  // 일·N째 주·요일이 붙으면 그날까지 그대로
  it('12월 15일까지', () => expect(p('12월 15일까지')!.end).toEqual(d(2026, 12, 15, 23, 59)));
  it('12월 첫째 주 월요일까지', () => expect(p('12월 첫째 주 월요일까지')!.end).toEqual(d(2026, 12, 7, 23, 59)));
  it('올해 안에', () => expect(p('올해 안에')!.end).toEqual(d(2026, 12, 31, 23, 59)));
  it('다음주 월요일까지 (요일은 그대로)', () => expect(p('다음주 월요일까지')!.end).toEqual(d(2026, 11, 2, 23, 59)));
});

describe('날짜 + 상대 시간은 따로 (규칙 15)', () => {
  const all = (s: string) => parseAll(s, { referenceDate: ref });
  it('내일 30분 후', () => {
    const r = all('내일 30분 후');
    expect(r).toHaveLength(2);
    expect(r[0].date).toEqual(d(2026, 10, 31));
    expect(r[1].date).toEqual(d(2026, 10, 30, 14, 30));
  });
  it('이번 주말 한 시간 반 뒤', () => {
    const r = all('이번 주말 한 시간 반 뒤');
    expect(r).toHaveLength(2);
    expect(r[0].date).toEqual(d(2026, 10, 31));
  });
  // 일 단위 상대 이동은 시각과 묶인다
  it('3일 뒤 오후 3시', () => {
    const r = all('3일 뒤 오후 3시');
    expect(r).toHaveLength(1);
    expect(r[0].date).toEqual(d(2026, 11, 2, 15));
  });
});

describe('날짜가 명시된 지난 시각 (규칙 14)', () => {
  it('오늘 아침', () => expect(p('오늘 아침')!.date).toEqual(d(2026, 10, 30, 8)));
  it('금요일 아침', () => expect(p('금요일 아침')!.date).toEqual(d(2026, 10, 30, 8)));
  it('오늘 오전 10시', () => expect(p('오늘 오전 10시')!.date).toEqual(d(2026, 10, 30, 10)));
});

describe('절대 날짜', () => {
  it('11월 5일', () => expect(p('11월 5일')!.date).toEqual(d(2026, 11, 5)));
  it('2027년 1월 2일', () => expect(p('2027년 1월 2일')!.date).toEqual(d(2027, 1, 2)));
  it('11/5 10시 반', () => expect(p('11/5 10시 반')!.date).toEqual(d(2026, 11, 5, 10, 30)));
  it('2026-12-25', () => expect(p('2026-12-25')!.date).toEqual(d(2026, 12, 25)));
  it('지난 월일은 내년으로', () => expect(p('3월 1일')!.date).toEqual(d(2027, 3, 1)));
  // 일 단독: 오늘이 N일을 넘었으면 다음 달, 아니면 이번 달 (오늘 포함)
  it('5일 (일 단독, 지났으면 다음 달)', () => expect(p('5일에 보자')!.date).toEqual(d(2026, 11, 5)));
  it('30일 (오늘이면 오늘)', () => expect(p('30일에 보자')!.date).toEqual(d(2026, 10, 30)));
  it('31일 (아직 안 지났으면 이번 달)', () => expect(p('31일에 보자')!.date).toEqual(d(2026, 10, 31)));
  it('5일까지 (1일에 말하면 이번 달)', () =>
    expect(parse('5일까지 주세요', { referenceDate: d(2026, 11, 1, 10) })!.end).toEqual(d(2026, 11, 5, 23, 59)));
  it('5일까지 (지났으면 다음 달)', () => expect(p('5일까지 주세요')!.end).toEqual(d(2026, 11, 5, 23, 59)));
  // 그 달에 없는 날이면 추측하지 않는다 (chrono-node처럼 보수적으로)
  it('31일 (이번 달에 없으면 null)', () => expect(parse('31일에 보자', { referenceDate: d(2026, 11, 15) })).toBeNull());
  it('30일 (지나서 넘어간 다음 달에 없으면 null)', () =>
    expect(parse('30일까지', { referenceDate: d(2027, 1, 31) })).toBeNull());
});

describe('요일/날짜 + 시각 단어', () => {
  it('토요일 아침', () => {
    const r = p('토요일 아침');
    expect(r!.date).toEqual(d(2026, 10, 31, 8));
    expect(r!.text).toBe('토요일 아침');
    expect(r!.hasTime).toBe(true);
  });
  it('내일 저녁', () => {
    const r = p('내일 저녁');
    expect(r!.date).toEqual(d(2026, 10, 31, 19));
    expect(r!.text).toBe('내일 저녁');
  });
  it('다음주 화요일 점심', () => expect(p('다음주 화요일 점심')!.date).toEqual(d(2026, 11, 3, 12)));
  it('모레 밤에 전화할게', () => {
    const r = p('모레 밤에 전화할게');
    expect(r!.date).toEqual(d(2026, 11, 1, 21));
    expect(r!.text).toBe('모레 밤');
  });
});

describe('엣지 케이스', () => {
  // 연말/월말 넘어감
  it('62일 뒤', () => expect(p('62일 뒤')!.date).toEqual(d(2026, 12, 31)));
  it('63일 뒤', () => expect(p('63일 뒤')!.date).toEqual(d(2027, 1, 1)));
  it('다다음달 말', () => expect(p('다다음달 말')!.date).toEqual(d(2026, 12, 31)));
  // 윤년
  it('2028년 2월 29일', () => expect(p('2028년 2월 29일')!.date).toEqual(d(2028, 2, 29)));
  it('2028-02-29', () => expect(p('2028-02-29')!.date).toEqual(d(2028, 2, 29)));
  // 없는 날짜는 다음 달로 넘기지 않고 null
  it('2027년 2월 29일 (윤년 아님)', () => expect(p('2027년 2월 29일')).toBeNull());
  it('2027-02-29', () => expect(p('2027-02-29')).toBeNull());
  it('11월 31일', () => expect(p('11월 31일')).toBeNull());
  it('11/31', () => expect(p('11/31')).toBeNull());
  it('다음달 31일', () => expect(p('다음달 31일')).toBeNull());
  // 24시 / 밤 12시
  it('24시', () => expect(p('24시')!.date).toEqual(d(2026, 10, 31, 0)));
  it('25시', () => expect(p('25시')).toBeNull());
  it('밤 12시', () => expect(p('밤 12시')!.date).toEqual(d(2026, 10, 31, 0)));
  it('오전 12시', () => expect(p('오전 12시')!.date).toEqual(d(2026, 10, 31, 0)));
  // 연도 단독
  it('2027년', () => {
    const r = p('2027년에 출시');
    expect(r!.date).toEqual(d(2027, 1, 1));
    expect(r!.text).toBe('2027년');
  });
  it('3000년 (범위 밖, 잡지 않음)', () => expect(p('3000년')).toBeNull());
});

describe('띄어쓰기 변형', () => {
  it('다음주화요일', () => expect(p('다음주화요일')!.date).toEqual(d(2026, 11, 3)));
  it('오후3시', () => expect(p('오후3시')!.date).toEqual(d(2026, 10, 30, 15)));
  it('11월5일', () => expect(p('11월5일')!.date).toEqual(d(2026, 11, 5)));
  it('다음 주 화요일', () => expect(p('다음 주 화요일')!.date).toEqual(d(2026, 11, 3)));
  it('내일오후3시반에봐', () => {
    const r = p('내일오후3시반에봐');
    expect(r!.date).toEqual(d(2026, 10, 31, 15, 30));
    expect(r!.text).toBe('내일오후3시반');
  });
  it('3일뒤', () => expect(p('3일뒤')!.date).toEqual(d(2026, 11, 2)));
  it('다음달말', () => expect(p('다음달말')!.date).toEqual(d(2026, 11, 30)));
  it('이번주말까지', () => expect(p('이번주말까지')!.end).toEqual(d(2026, 10, 31, 23, 59)));
  it('2027년1월2일', () => expect(p('2027년1월2일')!.date).toEqual(d(2027, 1, 2)));
});

describe('조사 변형', () => {
  it('내일은', () => expect(p('내일은 안 돼')!.date).toEqual(d(2026, 10, 31)));
  it('모레까지는', () => expect(p('모레까지는 끝낼게')!.end).toEqual(d(2026, 11, 1, 23, 59)));
  it('3시쯤', () => {
    const r = p('오후 3시쯤 갈게');
    expect(r!.date).toEqual(d(2026, 10, 30, 15));
    expect(r!.text).toBe('오후 3시');
  });
  it('3시경', () => expect(p('오후 3시경')!.date).toEqual(d(2026, 10, 30, 15)));
  // 날짜와 시각 사이에 조사가 끼어도 하나로 묶는다
  it('내일은 오후 3시에', () => {
    const r = parseAll('내일은 오후 3시에 시간 돼', { referenceDate: ref });
    expect(r).toHaveLength(1);
    expect(r[0].date).toEqual(d(2026, 10, 31, 15));
  });
  it('토요일쯤 저녁에', () => expect(p('토요일쯤 저녁에')!.date).toEqual(d(2026, 10, 31, 19)));
  it('다음주 화요일이나 오후 3시', () => {
    // "이나"는 묶지 않는다 (다른 선택지일 수 있음)
    expect(parseAll('다음주 화요일이나 오후 3시', { referenceDate: ref })).toHaveLength(2);
  });
  it('모레도 오후 2시', () => expect(p('모레도 오후 2시 괜찮아')!.date).toEqual(d(2026, 11, 1, 14)));
});

describe('한글 월일', () => {
  it('십일월 오일', () => {
    const r = p('십일월 오일에 봐');
    expect(r!.date).toEqual(d(2026, 11, 5));
    expect(r!.text).toBe('십일월 오일');
  });
  it('유월 이십오일', () => expect(p('유월 이십오일')!.date).toEqual(d(2027, 6, 25)));
  it('시월 삼십일일', () => expect(p('시월 삼십일일')!.date).toEqual(d(2026, 10, 31)));
  it('십이월 이십오일', () => expect(p('십이월 이십오일')!.date).toEqual(d(2026, 12, 25)));
  // 오탐 방지: 월 없이 "오일"만 있으면 잡지 않는다
  it('오일 교환 (잡지 않음)', () => expect(p('오일 교환')).toBeNull());
});

describe('연도 상대', () => {
  it('올해 말', () => expect(p('올해 말')!.date).toEqual(d(2026, 12, 31)));
  it('내년 초', () => expect(p('내년 초')!.date).toEqual(d(2027, 1, 1)));
  it('작년', () => {
    const r = p('작년에 갔던 곳');
    expect(r!.date).toEqual(d(2025, 1, 1));
    expect(r!.text).toBe('작년');
  });
  it('재작년', () => expect(p('재작년')!.date).toEqual(d(2024, 1, 1)));
  it('내후년', () => expect(p('내후년')!.date).toEqual(d(2028, 1, 1)));
  // 연도가 정해졌으므로 "지난 월일 → 내년" 규칙을 적용하지 않는다
  it('올해 3월 1일', () => expect(p('올해 3월 1일')!.date).toEqual(d(2026, 3, 1)));
  it('내년 3월 1일', () => expect(p('내년 3월 1일')!.date).toEqual(d(2027, 3, 1)));
  it('작년 12월', () => expect(p('작년 12월')!.date).toEqual(d(2025, 12, 1)));
  it('올해 말까지', () => expect(p('올해 말까지')!.end).toEqual(d(2026, 12, 31, 23, 59)));
});

describe('두 자리 연도', () => {
  // 00~69 → 20xx, 70~99 → 19xx
  it('26년 12월 1일', () => {
    const r = p('26년 12월 1일');
    expect(r!.date).toEqual(d(2026, 12, 1));
    expect(r!.text).toBe('26년 12월 1일');
  });
  // 연도가 없었다면 "지난 월일 → 내년" 규칙으로 2027년이 됐을 날짜
  it('25년 3월 1일', () => expect(p('25년 3월 1일')!.date).toEqual(d(2025, 3, 1)));
  it('99년 1월 1일', () => expect(p('99년 1월 1일')!.date).toEqual(d(1999, 1, 1)));
  it('27.1.2', () => {
    const r = p('27.1.2');
    expect(r!.date).toEqual(d(2027, 1, 2));
    expect(r!.text).toBe('27.1.2');
  });
  it('25-03-01', () => expect(p('25-03-01')!.date).toEqual(d(2025, 3, 1)));
  it('70.5.6', () => expect(p('70.5.6')!.date).toEqual(d(1970, 5, 6)));
  it('26.13.1 (없는 월은 무시)', () => expect(p('26.13.1')).toBeNull());
});

describe('연도 + 월', () => {
  // 연도를 말했으면 그 해. 규칙 13(지난 달 → 내년)·37(과거형 → 작년)은 연도가 없을 때만
  it('2015년 3월에 입사했다', () => {
    const r = p('2015년 3월에 입사했다');
    expect(r!.date).toEqual(d(2015, 3, 1));
    expect(r!.text).toBe('2015년 3월');
    expect(r!.hasTime).toBe(false);
  });
  it('2027년 3월에 출시', () => expect(p('2027년 3월에 출시')!.date).toEqual(d(2027, 3, 1)));
  it('2017년 4월', () => expect(p('2017년 4월')!.date).toEqual(d(2017, 4, 1)));
  it('2025년 12월에 갔어', () => expect(p('2025년 12월에 갔어')!.date).toEqual(d(2025, 12, 1)));
  it('2026년 10월', () => expect(p('2026년 10월')!.date).toEqual(d(2026, 10, 1)));
  // 두 자리 연도는 바로 뒤에 "N월"이 있을 때만 ("26년 동안"은 기간)
  it('25년 3월', () => {
    const r = p('25년 3월');
    expect(r!.date).toEqual(d(2025, 3, 1));
    expect(r!.text).toBe('25년 3월');
  });
  it('26년 동안', () => expect(p('26년 동안')).toBeNull());
  // 없는 달이면 연도만 잡지도 않는다
  it('2015년 32월', () => expect(p('2015년 32월')).toBeNull());
  it('2015년 0월', () => expect(p('2015년 0월')).toBeNull());
  it('2027년 3월 말까지', () => {
    const r = p('2027년 3월 말까지');
    expect(r!.date).toEqual(ref);
    expect(r!.end).toEqual(d(2027, 3, 31, 23, 59));
  });
  it('2027년 3월 초에', () => expect(p('2027년 3월 초에')!.date).toEqual(d(2027, 3, 1)));
  it('2027년 3월 중순', () => expect(p('2027년 3월 중순')!.date).toEqual(d(2027, 3, 15)));
  // 월이 둘이면 한 조각으로 합치지 않고 "A부터 B까지" 구간이 된다 (끝은 "M월까지"와 같이 그 달 말일 23:59, 규칙 38)
  it('2026년 11월부터 2027년 2월까지', () => {
    const r = p('2026년 11월부터 2027년 2월까지');
    expect(r!.date).toEqual(d(2026, 11, 1));
    expect(r!.end).toEqual(d(2027, 2, 28, 23, 59));
    expect(r!.text).toBe('2026년 11월부터 2027년 2월까지');
  });
  it('11월부터 2월까지', () => {
    const r = p('11월부터 2월까지');
    expect(r!.date).toEqual(d(2026, 11, 1));
    expect(r!.end).toEqual(d(2027, 2, 28, 23, 59));
  });
  // "부터" 뒤의 연도는 뒤의 월에 붙는다 (앞의 "5월"이 2028년이 되지 않음)
  it('5월부터 2028년 10월까지', () => {
    const r = p('5월부터 2028년 10월까지');
    expect(r!.date).toEqual(d(2027, 5, 1));
    expect(r!.end).toEqual(d(2028, 10, 31, 23, 59));
    expect(r!.text).toBe('5월부터 2028년 10월까지');
  });
  it('2027년 1월부터 3월까지', () => {
    const r = p('2027년 1월부터 3월까지');
    expect(r!.date).toEqual(d(2027, 1, 1));
    expect(r!.end).toEqual(d(2027, 3, 31, 23, 59));
  });
  // 물결도 "부터~까지"와 같게 끝 달의 말일까지 (규칙 38)
  it('11월~12월', () => {
    const r = p('11월~12월');
    expect(r!.date).toEqual(d(2026, 11, 1));
    expect(r!.end).toEqual(d(2026, 12, 31, 23, 59));
  });
  it('2026년 12월~2027년 2월 공사', () => expect(p('2026년 12월~2027년 2월 공사')!.end).toEqual(d(2027, 2, 28, 23, 59)));
  // 끝에 일이 있으면 그날까지 그대로
  it('11월~12월 5일', () => expect(p('11월~12월 5일')!.end).toEqual(d(2026, 12, 5, 23, 59)));
});

describe('띄어 쓴 지시어 / 이달', () => {
  // "이달"은 표준 표기(붙여 씀). "이 달", "올 해", "지난 해", "내 후년"은 띄어 쓴 변형
  it('이 달 말까지', () => {
    const r = p('이 달 말까지');
    expect(r!.date).toEqual(ref);
    expect(r!.end).toEqual(d(2026, 10, 31, 23, 59));
  });
  it('이 달 초에', () => expect(p('이 달 초에')!.date).toEqual(d(2026, 10, 1)));
  it('이달 중순', () => expect(p('이달 중순')!.date).toEqual(d(2026, 10, 15)));
  it('이달 말까지', () => expect(p('이달 말까지')!.end).toEqual(d(2026, 10, 31, 23, 59)));
  it('올 해 초', () => expect(p('올 해 초')!.date).toEqual(d(2026, 1, 1)));
  it('올 해 말에', () => expect(p('올 해 말에')!.date).toEqual(d(2026, 12, 31)));
  it('지난 해에', () => {
    const r = p('지난 해에');
    expect(r!.date).toEqual(d(2025, 1, 1));
    expect(r!.text).toBe('지난 해');
  });
  it('내 후년', () => expect(p('내 후년')!.date).toEqual(d(2028, 1, 1)));
  // 뒤 글자가 조사·초/말이 아니면 날짜가 아니다 (규칙 10)
  for (const s of ['이 달력 예쁘다', '이 달걀 얼마', '이 달라요', '같이 달리자', '많이 달라졌네', '이번 달력', '올 해변 가자', '지난 해외여행', '지난 해결책']) {
    it(`${s} (날짜 아님)`, () => expect(p(s)).toBeNull());
  }
});

describe('월', () => {
  it('이번달 말', () => expect(p('이번달 말')!.date).toEqual(d(2026, 10, 31)));
  it('다음달 초', () => expect(p('다음달 초')!.date).toEqual(d(2026, 11, 1)));
  it('다음 달 중순', () => expect(p('다음 달 중순')!.date).toEqual(d(2026, 11, 15)));
  it('12월 말', () => expect(p('12월 말')!.date).toEqual(d(2026, 12, 31)));
});

describe('시각', () => {
  it('오전/오후', () => {
    expect(p('오전 10시 30분')!.date).toEqual(d(2026, 10, 31, 10, 30)); // 14:00 기준 지났으니 내일
    expect(p('오후 3시')!.date).toEqual(d(2026, 10, 30, 15));
    expect(p('저녁 7시')!.date).toEqual(d(2026, 10, 30, 19));
    expect(p('새벽 2시')!.date).toEqual(d(2026, 10, 31, 2));
    expect(p('낮 12시')!.date).toEqual(d(2026, 10, 31, 12));
  });
  it('고유어 시', () => {
    expect(p('내일 세 시')!.date).toEqual(d(2026, 10, 31, 15));
    expect(p('내일 오후 두시 반')!.date).toEqual(d(2026, 10, 31, 14, 30));
  });
  it('15:30', () => expect(p('내일 15:30')!.date).toEqual(d(2026, 10, 31, 15, 30)));
  it('오후 12시 (24시가 아니라 정오)', () => expect(p('내일 오후 12시')!.date).toEqual(d(2026, 10, 31, 12)));
  it('오후 12시 30분', () => expect(p('내일 오후 12시 30분')!.date).toEqual(d(2026, 10, 31, 12, 30)));
  it('오전/오후 없는 1~6시는 오후 (규칙 20)', () => {
    expect(p('3시에 보자')!.date).toEqual(d(2026, 10, 30, 15));
    expect(p('내일 2시 반')!.date).toEqual(d(2026, 10, 31, 14, 30));
    expect(p('6시')!.date).toEqual(d(2026, 10, 30, 18));
    expect(p('7시')!.date).toEqual(d(2026, 10, 31, 7)); // 7~11시는 그대로
    expect(p('12시')!.date).toEqual(d(2026, 10, 31, 12));
    expect(p('5시까지 보내줘')!.end).toEqual(d(2026, 10, 30, 17));
    expect(p('내일 3:30')!.date).toEqual(d(2026, 10, 31, 3, 30)); // 24시간 표기는 그대로
  });
  it('밤 1시 (새벽)', () => expect(p('밤 1시')!.date).toEqual(d(2026, 10, 31, 1)));
  it('밤 11시 반', () => expect(p('밤 11시 반')!.date).toEqual(d(2026, 10, 30, 23, 30)));
  it('오후 3:30', () => expect(p('오후 3:30')!.date).toEqual(d(2026, 10, 30, 15, 30)));
  it('오전 9:00', () => expect(p('내일 오전 9:00')!.date).toEqual(d(2026, 10, 31, 9)));
  it('7시30', () => expect(p('내일 7시30')!.date).toEqual(d(2026, 10, 31, 7, 30)));
  it('3시 정각', () => {
    const r = p('3시 정각에');
    expect(r!.date).toEqual(d(2026, 10, 30, 15));
    expect(r!.text).toBe('3시 정각');
  });
  it('3pm', () => expect(p('3pm')!.date).toEqual(d(2026, 10, 30, 15)));
  it('9 AM', () => expect(p('내일 9 AM')!.date).toEqual(d(2026, 10, 31, 9)));
  it('12pm', () => expect(p('내일 12pm')!.date).toEqual(d(2026, 10, 31, 12)));
  it('점심/정오/자정', () => {
    expect(p('모레 점심')!.date).toEqual(d(2026, 11, 1, 12));
    // 규칙 12: 날짜 + 자정 = 그 날의 끝 (다음날 00:00)
    expect(p('내일 자정')!.date).toEqual(d(2026, 11, 1, 0));
  });
  it('자정', () => expect(p('자정')!.date).toEqual(d(2026, 10, 31, 0)));
  it('오늘 자정', () => expect(p('오늘 자정')!.date).toEqual(d(2026, 10, 31, 0)));
  it('내일 24시', () => expect(p('내일 24시')!.date).toEqual(d(2026, 11, 1, 0)));
  it('내일 밤 12시', () => expect(p('내일 밤 12시')!.date).toEqual(d(2026, 11, 1, 0)));
  it('내일 자정까지', () => expect(p('내일 자정까지')!.end).toEqual(d(2026, 11, 1, 0)));
  it('내일 오전 12시', () => expect(p('내일 오전 12시')!.date).toEqual(d(2026, 10, 31, 0)));
});

describe('구간', () => {
  it('이번달 말까지', () => {
    const r = p('이번달 말까지 제출');
    expect(r!.date).toEqual(ref);
    expect(r!.end).toEqual(d(2026, 10, 31, 23, 59));
  });
  it('3일 이내', () => {
    expect(p('3일 이내')!.end).toEqual(d(2026, 11, 2, 23, 59));
  });
  it('11월 1일부터 11월 3일까지', () => {
    const r = p('11월 1일부터 11월 3일까지 휴가');
    expect(r!.date).toEqual(d(2026, 11, 1));
    expect(r!.end).toEqual(d(2026, 11, 3, 23, 59));
    expect(r!.text).toBe('11월 1일부터 11월 3일까지');
  });
});

describe('시 범위 (규칙 16)', () => {
  const range = (s: string) => {
    const r = p(s);
    return [r!.date, r!.end];
  };
  it('3시부터 5시까지', () => expect(range('3시부터 5시까지')).toEqual([d(2026, 10, 30, 15), d(2026, 10, 30, 17)]));
  it('오후 3시부터 5시까지', () =>
    expect(range('오후 3시부터 5시까지')).toEqual([d(2026, 10, 30, 15), d(2026, 10, 30, 17)]));
  it('내일 오후 2시부터 4시 반까지', () =>
    expect(range('내일 오후 2시부터 4시 반까지')).toEqual([d(2026, 10, 31, 14), d(2026, 10, 31, 16, 30)]));
  it('내일 오전 9시부터 6시까지', () =>
    expect(range('내일 오전 9시부터 6시까지')).toEqual([d(2026, 10, 31, 9), d(2026, 10, 31, 18)]));
  it('오후 11시부터 1시까지', () =>
    expect(range('오후 11시부터 1시까지')).toEqual([d(2026, 10, 30, 23), d(2026, 10, 31, 1)]));
  it('오후 3시부터 오전 1시까지', () =>
    expect(range('오후 3시부터 오전 1시까지')).toEqual([d(2026, 10, 30, 15), d(2026, 10, 31, 1)]));
  it('3~5시', () => expect(range('3~5시')).toEqual([d(2026, 10, 30, 15), d(2026, 10, 30, 17)]));
  it('내일 오후 3~5시 회의', () => {
    const r = p('내일 오후 3~5시 회의');
    expect([r!.date, r!.end]).toEqual([d(2026, 10, 31, 15), d(2026, 10, 31, 17)]);
    expect(r!.text).toBe('내일 오후 3~5시');
  });
  it('오후 3시~5시', () => expect(range('오후 3시~5시')).toEqual([d(2026, 10, 30, 15), d(2026, 10, 30, 17)]));
  // 끝에 일만 있으면 시작의 연월을 이어받는다
  it('11월 1일부터 3일까지', () =>
    expect(range('11월 1일부터 3일까지')).toEqual([d(2026, 11, 1), d(2026, 11, 3, 23, 59)]));
  it('11월 1일~3일', () => expect(range('11월 1일~3일')).toEqual([d(2026, 11, 1), d(2026, 11, 3, 23, 59)]));
  it('11월 28일부터 2일까지', () =>
    expect(range('11월 28일부터 2일까지')).toEqual([d(2026, 11, 28), d(2026, 12, 2, 23, 59)]));
  it('11/1~11/3', () => expect(range('11/1~11/3')).toEqual([d(2026, 11, 1), d(2026, 11, 3, 23, 59)]));
  it('15:00~17:00', () => expect(range('15:00~17:00')).toEqual([d(2026, 10, 30, 15), d(2026, 10, 30, 17)]));
});

describe('빠진 표현 메우기', () => {
  it('내일 9시부터 6시까지 (text 잘림 버그)', () => {
    const r = p('내일 9시부터 6시까지 근무');
    expect(r!.text).toBe('내일 9시부터 6시까지');
    expect(r!.end).toEqual(d(2026, 10, 31, 18));
  });
  it('회의는 오후 3시 (index는 공백이 아니라 글자 위치)', () => expect(p('회의는 오후 3시')!.index).toBe(4));
  // 규칙 25: 시간대 단어만 있으면 오전 9시, 오후 15시
  it('내일 오후', () => {
    const r = p('내일 오후에 연락드릴게요');
    expect(r!.date).toEqual(d(2026, 10, 31, 15));
    expect(r!.hasTime).toBe(true);
  });
  it('글피 오전', () => expect(p('글피 오전')!.date).toEqual(d(2026, 11, 2, 9)));
  it('오후에 연락할게', () => expect(p('오후에 연락할게')!.date).toEqual(d(2026, 10, 30, 15)));
  it('내일 오후 3시 (기존 동작 유지)', () => expect(p('내일 오후 3시')!.date).toEqual(d(2026, 10, 31, 15)));
  it('2시부터 4시 (까지 없이)', () => {
    const r = p('2시부터 4시 회의');
    expect([r!.date, r!.end]).toEqual([d(2026, 10, 30, 14), d(2026, 10, 30, 16)]);
    expect(r!.text).toBe('2시부터 4시');
  });
  it('11월 1일부터 3일 (까지 없이)', () =>
    expect(p('11월 1일부터 3일 휴가')!.end).toEqual(d(2026, 11, 3, 23, 59)));
  it('30분쯤 뒤', () => expect(p('30분쯤 뒤')!.date).toEqual(d(2026, 10, 30, 14, 30)));
  it('한 시간 정도 후', () => expect(p('한 시간 정도 후')!.date).toEqual(d(2026, 10, 30, 15)));
  it('2주 뒤 월요일', () => {
    const r = p('2주 뒤 월요일');
    expect(r!.date).toEqual(d(2026, 11, 9));
    expect(r!.text).toBe('2주 뒤 월요일');
  });
  it('3주 후 금요일 오후 2시', () => expect(p('3주 후 금요일 오후 2시')!.date).toEqual(d(2026, 11, 20, 14)));
  it('2027-01-01T09:00', () => expect(p('2027-01-01T09:00')!.date).toEqual(d(2027, 1, 1, 9)));
  it('2027-01-01 09:30', () => expect(p('2027-01-01 09:30')!.date).toEqual(d(2027, 1, 1, 9, 30)));
  it('내일 이 시간', () => {
    const r = p('내일 이 시간에 다시 봐요');
    expect(r!.date).toEqual(d(2026, 10, 31, 14));
    expect(r!.hasTime).toBe(true);
  });
  it('다음 주 이 시간', () => expect(p('다음 주 이 시간')!.date).toEqual(d(2026, 11, 6, 14)));
  it('조금 이따 (잡지 않음)', () => expect(p('조금 이따 갈게')).toBeNull());
  it('같이 시간 내자 (잡지 않음)', () => expect(p('같이 시간 내자')).toBeNull());
  it('이 시간대엔 막혀 (잡지 않음)', () => expect(p('이 시간대엔 막혀')).toBeNull());
  it('오전반 수업 (잡지 않음)', () => expect(p('오전반 수업')).toBeNull());
  it('오후 반차 (잡지 않음)', () => expect(p('오후 반차 쓸게')).toBeNull());
  it('오전오후 나눠서 (잡지 않음)', () => expect(p('오전오후 나눠서')).toBeNull());
  it('나중에 (잡지 않음)', () => expect(p('나중에 얘기하자')).toBeNull());
});

describe('반복 일정 (규칙 27)', () => {
  // date = 기준 시각 이후 첫 발생, recurrence.rrule = RFC 5545 RRULE
  const rec = (s: string) => {
    const r = p(s);
    return { date: r?.date, rrule: r?.recurrence?.rrule, text: r?.text };
  };
  it('매일 아침 8시', () => expect(rec('매일 아침 8시')).toMatchObject({ date: d(2026, 10, 31, 8), rrule: 'FREQ=DAILY' }));
  it('매일 오후 6시', () => expect(rec('매일 오후 6시')).toMatchObject({ date: d(2026, 10, 30, 18), rrule: 'FREQ=DAILY' }));
  it('매주 월요일 오전 9시 회의', () =>
    expect(rec('매주 월요일 오전 9시 회의')).toEqual({
      date: d(2026, 11, 2, 9),
      rrule: 'FREQ=WEEKLY;BYDAY=MO',
      text: '매주 월요일 오전 9시',
    }));
  it('월요일마다', () => expect(rec('월요일마다')).toMatchObject({ date: d(2026, 11, 2), rrule: 'FREQ=WEEKLY;BYDAY=MO' }));
  it('매주 월수금 7시', () =>
    expect(rec('매주 월수금 7시')).toMatchObject({ date: d(2026, 11, 2, 7), rrule: 'FREQ=WEEKLY;BYDAY=MO,WE,FR' }));
  it('매주 화, 목 저녁 8시', () =>
    expect(rec('매주 화, 목 저녁 8시')).toMatchObject({ date: d(2026, 11, 3, 20), rrule: 'FREQ=WEEKLY;BYDAY=TU,TH' }));
  it('매주 월~금 오전 9시', () =>
    expect(rec('매주 월~금 오전 9시')).toMatchObject({ date: d(2026, 11, 2, 9), rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR' }));
  it('매주 금~일', () => expect(rec('매주 금~일')).toMatchObject({ date: d(2026, 10, 30), rrule: 'FREQ=WEEKLY;BYDAY=FR,SA,SU' }));
  it('매주 일요일 일정 공유 (일정의 "일"은 요일 아님)', () =>
    expect(rec('매주 일요일 일정 공유')).toMatchObject({ rrule: 'FREQ=WEEKLY;BYDAY=SU', text: '매주 일요일' }));
  it('격주 금요일', () =>
    expect(rec('격주 금요일')).toMatchObject({ date: d(2026, 10, 30), rrule: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=FR' }));
  it('2주마다 수요일', () =>
    expect(rec('2주마다 수요일')).toMatchObject({ date: d(2026, 11, 4), rrule: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=WE' }));
  it('평일마다 오전 10시', () =>
    expect(rec('평일마다 오전 10시')).toMatchObject({ date: d(2026, 11, 2, 10), rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR' }));
  it('주말마다', () => expect(rec('주말마다')).toMatchObject({ date: d(2026, 10, 31), rrule: 'FREQ=WEEKLY;BYDAY=SA,SU' }));
  it('매달 15일', () => expect(rec('매달 15일')).toMatchObject({ date: d(2026, 11, 15), rrule: 'FREQ=MONTHLY;BYMONTHDAY=15' }));
  it('매월 말일', () => expect(rec('매월 말일')).toMatchObject({ date: d(2026, 10, 31), rrule: 'FREQ=MONTHLY;BYMONTHDAY=-1' }));
  it('매달 마지막 주 금요일', () =>
    expect(rec('매달 마지막 주 금요일')).toMatchObject({ date: d(2026, 10, 30), rrule: 'FREQ=MONTHLY;BYDAY=-1FR' }));
  it('매달 첫째 주 월요일', () =>
    expect(rec('매달 첫째 주 월요일')).toMatchObject({ date: d(2026, 11, 2), rrule: 'FREQ=MONTHLY;BYDAY=1MO' }));
  it('매년 3월 1일', () =>
    expect(rec('매년 3월 1일')).toMatchObject({ date: d(2027, 3, 1), rrule: 'FREQ=YEARLY;BYMONTH=3;BYMONTHDAY=1' }));
  it('2시간마다', () => expect(rec('2시간마다')).toMatchObject({ date: d(2026, 10, 30, 16), rrule: 'FREQ=HOURLY;INTERVAL=2' }));
  it('매주 회의 (요일 없음 → 오늘부터 매주)', () =>
    expect(rec('매주 회의')).toMatchObject({ date: d(2026, 10, 30), rrule: 'FREQ=WEEKLY' }));
  it('반복이 아니면 recurrence 없음', () => expect(p('다음주 월요일')!.recurrence).toBeUndefined());
  it('구조화된 값', () =>
    expect(p('매주 월수금 7시')!.recurrence).toEqual({
      freq: 'WEEKLY',
      interval: 1,
      byWeekday: [1, 3, 5],
      rrule: 'FREQ=WEEKLY;BYDAY=MO,WE,FR',
    }));
});

describe('주기만 있는 반복 (규칙 27, 이슈 #1)', () => {
  const rec = (s: string) => {
    const r = p(s);
    return r && { date: r.date, hasTime: r.hasTime, rrule: r.recurrence?.rrule, text: r.text };
  };
  // 요일·날짜가 없으면 오늘(시각이 지났으면 내일)부터. 요일·날짜는 RRULE에 넣지 않고 DTSTART(date)를 따른다
  it('매주', () => expect(rec('매주')).toEqual({ date: d(2026, 10, 30), hasTime: false, rrule: 'FREQ=WEEKLY', text: '매주' }));
  it('격주', () => expect(rec('격주')).toMatchObject({ date: d(2026, 10, 30), rrule: 'FREQ=WEEKLY;INTERVAL=2' }));
  it('매월', () => expect(rec('매월')).toMatchObject({ date: d(2026, 10, 30), rrule: 'FREQ=MONTHLY' }));
  it('매달', () => expect(rec('매달')).toMatchObject({ date: d(2026, 10, 30), rrule: 'FREQ=MONTHLY' }));
  it('매년', () => expect(rec('매년')).toMatchObject({ date: d(2026, 10, 30), rrule: 'FREQ=YEARLY' }));
  it('해마다', () => expect(rec('해마다')).toMatchObject({ rrule: 'FREQ=YEARLY' }));
  it('2개월마다', () => expect(rec('2개월마다')).toMatchObject({ date: d(2026, 10, 30), rrule: 'FREQ=MONTHLY;INTERVAL=2' }));
  it('두 달마다', () => expect(rec('두 달마다')).toMatchObject({ rrule: 'FREQ=MONTHLY;INTERVAL=2' }));
  it('한 달마다', () => expect(rec('한 달마다')).toMatchObject({ rrule: 'FREQ=MONTHLY' }));
  it('3년마다', () => expect(rec('3년마다')).toMatchObject({ rrule: 'FREQ=YEARLY;INTERVAL=3' }));
  it('일주일마다', () => expect(rec('일주일마다')).toMatchObject({ date: d(2026, 10, 30), rrule: 'FREQ=WEEKLY' }));
  it('2주마다', () => expect(rec('2주마다')).toMatchObject({ rrule: 'FREQ=WEEKLY;INTERVAL=2' }));
  it('일주일마다 정기회의를 엽시다', () =>
    expect(rec('일주일마다 정기회의를 엽시다')).toMatchObject({ date: d(2026, 10, 30), rrule: 'FREQ=WEEKLY', text: '일주일마다' }));
  it('격주로 만나자', () => expect(rec('격주로 만나자')).toMatchObject({ rrule: 'FREQ=WEEKLY;INTERVAL=2', text: '격주' }));
  // "N일마다"는 N일 간격 ("3일"이라는 날짜가 아님)
  it('3일마다', () => expect(rec('3일마다')).toMatchObject({ date: d(2026, 10, 30), rrule: 'FREQ=DAILY;INTERVAL=3', text: '3일마다' }));
  it('14일마다 정산', () => expect(rec('14일마다 정산')).toMatchObject({ rrule: 'FREQ=DAILY;INTERVAL=14' }));
  it('이틀마다', () => expect(rec('이틀마다')).toMatchObject({ rrule: 'FREQ=DAILY;INTERVAL=2' }));
  // 시각이 있으면 지난 시각은 건너뛴다
  it('매주 오후 3시', () =>
    expect(rec('매주 오후 3시')).toMatchObject({ date: d(2026, 10, 30, 15), hasTime: true, rrule: 'FREQ=WEEKLY' }));
  it('매달 오전 9시', () => expect(rec('매달 오전 9시')).toMatchObject({ date: d(2026, 10, 31, 9), rrule: 'FREQ=MONTHLY' }));
  // "N개월마다", "일주일마다" 뒤에 날짜·요일이 오면 그 날짜·요일로 반복
  it('2개월마다 1일', () =>
    expect(rec('2개월마다 1일')).toMatchObject({ date: d(2026, 11, 1), rrule: 'FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=1' }));
  it('달마다 14일', () => expect(rec('달마다 14일')).toMatchObject({ date: d(2026, 11, 14), rrule: 'FREQ=MONTHLY;BYMONTHDAY=14' }));
  it('한달마다 14일', () => expect(rec('한달마다 14일')).toMatchObject({ rrule: 'FREQ=MONTHLY;BYMONTHDAY=14' }));
  it('매달 14일마다', () => expect(rec('매달 14일마다')).toMatchObject({ date: d(2026, 11, 14), rrule: 'FREQ=MONTHLY;BYMONTHDAY=14' }));
  it('일주일마다 월요일', () => expect(rec('일주일마다 월요일')).toMatchObject({ date: d(2026, 11, 2), rrule: 'FREQ=WEEKLY;BYDAY=MO' }));
  it('2년마다 3월 1일', () =>
    expect(rec('2년마다 3월 1일')).toMatchObject({ date: d(2027, 3, 1), rrule: 'FREQ=YEARLY;INTERVAL=2;BYMONTH=3;BYMONTHDAY=1' }));
  // 매주 + 며칠은 앞뒤가 안 맞는다. 하루짜리 날짜로 바꿔 내지 않고 null
  it('매주 14일 공과금 납부', () => expect(p('매주 14일 공과금 납부')).toBeNull());
  it('매주 14일', () => expect(p('매주 14일')).toBeNull());
  it('일주일마다 3일', () => expect(p('일주일마다 3일')).toBeNull());
  // "매달다"는 반복이 아님
  it('줄에 매달려 있어', () => expect(p('줄에 매달려 있어')).toBeNull());
  it('간판을 매달았다', () => expect(p('간판을 매달았다')).toBeNull());
});

describe('반복 일정의 시작·끝 (규칙 34)', () => {
  const rec = (s: string) => {
    const r = p(s);
    return { date: r?.date, end: r?.end, rrule: r?.recurrence?.rrule, text: r?.text };
  };
  // 끝: "~까지" 마감이 앞이나 뒤에 붙으면 UNTIL
  it('다음달까지 매주 월요일 9시', () =>
    expect(rec('다음달까지 매주 월요일 9시')).toEqual({
      date: d(2026, 11, 2, 9),
      end: undefined,
      rrule: 'FREQ=WEEKLY;BYDAY=MO;UNTIL=20261130T235900',
      text: '다음달까지 매주 월요일 9시',
    }));
  it('매주 월요일 9시 12월 20일까지', () =>
    expect(rec('매주 월요일 9시 12월 20일까지')).toMatchObject({
      date: d(2026, 11, 2, 9),
      rrule: 'FREQ=WEEKLY;BYDAY=MO;UNTIL=20261220T235900',
      text: '매주 월요일 9시 12월 20일까지',
    }));
  it('12월 말까지 매일 아침 8시', () =>
    expect(rec('12월 말까지 매일 아침 8시')).toMatchObject({
      date: d(2026, 10, 31, 8),
      rrule: 'FREQ=DAILY;UNTIL=20261231T235900',
    }));
  // 시각이 없으면 UNTIL도 날짜만 (DTSTART가 DATE일 때 RFC 5545가 요구하는 형식)
  it('이번달까지 매일', () => expect(rec('이번달까지 매일')).toMatchObject({ rrule: 'FREQ=DAILY;UNTIL=20261031' }));
  // 시작: "A부터"가 앞에 붙으면 A 이후 첫 발생
  it('다다음주부터 매주 월요일', () =>
    expect(rec('다다음주부터 매주 월요일')).toMatchObject({
      date: d(2026, 11, 9),
      rrule: 'FREQ=WEEKLY;BYDAY=MO',
      text: '다다음주부터 매주 월요일',
    }));
  it('11월 1일부터 12월 31일까지 매주 토요일', () =>
    expect(rec('11월 1일부터 12월 31일까지 매주 토요일')).toMatchObject({
      date: d(2026, 11, 7),
      rrule: 'FREQ=WEEKLY;BYDAY=SA;UNTIL=20261231',
      text: '11월 1일부터 12월 31일까지 매주 토요일',
    }));
  // 기간: 시작일(없으면 오늘)부터 그 기간의 마지막 날까지
  it('10주 동안 매주 월요일', () =>
    expect(rec('10주 동안 매주 월요일')).toMatchObject({ date: d(2026, 11, 2), rrule: 'FREQ=WEEKLY;BYDAY=MO;UNTIL=20270107' }));
  it('3달 동안 매주 화요일 저녁 7시', () =>
    expect(rec('3달 동안 매주 화요일 저녁 7시')).toMatchObject({
      date: d(2026, 11, 3, 19),
      rrule: 'FREQ=WEEKLY;BYDAY=TU;UNTIL=20270129T235900',
    }));
  // 횟수: "총 N번", "N회 반복"처럼 전체 횟수인 게 분명할 때만
  it('매주 월요일 10번 반복', () =>
    expect(rec('매주 월요일 10번 반복')).toMatchObject({ rrule: 'FREQ=WEEKLY;BYDAY=MO;COUNT=10', text: '매주 월요일 10번 반복' }));
  it('매주 수요일 오후 2시, 총 8회', () =>
    expect(rec('매주 수요일 오후 2시, 총 8회')).toMatchObject({
      date: d(2026, 11, 4, 14),
      rrule: 'FREQ=WEEKLY;BYDAY=WE;COUNT=8',
      text: '매주 수요일 오후 2시, 총 8회',
    }));
  it('격주 금요일 열 번', () => expect(rec('격주 금요일 열 번')).toMatchObject({ rrule: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=FR' }));
  it('매일 3번 약 먹기 (하루 횟수, COUNT 아님)', () =>
    expect(rec('매일 3번 약 먹기')).toMatchObject({ rrule: 'FREQ=DAILY', text: '매일' }));
  // 시간 범위: end는 첫 회차의 끝
  it('매주 화목 오후 3~5시', () =>
    expect(rec('매주 화목 오후 3~5시')).toMatchObject({
      date: d(2026, 11, 3, 15),
      end: d(2026, 11, 3, 17),
      rrule: 'FREQ=WEEKLY;BYDAY=TU,TH',
    }));
  it('다음달까지 매주 화목 3시부터 5시까지', () =>
    expect(rec('다음달까지 매주 화목 3시부터 5시까지')).toMatchObject({
      date: d(2026, 11, 3, 15),
      end: d(2026, 11, 3, 17),
      rrule: 'FREQ=WEEKLY;BYDAY=TU,TH;UNTIL=20261130T235900',
    }));
  it('다음주부터 10주 동안 매주 월요일', () =>
    expect(rec('다음주부터 10주 동안 매주 월요일')).toMatchObject({
      date: d(2026, 11, 2),
      rrule: 'FREQ=WEEKLY;BYDAY=MO;UNTIL=20270110',
    }));
  it('매달 15일 오전 10시 내년 3월 말까지', () =>
    expect(rec('매달 15일 오전 10시 내년 3월 말까지')).toMatchObject({
      date: d(2026, 11, 15, 10),
      rrule: 'FREQ=MONTHLY;BYMONTHDAY=15;UNTIL=20270331T235900',
    }));
  // 시각만 있는 마감은 그날의 끝이라 반복의 끝으로 보지 않는다
  it('5시까지 매일 보고', () =>
    expect(parseAll('5시까지 매일 보고', { referenceDate: ref }).map((r) => r.recurrence?.rrule)).toEqual([
      undefined,
      'FREQ=DAILY',
    ]));
  // 마감이 첫 발생보다 앞이면 묶지 않는다
  it('어제까지 매주 월요일 (지난 마감은 별개)', () => {
    const rs = parseAll('어제까지 매주 월요일', { referenceDate: ref });
    expect(rs.map((r) => r.recurrence?.rrule)).toEqual([undefined, 'FREQ=WEEKLY;BYDAY=MO']);
  });
  // "M월까지"의 UNTIL도 그 달 말일 (규칙 38)
  it('매주 월요일 12월까지', () => {
    const r = p('매주 월요일 12월까지')!.recurrence!;
    expect(r.until).toEqual(d(2026, 12, 31, 23, 59));
    // 시각이 없으면 UNTIL은 날짜만 (규칙 34)
    expect(r.rrule).toBe('FREQ=WEEKLY;BYDAY=MO;UNTIL=20261231');
  });
  it('구조화된 값', () =>
    expect(p('다음달까지 매주 월요일 9시')!.recurrence).toEqual({
      freq: 'WEEKLY',
      interval: 1,
      byWeekday: [1],
      until: d(2026, 11, 30, 23, 59),
      rrule: 'FREQ=WEEKLY;BYDAY=MO;UNTIL=20261130T235900',
    }));
  it('timezone을 주면 until도 실제 시점으로', () => {
    const r = parse('다음달까지 매일 9시', { referenceDate: new Date(Date.UTC(2026, 9, 30, 5)), timezone: 'Asia/Seoul' });
    expect(r!.recurrence!.until).toEqual(new Date(Date.UTC(2026, 10, 30, 14, 59)));
    expect(r!.recurrence!.rrule).toBe('FREQ=DAILY;UNTIL=20261130T235900');
  });
});

describe('공휴일·기념일·명절 (규칙 29)', () => {
  it('크리스마스', () => expect(p('크리스마스에 뭐 해?')!.date).toEqual(d(2026, 12, 25)));
  it('크리스마스 이브 저녁 7시', () => expect(p('크리스마스 이브 저녁 7시')!.date).toEqual(d(2026, 12, 24, 19)));
  it('빼빼로데이', () => expect(p('빼빼로데이')!.date).toEqual(d(2026, 11, 11)));
  it('한글날 (지났으면 내년)', () => expect(p('한글날')!.date).toEqual(d(2027, 10, 9)));
  it('광복절 전날', () => expect(p('광복절 전날')!.date).toEqual(d(2027, 8, 14)));
  it('크리스마스까지', () => expect(p('크리스마스까지')!.end).toEqual(d(2026, 12, 25, 23, 59)));
  // 음력 명절: 한국천문연구원 자료가 있는 2025~2028년만
  it('설날', () => expect(p('설날')!.date).toEqual(d(2027, 2, 7)));
  it('구정', () => expect(p('구정 때 내려가')!.date).toEqual(d(2027, 2, 7)));
  it('설 연휴', () => {
    const r = p('설 연휴에 여행 가자');
    expect([r!.date, r!.end]).toEqual([d(2027, 2, 6), d(2027, 2, 8, 23, 59)]);
    expect(r!.text).toBe('설 연휴');
  });
  it('추석 (올해 것은 지났으므로 내년)', () => expect(p('추석')!.date).toEqual(d(2027, 9, 15)));
  it('추석 전날', () => expect(p('추석 전날')!.date).toEqual(d(2027, 9, 14)));
  it('한가위 다음날', () => expect(p('한가위 다음날')!.date).toEqual(d(2027, 9, 16)));
  it('부처님 오신 날', () => expect(p('부처님 오신 날')!.date).toEqual(d(2027, 5, 13)));
  it('2028년 설날', () => expect(p('2028년 설날')!.date).toEqual(d(2028, 1, 27)));
  it('내년 추석', () => expect(p('내년 추석')!.date).toEqual(d(2027, 9, 15)));
  it('올해 추석 (지났어도 올해)', () => expect(p('올해 추석')!.date).toEqual(d(2026, 9, 25)));
  it('2030년 설날 (공식 자료 없음 → null)', () => expect(p('2030년 설날')).toBeNull());
  it('설명해줘 (잡지 않음)', () => expect(p('설명해줘')).toBeNull());
  it('설거지 (잡지 않음)', () => expect(p('설거지 내가 할게')).toBeNull());
});

describe('퍼즈 테스트가 찾은 버그', () => {
  it('어제까지 (지난 마감은 그 시점)', () => {
    const r = p('어제까지 냈어야 했는데');
    expect(r!.date).toEqual(d(2026, 10, 29, 23, 59));
    expect(r!.end).toEqual(d(2026, 10, 29, 23, 59));
  });
  it('0일간 (기간 아님)', () => expect(p('오늘부터 0일간')!.end).toBeUndefined());
  it('추석 ~ 11월 (거꾸로 된 구간은 합치지 않음)', () =>
    expect(parseAll('추석 ~ 11월', { referenceDate: ref })).toHaveLength(2));
  it('2028년후 (2028년 뒤로 읽지 않음)', () => expect(p('2028년후')!.date.getFullYear()).toBe(2028));
  it('3년 후', () => expect(p('3년 후')!.date).toEqual(d(2029, 10, 30)));
  it('302028년 뒤 (Invalid Date 대신 null)', () => expect(p('302028년 뒤')).toBeNull());
});

describe('업무용 한자어 (규칙 33)', () => {
  // 주
  // 한자어를 무시하고 요일만 잡으면 틀리게 나오는 문장으로 검증한다
  it('차주 금요일 (요일만 잡으면 오늘)', () => expect(p('차주 금요일')!.date).toEqual(d(2026, 11, 6)));
  it('금주 월요일 (이미 지난 이번 주 월요일)', () => expect(p('금주 월요일')!.date).toEqual(d(2026, 10, 26)));
  it('전주 수요일', () => expect(p('전주 수요일')!.date).toEqual(d(2026, 10, 21)));
  it('익주 금요일', () => expect(p('익주 금요일')!.date).toEqual(d(2026, 11, 6)));
  it('차주 중으로 회신', () => {
    const r = p('차주 중으로 회신 부탁드립니다');
    expect(r!.end).toEqual(d(2026, 11, 8, 23, 59));
    expect(r!.text).toBe('차주 중으로');
  });
  it('금주 내로 제출', () => expect(p('금주 내로 제출')!.end).toEqual(d(2026, 11, 1, 23, 59)));
  it('차주에 회의', () => expect(p('차주에 회의 일정 공유드립니다')!.date).toEqual(d(2026, 11, 2)));
  // 일·월·년
  it('금일 오전 10시 (지났어도 오늘)', () => expect(p('금일 오전 10시')!.date).toEqual(d(2026, 10, 30, 10)));
  it('명일 오후 3시', () => expect(p('명일 오후 3시')!.date).toEqual(d(2026, 10, 31, 15)));
  it('익일 배송', () => expect(p('익일 배송')!.date).toEqual(d(2026, 10, 31)));
  it('작일', () => expect(p('작일 보내드린 자료')!.date).toEqual(d(2026, 10, 29)));
  it('익월 초', () => expect(p('익월 초')!.date).toEqual(d(2026, 11, 1)));
  it('금월 말까지', () => expect(p('금월 말까지')!.end).toEqual(d(2026, 10, 31, 23, 59)));
  it('전월', () => expect(p('전월 실적')!.date).toEqual(d(2026, 9, 1)));
  it('익년 12월', () => expect(p('익년 12월')!.date).toEqual(d(2027, 12, 1)));
  // 다른 뜻 (잡지 않음)
  it('금주 결심했어 (禁酒)', () => expect(p('금주 결심했어')).toBeNull());
  it('금주에 성공했어 (禁酒)', () => expect(p('금주에 성공했어')).toBeNull());
  it('금주 중이야 (禁酒)', () => expect(p('금주 중이야')).toBeNull());
  it('전주 여행 (도시)', () => expect(p('전주 여행 가자')).toBeNull());
  it('전주에 갔다 (도시일 수도)', () => expect(p('전주에 갔다')).toBeNull());
  it('차주에게 연락 (車主)', () => expect(p('차주에게 연락했어요')).toBeNull());
  it('전월세 계약', () => expect(p('전월세 계약')).toBeNull());
});

describe('음력 날짜 (규칙 32)', () => {
  // 음력 2026년 3월 1일 = 양력 4/17 → 3/3 = 4/19 (지났음) → 음력 2027년 3/3 = 2027-04-09
  it('음력 3월 3일', () => {
    const r = p('음력 3월 3일 할머니 생신');
    expect(r!.date).toEqual(d(2027, 4, 9));
    expect(r!.text).toBe('음력 3월 3일');
  });
  it('음력 10월 15일', () => expect(p('음력 10월 15일')!.date).toEqual(d(2026, 11, 23)));
  it('음력 12월 1일 (양력으로는 다음 해 1월)', () => expect(p('음력 12월 1일')!.date).toEqual(d(2027, 1, 8)));
  it('음력 9월 9일 오후 3시', () => expect(p('음력 9월 9일 오후 3시')!.date).toEqual(d(2027, 10, 8, 15)));
  it('2028년 음력 윤5월 1일', () => expect(p('2028년 음력 윤5월 1일')!.date).toEqual(d(2028, 6, 23)));
  it('음력 윤5월 1일 (윤5월이 있는 해까지)', () => expect(p('음력 윤5월 1일')!.date).toEqual(d(2028, 6, 23)));
  it('음력 2월 30일 (30일이 있는 해의 것)', () => expect(p('음력 2월 30일')!.date).toEqual(d(2027, 4, 6)));
  it('2029년 음력 1월 1일 (자료 없음 → null)', () => expect(p('2029년 음력 1월 1일')).toBeNull());
  it('음력 생일 (날짜 없음)', () => expect(p('음력 생일')).toBeNull());
});

describe('모호성 정보 (규칙 31)', () => {
  it('3시에 보자 → 15시, 후보 새벽 3시', () => {
    const r = p('3시에 보자');
    expect(r!.date).toEqual(d(2026, 10, 30, 15));
    expect(r!.ambiguity).toEqual({ reason: 'meridiem', alternatives: [d(2026, 10, 31, 3)] });
  });
  it('내일 7시 → 7시, 후보 19시', () =>
    expect(p('내일 7시')!.ambiguity).toEqual({ reason: 'meridiem', alternatives: [d(2026, 10, 31, 19)] }));
  it('12시 → 정오, 후보 자정', () =>
    expect(p('12시')!.ambiguity).toEqual({ reason: 'meridiem', alternatives: [d(2026, 10, 31, 0)] }));
  it('5시까지 → 마감의 후보', () =>
    expect(p('5시까지 보내줘')!.ambiguity).toEqual({ reason: 'meridiem', alternatives: [d(2026, 10, 31, 5)] }));
  it('오후 3시 (모호하지 않음)', () => expect(p('오후 3시')!.ambiguity).toBeUndefined());
  it('15:30 (모호하지 않음)', () => expect(p('15:30')!.ambiguity).toBeUndefined());
  it('다음주 화요일 오후 3시 (모호하지 않음)', () => expect(p('다음주 화요일 오후 3시')!.ambiguity).toBeUndefined());
  it('다음 토요일 → 내일, 후보 다음 주 토요일', () => {
    const r = p('다음 토요일');
    expect(r!.date).toEqual(d(2026, 10, 31));
    expect(r!.ambiguity).toEqual({ reason: 'next-weekday', alternatives: [d(2026, 11, 7)] });
  });
  it('다음 금요일 (두 해석이 같으면 모호하지 않음)', () => expect(p('다음 금요일')!.ambiguity).toBeUndefined());
  it('내일 저녁 → 관례 시각', () =>
    expect(p('내일 저녁')!.ambiguity).toEqual({ reason: 'approximate-time', alternatives: [] }));
  it('timezone에서도 후보가 실제 시점으로 바뀐다', () => {
    const r = parse('3시에 보자', { referenceDate: new Date(Date.UTC(2026, 9, 30, 5)), timezone: 'Asia/Seoul' });
    expect(r!.ambiguity!.alternatives).toEqual([new Date(Date.UTC(2026, 9, 30, 18))]);
  });
});

describe('timezone 옵션', () => {
  // 기준 시각 ref = 2026-10-30 05:00 UTC = 서울 14:00 = 뉴욕 01:00 (EDT, 11/1에 EST로 바뀜)
  // 결과는 기계 시간대와 무관한 실제 시점이어야 한다 (서버가 UTC여도 같은 답)
  const utc = (y: number, m: number, day: number, h = 0, min = 0) => new Date(Date.UTC(y, m - 1, day, h, min));
  // 파일 상단의 ref는 기계 로컬 14:00이라, 여기서는 기계와 무관한 실제 시점으로 고정한다
  const at = utc(2026, 10, 30, 5);
  const tz = (s: string, timezone: string) => parse(s, { referenceDate: at, timezone });

  it('오후 3시 (Asia/Seoul)', () => expect(tz('오후 3시', 'Asia/Seoul')!.date).toEqual(utc(2026, 10, 30, 6)));
  it('다음주 화요일 오후 3시 (Asia/Seoul)', () =>
    expect(tz('다음주 화요일 오후 3시', 'Asia/Seoul')!.date).toEqual(utc(2026, 11, 3, 6)));
  it('오후 3시 (UTC)', () => expect(tz('오후 3시', 'UTC')!.date).toEqual(utc(2026, 10, 30, 15)));
  it('내일 (UTC)', () => expect(tz('내일', 'UTC')!.date).toEqual(utc(2026, 10, 31)));
  it('오후 3시 (America/New_York)', () => expect(tz('오후 3시', 'America/New_York')!.date).toEqual(utc(2026, 10, 30, 19)));
  // 서머타임이 끝난 뒤(EST, UTC-5)의 날짜
  it('다음주 월요일 (America/New_York)', () =>
    expect(tz('다음주 월요일', 'America/New_York')!.date).toEqual(utc(2026, 11, 2, 5)));
  it('이번 주 안에 (America/New_York)', () => {
    const r = tz('이번 주 안에', 'America/New_York');
    expect(r!.date).toEqual(at);
    expect(r!.end).toEqual(utc(2026, 11, 2, 4, 59));
  });
  it('오늘부터 3일간 (Asia/Seoul)', () => {
    const r = tz('오늘부터 3일간', 'Asia/Seoul');
    expect([r!.date, r!.end]).toEqual([utc(2026, 10, 29, 15), utc(2026, 11, 1, 14, 59)]);
  });
  it('없는 시간대는 RangeError', () => expect(() => tz('내일', 'Mars/Olympus')).toThrow(RangeError));
});

describe('문장 속', () => {
  it('문장 중간', () => {
    const r = p('그럼 다음주 수요일 저녁 7시에 강남에서 볼까?');
    expect(r!.date).toEqual(d(2026, 11, 4, 19));
    expect(r!.text).toBe('다음주 수요일 저녁 7시');
    expect(r!.index).toBe(3);
  });
  it('여러 개', () => {
    const rs = parseAll('내일 10시 아니면 모레 2시', { referenceDate: ref });
    expect(rs).toHaveLength(2);
    expect(rs[0].date).toEqual(d(2026, 10, 31, 10));
    expect(rs[1].date).toEqual(d(2026, 11, 1, 14));
  });
  it('없으면 null', () => {
    expect(p('안녕하세요')).toBeNull();
    expect(p('일단 해보자')).toBeNull();
  });
});

describe('과거형 문장 (규칙 37)', () => {
  const past = (s: string) => {
    const r = p(s);
    return r && { date: r.date, tense: r.tense };
  };
  const on = (y: number, m: number, day: number, h = 0, min = 0) => ({ date: d(y, m, day, h, min), tense: 'past' });
  const future = (y: number, m: number, day: number, h = 0, min = 0) => ({ date: d(y, m, day, h, min), tense: undefined });

  // 시각만: 아직 안 온 시각이면 어제 (규칙 4의 반대 방향)
  it('새벽 3시에 깨서 못 잤어', () => expect(past('새벽 3시에 깨서 못 잤어')).toEqual(on(2026, 10, 30, 3)));
  it('3시에 회의했어', () => {
    expect(past('3시에 회의했어')).toEqual(on(2026, 10, 29, 15));
    expect(p('3시에 회의했어')!.ambiguity).toEqual({ reason: 'meridiem', alternatives: [d(2026, 10, 30, 3)] });
  });
  it('1시에 점심 먹었어', () => expect(past('1시에 점심 먹었어')).toEqual(on(2026, 10, 30, 13)));
  it('9시에 출근했어', () => expect(past('9시에 출근했어')).toEqual(on(2026, 10, 30, 9)));
  it('저녁 7시에 만났어', () => expect(past('저녁 7시에 만났어')).toEqual(on(2026, 10, 29, 19)));
  it('아침에 커피 마셨어', () => expect(past('아침에 커피 마셨어')).toEqual(on(2026, 10, 30, 8)));
  it('3시에 일어났어', () => expect(past('3시에 일어났어')).toEqual(on(2026, 10, 29, 15)));
  it('2시에 도착했습니다', () => expect(past('2시에 도착했습니다')).toEqual(on(2026, 10, 30, 14)));
  it('5시에 끝났는데 ㅠㅠ', () => expect(past('5시에 끝났는데 ㅠㅠ')).toEqual(on(2026, 10, 29, 17)));
  it('3시에 혼자 갔어', () => expect(past('3시에 혼자 갔어')).toEqual(on(2026, 10, 29, 15)));
  it('3시에 만났어?', () => expect(past('3시에 만났어?')).toEqual(on(2026, 10, 29, 15)));

  // 연도 없는 월일: 아직 안 온 날이면 작년 (규칙 5·13의 반대 방향)
  it('12월 1일에 이사했었어', () => expect(past('12월 1일에 이사했었어')).toEqual(on(2025, 12, 1)));
  it('11월 5일에 갔어', () => expect(past('11월 5일에 갔어')).toEqual(on(2025, 11, 5)));
  it('10월 3일에 갔어', () => expect(past('10월 3일에 갔어')).toEqual(on(2026, 10, 3)));
  it('10월 30일에 갔어 (오늘)', () => expect(past('10월 30일에 갔어')).toEqual(on(2026, 10, 30)));
  it('크리스마스에 만났어', () => expect(past('크리스마스에 만났어')).toEqual(on(2025, 12, 25)));
  it('12월에 다녀왔어', () => expect(past('12월에 다녀왔어')).toEqual(on(2025, 12, 1)));
  it('추석에 고향 갔어', () => expect(past('추석에 고향 갔어')).toEqual(on(2026, 9, 25)));
  it('2월 29일에 갔어 (작년에 없는 날)', () => expect(past('2월 29일에 갔어')).toBeNull());

  // 요일·일 단독: 오늘 포함 가장 가까운 과거 (규칙 3·35의 반대 방향)
  it('월요일에 만났어', () => expect(past('월요일에 만났어')).toEqual(on(2026, 10, 26)));
  it('금요일에 제출했어 (오늘)', () => expect(past('금요일에 제출했어')).toEqual(on(2026, 10, 30)));
  it('금요일 5시에 제출했어 (오늘 5시는 아직)', () => expect(past('금요일 5시에 제출했어')).toEqual(on(2026, 10, 23, 17)));
  it('토요일 저녁에 봤어', () => expect(past('토요일 저녁에 봤어')).toEqual(on(2026, 10, 24, 19)));
  it('주말에 놀았어', () => expect(past('주말에 놀았어')).toEqual(on(2026, 10, 24)));
  it('5일에 갔어', () => expect(past('5일에 갔어')).toEqual(on(2026, 10, 5)));
  it('30일에 갔어 (오늘)', () => expect(past('30일에 갔어')).toEqual(on(2026, 10, 30)));
  it('31일에 갔어 (9월엔 31일이 없음)', () => expect(past('31일에 갔어')).toBeNull());

  // 날짜가 정해진 표현은 그대로, 표시만 붙는다
  it('어제 3시에 만났어', () => expect(past('어제 3시에 만났어')).toEqual(on(2026, 10, 29, 15)));
  it('오늘 아침에 늦잠 잤어', () => expect(past('오늘 아침에 늦잠 잤어')).toEqual(on(2026, 10, 30, 8)));
  it('지난주 금요일에 봤어', () => expect(past('지난주 금요일에 봤어')).toEqual(on(2026, 10, 23)));
  it('2025년 5월 1일에 입사했어', () => expect(past('2025년 5월 1일에 입사했어')).toEqual(on(2025, 5, 1)));

  // 과거형처럼 보여도 미래 일정: 바꾸지 않는다 (규칙 10)
  it('3시에 보자', () => expect(past('3시에 보자')).toEqual(future(2026, 10, 30, 15)));
  it('3시에 만나기로 했어', () => expect(past('3시에 만나기로 했어')).toEqual(future(2026, 10, 30, 15)));
  it('3시에 온다고 했어', () => expect(past('3시에 온다고 했어')).toEqual(future(2026, 10, 30, 15)));
  it('3시에 온댔어', () => expect(past('3시에 온댔어')).toEqual(future(2026, 10, 30, 15)));
  it('3시에 갔다 올게', () => expect(past('3시에 갔다 올게')).toEqual(future(2026, 10, 30, 15)));
  it('3시에 끝났으면 좋겠다', () => expect(past('3시에 끝났으면 좋겠다')).toEqual(future(2026, 10, 30, 15)));
  it('3시로 예약했어', () => expect(past('3시로 예약했어')).toEqual(future(2026, 10, 30, 15)));
  it('월요일로 잡았어', () => expect(past('월요일로 잡았어')).toEqual(future(2026, 11, 2)));
  it('3시에 미팅 잡혔어', () => expect(past('3시에 미팅 잡혔어')).toEqual(future(2026, 10, 30, 15)));
  it('3시에 자려고 했는데', () => expect(past('3시에 자려고 했는데')).toEqual(future(2026, 10, 30, 15)));
  it('금요일에 냈어야 했는데', () => expect(past('금요일에 냈어야 했는데')).toEqual(future(2026, 10, 30)));
  it('3시 회의 깜빡했어', () => expect(past('3시 회의 깜빡했어')).toEqual(future(2026, 10, 30, 15)));
  it('3시에 회의 있어', () => expect(past('3시에 회의 있어')).toEqual(future(2026, 10, 30, 15)));
  it('3시에 하면 재밌어', () => expect(past('3시에 하면 재밌어')).toEqual(future(2026, 10, 30, 15)));
  it('3시에 봐 저번엔 늦었잖아', () => expect(past('3시에 봐 저번엔 늦었잖아')).toEqual(future(2026, 10, 30, 15)));
  it('3시에 만나자. 어제는 미안했어', () => expect(past('3시에 만나자. 어제는 미안했어')).toEqual(future(2026, 10, 30, 15)));
  it('내일 3시라고 했잖아', () => expect(past('내일 3시라고 했잖아')).toEqual(future(2026, 10, 31, 15)));
  it('3시까지 보내 달라고 했어', () => {
    const r = p('3시까지 보내 달라고 했어');
    expect([r!.end, r!.tense]).toEqual([d(2026, 10, 30, 15), undefined]);
  });
  it('매주 월요일에 운동했어 (반복은 그대로)', () => {
    const r = p('매주 월요일에 운동했어');
    expect([r!.date, r!.recurrence?.rrule, r!.tense]).toEqual([d(2026, 11, 2), 'FREQ=WEEKLY;BYDAY=MO', undefined]);
  });
  it('앞 문장만 과거 (3시에 일어났어 5시에 보자)', () => {
    const rs = parseAll('3시에 일어났어 5시에 보자', { referenceDate: ref });
    expect(rs.map((r) => [r.date, r.tense])).toEqual([[d(2026, 10, 29, 15), 'past'], [d(2026, 10, 30, 17), undefined]]);
  });
  it('시간대 옵션에서도 (Asia/Seoul)', () => {
    const r = parse('새벽 3시에 깨서 못 잤어', { referenceDate: new Date(Date.UTC(2026, 9, 30, 5)), timezone: 'Asia/Seoul' });
    expect([r!.date, r!.tense]).toEqual([new Date(Date.UTC(2026, 9, 29, 18)), 'past']);
  });
});

describe('ISO 8601 기간 문자열 (interval)', () => {
  // 서울 기준 2026-10-30(금) 14:00 = UTC 05:00
  const at = new Date(Date.UTC(2026, 9, 30, 5));
  const seoul = (s: string) => parse(s, { referenceDate: at, timezone: 'Asia/Seoul' });
  it('이번 주 안에', () => expect(seoul('이번 주 안에')!.interval).toBe('2026-10-30T14:00+09:00/2026-11-01T23:59+09:00'));
  it('내일 오후 3시부터 5시까지', () =>
    expect(seoul('내일 오후 3시부터 5시까지')!.interval).toBe('2026-10-31T15:00+09:00/2026-10-31T17:00+09:00'));
  it('11월 1일부터 3일까지', () =>
    expect(seoul('11월 1일부터 3일까지')!.interval).toBe('2026-11-01T00:00+09:00/2026-11-03T23:59+09:00'));
  it('오늘부터 3일간', () => expect(seoul('오늘부터 3일간')!.interval).toBe('2026-10-30T00:00+09:00/2026-11-01T23:59+09:00'));
  it('어제까지 (지난 마감은 한 시점)', () =>
    expect(seoul('어제까지')!.interval).toBe('2026-10-29T23:59+09:00/2026-10-29T23:59+09:00'));
  it('내일 오후 3시 (구간이 아니면 없음)', () => expect(seoul('내일 오후 3시')!.interval).toBeUndefined());
  it('매주 월요일 (반복도 끝이 없으면 없음)', () => expect(seoul('매주 월요일')!.interval).toBeUndefined());
  it('이번 주 안에 (UTC)', () =>
    expect(parse('이번 주 안에', { referenceDate: at, timezone: 'UTC' })!.interval).toBe('2026-10-30T05:00+00:00/2026-11-01T23:59+00:00'));
  it('이번 주 안에 (America/New_York, 서머타임 끝나는 주)', () =>
    expect(parse('이번 주 안에', { referenceDate: at, timezone: 'America/New_York' })!.interval).toBe(
      '2026-10-30T01:00-04:00/2026-11-01T23:59-05:00'));
  it('시간대 옵션 없으면 실행 환경의 오프셋', () => {
    const r = p('이번 주 안에')!;
    const [a, b] = r.interval!.split('/');
    expect(a).toMatch(/^2026-10-30T14:00[+-]\d{2}:\d{2}$/);
    expect([new Date(a), new Date(b)]).toEqual([r.date, r.end]);
  });
  it('parseEvent에도', () =>
    expect(parseEvent('다음주 금요일까지 보고서 제출', { referenceDate: at, timezone: 'Asia/Seoul' }).interval).toBe(
      '2026-10-30T14:00+09:00/2026-11-06T23:59+09:00'));
});
