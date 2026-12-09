import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parseAll } from '../src/index.js';
import { score, type SpecCase } from '../bench/recognizers/score.js';

// bench/recognizers/: microsoft/Recognizers-Text의 한국어 DateTime 스펙(MIT)을 커밋 5ebfa9b 그대로 들여온 것.
// 외부 기준 정확도를 재는 데 쓴다. 손으로 고치면 "남이 쓴 기대값"이 아니게 되므로 내용이 바뀌면 실패한다
const SPEC = new URL('../bench/recognizers/DateTimeModel.json', import.meta.url);

describe('bench/recognizers 스펙 파일', () => {
  it('원본(5ebfa9b)과 같은 내용이다', () => {
    const hash = createHash('sha256').update(readFileSync(SPEC)).digest('hex');
    expect(hash).toBe('bd2f950b989f7b73666f0b4fe8054b53877229659749948d77e297d714609b8f');
  });

  it('MIT 고지가 함께 있다', () => {
    const notice = readFileSync(new URL('../bench/recognizers/NOTICE.md', import.meta.url), 'utf8');
    expect(notice).toContain('MIT License');
    expect(notice).toContain('Copyright (c) Microsoft Corporation');
    expect(notice).toContain('5ebfa9b');
  });
});

// 채점 규칙은 .loop/DECISIONS.md "Recognizers 채점 기준". 가짜 스펙 한 줄씩으로 규칙을 고정한다
const one = (Input: string, ref: string, Results: SpecCase['Results']): SpecCase => ({ Input, Context: { ReferenceDateTime: ref }, Results });
const verdicts = (c: SpecCase) => score([c], parseAll).details.map((d) => d.verdict);

describe('bench/recognizers/score', () => {
  it('2019년 1월 4일에 돌아갈 겁니다. (date: values 중 하나면 맞음)', () => {
    const c = one('2019년 1월 4일에 돌아갈 겁니다. ', '2016-11-07T00:00:00', [
      { Text: '2019년 1월 4일', TypeName: 'datetimeV2.date', Resolution: { values: [{ timex: '2019-01-04', value: '2019-01-04' }] } },
    ]);
    expect(verdicts(c)).toEqual(['ok']);
  });

  it('tue (Text가 문장에 없으면 스펙 오류로 제외)', () => {
    const c = one('다음 주 월요일 또는 화요일에 미팅 계획 잡아 줘.', '2017-12-04T00:00:00', [
      { Text: 'tue', TypeName: 'datetimeV2.date', Resolution: { values: [{ timex: '2017-12-12', value: '2017-12-12' }] } },
    ]);
    expect(verdicts(c)).toEqual(['spec-error']);
  });

  it('3시간 동안 떠날 겁니다. (duration은 제외)', () => {
    const c = one('3시간 동안 떠날 겁니다. ', '2016-11-07T00:00:00', [
      { Text: '3시간', TypeName: 'datetimeV2.duration', Resolution: { values: [{ timex: 'PT3H', value: '10800' }] } },
    ]);
    expect(verdicts(c)).toEqual(['excluded']);
  });

  it('9개월 안에 (마감: 시작=기준일, 끝=마감, 끝은 다음 날 0시도 같다고 봄)', () => {
    const c = one('9개월 안에 끝낼 것이다.', '2018-03-23T00:00:00', [
      { Text: '9개월 안에', TypeName: 'datetimeV2.daterange', Resolution: { values: [{ timex: '(2018-03-23,2018-12-23,P9M)', start: '2018-03-23', end: '2018-12-23' }] } },
    ]);
    expect(verdicts(c)).toEqual(['ok']);
  });

  it('다음 주 월요일 오후 (같은 날, 시간대 말 구간이면 해석 차이)', () => {
    const c = one('다음 주 월요일 오후에 봐요.', '2016-11-07T16:12:00', [
      { Text: '다음 주 월요일 오후', TypeName: 'datetimeV2.datetimerange', Resolution: { values: [{ timex: '2016-11-14TAF', start: '2016-11-14 12:00:00', end: '2016-11-14 16:00:00' }] } },
    ]);
    expect(verdicts(c)).toEqual(['interpretation']);
  });

  it('결과 0개 문장: ko-chrono도 아무것도 안 내면 맞음', () => {
    expect(verdicts(one('안녕하세요, 반갑습니다.', '2016-11-07T00:00:00', []))).toEqual(['none-ok']);
  });

  it('실제 스펙 316문장: 범주 수가 채점 기준과 같다 (채점 263, 제외 69, 결과 0개 27)', () => {
    const spec: SpecCase[] = JSON.parse(readFileSync(SPEC, 'utf8').replace(/^﻿/, ''));
    const { details } = score(spec, parseAll);
    const n = (v: string[]) => details.filter((d) => v.includes(d.verdict)).length;
    expect(n(['spec-error', 'excluded'])).toBe(69);
    expect(n(['none-ok', 'false-positive'])).toBe(27);
    expect(n(['ok', 'partial', 'interpretation', 'wrong', 'miss'])).toBe(263);
  });
});

// bench/RECOGNIZERS.md의 결과 표가 지금 채점 결과와 같은지. src나 채점 규칙이 바뀌면 문서도 고치게 한다
describe('bench/RECOGNIZERS.md 수치', () => {
  const doc = readFileSync(new URL('../bench/RECOGNIZERS.md', import.meta.url), 'utf8');
  const spec: SpecCase[] = JSON.parse(readFileSync(SPEC, 'utf8').replace(/^﻿/, ''));
  const { details } = score(spec, parseAll);
  const COLS = ['ok', 'partial', 'interpretation', 'wrong', 'miss'] as const;
  const count = (type: string | null, v: string) => details.filter((d) => (type === null || d.type === type) && d.verdict === v).length;

  // "| date (날짜) | 39 | 0 | 0 | 11 | 7 |", "| **합계** | **91** | **47** | ... |"
  const ROW = /^\|\s*\**([a-z]+|합계)[^|]*\|((?:\s*\**\d+\**\s*\|){5})\s*$/gm;
  const rows = new Map([...doc.matchAll(ROW)].map((m) => [m[1], m[2].split('|').slice(0, 5).map((s) => Number(s.replace(/\*/g, '').trim()))]));

  it('유형별 표가 채점 결과와 같다', () => {
    const types = [...new Set(details.filter((d) => COLS.some((c) => c === d.verdict)).map((d) => d.type))];
    expect([...rows.keys()].filter((k) => k !== '합계').sort()).toEqual(types.sort());
    for (const t of types) expect([t, rows.get(t)]).toEqual([t, COLS.map((v) => count(t, v))]);
    expect(rows.get('합계')).toEqual(COLS.map((v) => count(null, v)));
  });

  it('본문의 요약 수치가 채점 결과와 같다', () => {
    const scored = COLS.reduce((s, v) => s + count(null, v), 0);
    expect(doc).toContain(`채점 대상 ${scored}개 중 맞음 ${count(null, 'ok')}개`);
    const none = count(null, 'none-ok') + count(null, 'false-positive');
    expect(doc).toContain(`날짜가 없어야 하는 문장 ${none}개 중 ${count(null, 'none-ok')}개`);
    expect(doc).toContain(`${count(null, 'false-positive')}개는 잘못 찾았습니다`);
  });

  it('bench/RESULTS.md가 인용한 수치도 같다', () => {
    const results = readFileSync(new URL('../bench/RESULTS.md', import.meta.url), 'utf8');
    const scored = COLS.reduce((s, v) => s + count(null, v), 0);
    expect(results).toContain(`채점 대상 ${scored}개 중 맞음 ${count(null, 'ok')}개`);
  });
});

// RECOGNIZERS.md "ranges: true로 채점" 표: 기본값·ranges 두 줄이 지금 채점 결과와 같은지
describe('bench/RECOGNIZERS.md ranges 표', () => {
  const doc = readFileSync(new URL('../bench/RECOGNIZERS.md', import.meta.url), 'utf8');
  const spec: SpecCase[] = JSON.parse(readFileSync(SPEC, 'utf8').replace(/^﻿/, ''));
  const COLS = ['ok', 'partial', 'interpretation', 'wrong', 'miss'] as const;
  const counts = (ranges: boolean) => {
    const { details } = score(spec, parseAll, { ranges });
    return COLS.map((v) => details.filter((d) => d.verdict === v).length);
  };
  // "| `ranges: true` | 113 | 23 | 5 | 92 | 30 |"
  const row = (label: string) => {
    const line = doc.split('\n').find((l) => l.startsWith(`| ${label} |`));
    return line?.split('|').slice(2, 7).map((s) => Number(s.trim()));
  };
  it('기본값 줄', () => expect(row('기본값')).toEqual(counts(false)));
  it('ranges 줄', () => expect(row('`ranges: true`')).toEqual(counts(true)));
  it('ranges는 맞음을 줄이지 않는다', () => expect(counts(true)[0]).toBeGreaterThan(counts(false)[0]));
});
