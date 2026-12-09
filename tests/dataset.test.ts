import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cases, REF } from './cases/messenger.js';
import { stress } from './cases/stress.js';
import { check, isRight, local } from './cases/check.js';

// data/ko-temporal.json: tests/cases의 예문을 언어 무관하게 내보낸 데이터셋.
// 원본은 TS 예문이고 JSON은 거기서 만든다. 예문을 고친 뒤 `npm run dataset`으로 다시 만든다.
const FILE = new URL('../data/ko-temporal.json', import.meta.url);

interface DatasetCase {
  text: string;
  date: string | null;
  end: string | null;
  source: 'messenger' | 'stress';
}

const dataset = {
  name: 'ko-temporal',
  description: '한국어 문장 속 날짜·시간 표현과 기대값. ko-chrono 테스트 예문에서 내보냄',
  version: 1,
  ref: REF,
  timezone: 'Asia/Seoul',
  format: "date·end는 기준 시각(ref, timezone의 벽시계) 기준 'YYYY-MM-DDTHH:mm' 벽시계. date가 null이면 날짜 표현이 없음. 마감(~까지)은 date = ref, end = 마감",
  license: 'MIT',
  source: 'https://github.com/jwn7/ko-chrono/tree/main/tests/cases',
  cases: [
    ...cases.map((c): DatasetCase => ({ text: c.text, date: c.date, end: c.end ?? null, source: 'messenger' })),
    ...stress.map((c): DatasetCase => ({ text: c.text, date: c.date, end: c.end ?? null, source: 'stress' })),
  ],
};

describe('data/ko-temporal.json', () => {
  // 예문을 고치고 JSON을 다시 만들지 않으면 실패한다. 다시 만들기: npm run dataset (= vitest -u)
  it('TS 예문에서 만든 것과 같다', async () => {
    await expect(JSON.stringify(dataset, null, 2) + '\n').toMatchFileSnapshot(fileURLToPath(FILE));
  });

  // 다른 언어 구현이 쓰는 건 JSON이므로, JSON 자체를 읽어 ko-chrono가 전부 맞는지 본다
  it('ko-chrono가 모든 기대값과 맞다', () => {
    const json: typeof dataset = JSON.parse(readFileSync(FILE, 'utf8'));
    const ref = local(json.ref);
    const wrong = json.cases.filter((c) => !isRight(check(c, ref)));
    expect(wrong.map((c) => c.text)).toEqual([]);
    expect(json.cases.length).toBe(cases.length + stress.length);
  });
});
