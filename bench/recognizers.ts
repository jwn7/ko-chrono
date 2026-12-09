// 외부 기준 정확도: Microsoft Recognizers-Text 한국어 스펙(316문장)으로 ko-chrono를 채점한다.
//
//   npm run build --prefix ..      # dist를 쓴다
//   node recognizers.ts            # 유형별 표
//   node recognizers.ts --show wrong,miss   # 해당 판정의 문장 목록
//   node recognizers.ts --ranges            # { ranges: true }로 (주·달·해의 끝까지 채운 결과로) 채점
//
// 네트워크 없이 bench/recognizers/DateTimeModel.json(5ebfa9b, MIT)만 읽는다. 채점 규칙은 recognizers/score.ts.

import { readFileSync } from 'node:fs';
import { parseAll } from '../dist/index.js';
import { score, type SpecCase, type Verdict } from './recognizers/score.ts';

const spec: SpecCase[] = JSON.parse(
  readFileSync(new URL('./recognizers/DateTimeModel.json', import.meta.url), 'utf8').replace(/^﻿/, ''),
);
const ranges = process.argv.includes('--ranges');
const { details } = score(spec, parseAll, { ranges });

const COLS: Verdict[] = ['ok', 'partial', 'interpretation', 'wrong', 'miss', 'none-ok', 'false-positive', 'spec-error', 'excluded'];
const types = [...new Set(details.map((d) => d.type))];
const count = (type: string | null, v: Verdict) => details.filter((d) => (type === null || d.type === type) && d.verdict === v).length;

console.log(`문장 ${spec.length}개, 기대 결과 ${details.length}개${ranges ? ' (ranges: true)' : ''}\n`);
console.log(['유형', ...COLS].join('\t'));
for (const t of types) console.log([t, ...COLS.map((v) => count(t, v))].join('\t'));
console.log(['합계', ...COLS.map((v) => count(null, v))].join('\t'));

const scored = details.filter((d) => ['ok', 'partial', 'interpretation', 'wrong', 'miss'].includes(d.verdict)).length;
console.log(`\n채점 대상 ${scored}개 중 맞음 ${count(null, 'ok')}개`);

const i = process.argv.indexOf('--show');
if (i >= 0) {
  const want = new Set(process.argv[i + 1]?.split(','));
  for (const d of details.filter((x) => want.has(x.verdict))) {
    console.log(`\n[${d.verdict}] ${d.type} | ${d.input.trim()}\n  기대 ${d.expected}\n  우리 ${d.ours ?? '-'}`);
  }
}
