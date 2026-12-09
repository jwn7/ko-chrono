import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dateTool, resolveKoreanDate } from '../examples/function-calling/tool.mjs';

// examples/function-calling: LLM 도구 호출에 붙이는 처리기. 'ko-chrono' import는 vitest.config의 alias로 src를 본다
const now = new Date('2026-10-30T14:00:00+09:00'); // 금요일

describe('examples/function-calling', () => {
  it('도구 정의: 이름 규칙과 입력 스키마', () => {
    // Anthropic name 규칙: ^[a-zA-Z0-9_-]{1,128}$
    expect(dateTool.name).toMatch(/^[a-zA-Z0-9_-]{1,128}$/);
    expect(dateTool.parameters.required).toEqual(['text']);
    expect(Object.keys(dateTool.parameters.properties)).toEqual(['text', 'timezone']);
  });

  it('내일 오후 3시에 보자', () => {
    expect(resolveKoreanDate({ text: '내일 오후 3시에 보자', timezone: 'Asia/Seoul' }, now)).toEqual({
      found: true,
      text: '내일 오후 3시',
      date: '2026-10-31T15:00+09:00',
      end: null,
      hasTime: true,
      recurrence: null,
      needsLLM: false,
    });
  });

  it('다음주 금요일까지 보고서', () => {
    const r = resolveKoreanDate({ text: '다음주 금요일까지 보고서', timezone: 'Asia/Seoul' }, now);
    expect(r).toMatchObject({ date: '2026-10-30T14:00+09:00', end: '2026-11-06T23:59+09:00', needsLLM: false });
  });

  it('3시에 보자 (오전·오후가 애매하면 LLM에 넘기라고 표시)', () => {
    const r = resolveKoreanDate({ text: '3시에 보자', timezone: 'Asia/Seoul' }, now);
    expect(r).toMatchObject({ date: '2026-10-30T15:00+09:00', needsLLM: true, ambiguity: 'meridiem', alternatives: ['2026-10-31T03:00+09:00'] });
  });

  it('5일장 열리는 날 (날짜가 아니면 found: false)', () => {
    expect(resolveKoreanDate({ text: '5일장 열리는 날', timezone: 'Asia/Seoul' }, now)).toEqual({ found: false, needsLLM: true });
  });

  it('매주 월요일 9시 회의', () => {
    const r = resolveKoreanDate({ text: '매주 월요일 9시 회의', timezone: 'Asia/Seoul' }, now);
    expect(r).toMatchObject({ date: '2026-11-02T09:00+09:00', recurrence: 'FREQ=WEEKLY;BYDAY=MO' });
  });

  it('timezone을 안 주면 실행 환경 시간대로 (오프셋 형식은 같다)', () => {
    const r = resolveKoreanDate({ text: '내일 오후 3시' }, now);
    expect(r).toMatchObject({ date: expect.stringMatching(/^\d{4}-\d\d-\d\dT15:00[+-]\d\d:\d\d$/) });
  });

  // 데이터셋(data/ko-temporal.json)의 기대값은 서울 벽시계 'YYYY-MM-DDTHH:mm'. 처리기는 거기에 '+09:00'을 붙여 내야 한다
  it('data/ko-temporal.json 294문장: date·end가 기대값과 같고, 못 찾으면 needsLLM', () => {
    const json: { ref: string; cases: { text: string; date: string | null; end: string | null }[] } = JSON.parse(
      readFileSync(new URL('../data/ko-temporal.json', import.meta.url), 'utf8'),
    );
    const ref = new Date(`${json.ref}+09:00`);
    const seoul = (s: string | null) => (s === null ? null : `${s}+09:00`);
    const wrong = json.cases.filter(({ text, date, end }) => {
      const r = resolveKoreanDate({ text, timezone: 'Asia/Seoul' }, ref);
      if (date === null) return r.found || !r.needsLLM;
      if (!('date' in r)) return true;
      if (r.date !== seoul(date)) return true;
      if (end !== null && r.end !== seoul(end)) return true;
      return r.needsLLM !== Boolean(r.ambiguity);
    });
    expect(wrong.map((c) => c.text)).toEqual([]);
    expect(json.cases).toHaveLength(294);
  });
});
