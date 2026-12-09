// Recognizers-Text 한국어 스펙(DateTimeModel.json)으로 ko-chrono를 채점한다.
// 채점 규칙은 .loop/DECISIONS.md "Recognizers 채점 기준". parseAll을 인자로 받아서
// 테스트는 src를, 실행 스크립트(bench/recognizers.ts)는 dist를 넘긴다.

import type { ParseOptions, ParseResult } from '../../src/types.js';

export interface SpecValue {
  timex?: string;
  value?: string;
  start?: string;
  end?: string;
  Mod?: string;
}
export interface SpecResult {
  Text: string;
  TypeName: string;
  Resolution?: { values: SpecValue[] };
}
export interface SpecCase {
  Input: string;
  Context: { ReferenceDateTime: string };
  Results: SpecResult[];
}

export type Verdict =
  | 'ok' // 맞음
  | 'partial' // 구간인데 ko-chrono가 시작만 냄 (시작은 맞음)
  | 'interpretation' // 같은 날, 시간대 말(오전·오후·저녁·밤)을 우리는 한 시점, 스펙은 구간으로
  | 'wrong'
  | 'miss' // 짝이 되는 결과가 없음
  | 'spec-error' // 스펙의 Text가 문장에 없음 (번역 잔재)
  | 'excluded' // duration·set
  | 'none-ok' // 결과 0개 문장에 ko-chrono도 아무것도 안 냄
  | 'false-positive'; // 결과 0개 문장에 ko-chrono가 무언가 냄

export interface Detail {
  input: string;
  type: string; // 'date', 'daterange', ... 결과 0개 문장은 'none'
  expected: string;
  verdict: Verdict;
  ours?: string;
}

type ParseAll = (text: string, options?: ParseOptions) => ParseResult[];

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hms = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

// 스펙 값의 모양('2018-03-23' / '2018-03-23 10:00:00' / '10:00:00')에 맞춰 우리 Date를 같은 모양으로
function like(sample: string, d: Date): string {
  // "2018-03-23 10:00:00"
  if (/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(sample)) return `${ymd(d)} ${hms(d)}`;
  // "10:00:00"
  if (/^\d\d:\d\d:\d\d$/.test(sample)) return hms(d);
  return ymd(d);
}

// 스펙의 ReferenceDateTime("2016-11-07T16:12:00", 소수 초가 붙기도 함)을 로컬 벽시계 Date로
function localRef(s: string): Date {
  const [y, mo, d, h, mi, sec] = s.slice(0, 19).split(/[-T:]/).map(Number);
  return new Date(y, mo - 1, d, h, mi, sec);
}

// 우리 끝(23:59)과 스펙의 배타적 끝(다음 날 0시)을 같게 본다
function endMatches(v: SpecValue, end: Date): boolean {
  if (!v.end) return true;
  const next = new Date(end.getTime() + 60_000);
  return v.end === like(v.end, end) || v.end === like(v.end, next);
}

// timex의 시간대 말: TMO(오전) TAF(오후) TEV(저녁) TNI(밤)
const PART_OF_DAY = /T(MO|AF|EV|NI)$/;

function judge(type: string, values: SpecValue[], r: ParseResult): Verdict {
  if (!type.endsWith('range')) {
    const ok = values.some((v) => v.value !== undefined && v.value === like(v.value, r.date));
    if (ok) return 'ok';
  } else {
    for (const v of values) {
      if (!v.start || v.start !== like(v.start, r.date)) continue;
      if (!v.end || v.Mod) return 'ok';
      if (!r.end) return 'partial';
      if (endMatches(v, r.end)) return 'ok';
    }
  }
  const sameDay = values.some((v) => PART_OF_DAY.test(v.timex ?? '') && (v.start ?? v.value ?? '').startsWith(ymd(r.date)));
  return sameDay ? 'interpretation' : 'wrong';
}

/** options는 parseAll에 그대로 넘긴다 ({ ranges: true }로 기간 끝까지 채점) */
export function score(spec: SpecCase[], parseAll: ParseAll, options: ParseOptions = {}): { details: Detail[] } {
  const details: Detail[] = [];
  for (const c of spec) {
    const ours = parseAll(c.Input, { ...options, referenceDate: localRef(c.Context.ReferenceDateTime) });
    const show = (r: ParseResult) => `${r.text} → ${ymd(r.date)} ${hms(r.date)}${r.end ? ` ~ ${ymd(r.end)} ${hms(r.end)}` : ''}`;
    if (c.Results.length === 0) {
      details.push({ input: c.Input, type: 'none', expected: '(없음)', verdict: ours.length ? 'false-positive' : 'none-ok', ours: ours.map(show).join(', ') });
      continue;
    }
    for (const e of c.Results) {
      const type = e.TypeName.replace('datetimeV2.', '');
      const values = e.Resolution?.values ?? [];
      const expected = `${e.Text.trim()} → ${values.map((v) => v.value ?? `${v.start}..${v.end ?? v.Mod}`).join(' | ')}`;
      const text = e.Text.trim();
      let verdict: Verdict;
      let r: ParseResult | undefined;
      if (!c.Input.includes(text)) verdict = 'spec-error';
      else if (type === 'duration' || type === 'set') verdict = 'excluded';
      else {
        r = ours.find((o) => o.text.includes(text) || text.includes(o.text));
        verdict = r ? judge(type, values, r) : 'miss';
      }
      details.push({ input: c.Input, type, expected, verdict, ...(r && { ours: show(r) }) });
    }
  }
  return { details };
}
