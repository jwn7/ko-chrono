import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse, parseAll, parseChange, parseEvent, toICS } from '../src/index.js';
import type { ParseResult } from '../src/types.js';
import { cases as messengerCases } from './cases/messenger.js';
import { check, isRight, local } from './cases/check.js';

// GitHub 마크다운에서 "~까지 ... 3~5시"처럼 한 문단에 물결표가 둘 있으면 그 사이가 취소선이 된다.
// 날짜 범위를 다루는 프로젝트라 문서에 ~가 많다. 코드 밖의 ~는 \~ 로 써야 한다.
const DOCS = ['README.md', 'README.en.md', 'SPEC.md', 'bench/RESULTS.md', 'data/README.md', 'examples/function-calling/README.md', 'bench/RECOGNIZERS.md'];

function unescapedTildes(md: string): string[] {
  const found: string[] = [];
  let inCode = false;
  for (const line of md.split('\n')) {
    if (/^[>\s]*```/.test(line)) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    const outsideCode = line.split('`').filter((_, i) => i % 2 === 0).join('');
    if (/(^|[^\\])~/.test(outsideCode)) found.push(line.trim());
  }
  return found;
}

describe('문서 렌더링', () => {
  for (const file of DOCS) {
    it(`${file}: 코드 밖 물결표는 \\~ 로 (취소선 방지)`, () => {
      expect(unescapedTildes(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'))).toEqual([]);
    });
  }
});

describe('문서 내용이 코드와 맞는지', () => {
  // 0.5.0부터 과거형 문장을 처리한다 (규칙 37). 벤치 문서가 옛 동작을 적고 있으면 안 된다
  it('bench/RESULTS.md: "시제를 모른다" 같은 0.5.0 이전 설명이 없다', () => {
    const md = readFileSync(new URL('../bench/RESULTS.md', import.meta.url), 'utf8');
    expect(md).not.toMatch(/시제를 모른다|시제·문맥을 이해하지 못한다|과거형 문장일 때만 LLM/);
  });
  // README의 벤치 수치는 RESULTS.md 표에서 온 것. 한쪽만 고치는 일을 막는다
  it('README.md의 벤치 지연·정확도가 bench/RESULTS.md 표와 같다', () => {
    const results = readFileSync(new URL('../bench/RESULTS.md', import.meta.url), 'utf8');
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
    // "| 지연 | **0.021ms** / 문장 (평균, ...) | 987ms / 문장 (중앙값, ...) |"
    const latency = /\| 지연 \| \*\*([\d.]+ms)\*\* \/ 문장 \(평균[^|]*\| (\d+ms) \/ 문장 \(중앙값/.exec(results);
    // "| 기대값과 일치 | 112 / 112 | 98 / 112 (87.5%) |"
    const accuracy = /\| 기대값과 일치 \| (\d+) \/ (\d+) \| (\d+) \/ \d+/.exec(results);
    expect(latency).not.toBeNull();
    expect(accuracy).not.toBeNull();
    expect(readme).toContain(`문장당 ${latency![1]}`);
    // Gemini 칸은 중앙값이다 (ko-chrono는 평균). README에서도 밝힌다
    expect(readme).toContain(`${latency![2]}(중앙값)가 걸렸고`);
    expect(readme).toContain(`${accuracy![2]}개 중 ko-chrono ${accuracy![1]}개, Gemini ${accuracy![3]}개`);
    // README도 반복 측정 범위를 RESULTS.md와 같게 적는다: "(평균, 7회 실행 범위 0.021\~0.022ms)"
    const range = /\(평균, (\d+회 실행 범위 [\d.]+\\~[\d.]+ms)\)/.exec(results);
    expect(range).not.toBeNull();
    expect(readme).toContain(range![1]);
  });
  // 지연은 실행마다 흔들린다. 한 번 잰 값 하나만 적지 말고 반복 횟수·범위·측정 환경을 같이 적는다
  it('bench/RESULTS.md: ko-chrono 지연에 반복 범위와 측정 환경이 있다', () => {
    const md = readFileSync(new URL('../bench/RESULTS.md', import.meta.url), 'utf8');
    // "(평균, 7회 실행 범위 0.021\~0.022ms)"
    expect(md).toMatch(/\(평균, \d+회 실행 범위 [\d.]+\\~[\d.]+ms\)/);
    // "측정 환경: Node v24.11.0, ..."
    expect(md).toMatch(/측정 환경: Node v\d+\.\d+\.\d+/);
  });

  // 벤치 문서의 개수끼리 맞는지: 문장 수 = 메신저 예문 수, 오답 = 전체 − 맞음 = 분류 합.
  // Gemini 답(98)은 캐시를 다시 채점한 값이라 여기서 다시 부르지 않고, 문서 안의 계산만 본다
  it('bench/RESULTS.md의 문장 수·오답 수·분류 합이 서로 맞다', () => {
    const md = readFileSync(new URL('../bench/RESULTS.md', import.meta.url), 'utf8').replace(/\r/g, '');
    const n = messengerCases.length;
    const num = (re: RegExp) => Number(re.exec(md)?.[1]);
    // "| 기대값과 일치 | 112 / 112 | 98 / 112 (87.5%) |"
    const acc = /\| 기대값과 일치 \| (\d+) \/ (\d+) \| (\d+) \/ (\d+) \(([\d.]+)%\) \|/.exec(md);
    const [ko, koAll, llm, llmAll] = acc ? acc.slice(1, 5).map(Number) : [];
    // "| 관례 차이 | 8 | "저녁"을 18시로 … ×5, … ×2, … ×1 |" / "| 실제 오답 | 6 | "2년 전에 샀어"·… |"
    const row = (name: string) => new RegExp(`^\\| ${name} \\| (\\d+) \\| (.+) \\|$`, 'm').exec(md);
    const convention = row('관례 차이');
    const real = row('실제 오답');
    expect({
      문장: num(/같은 메신저 문장 (\d+)개/),
      'ko-chrono': [ko, koAll],
      Gemini전체: llmAll,
      퍼센트: acc?.[5],
      오답: num(/다르게 답한 (\d+)개/),
      분류합: Number(convention?.[1]) + Number(real?.[1]),
      관례예합: [...(convention?.[2] ?? '').matchAll(/×(\d+)/g)].reduce((a, m) => a + Number(m[1]), 0),
      실제오답예: (real?.[2].match(/"[^"]+"/g) ?? []).length,
      실제오답본문: num(/실제 오답은 (\d+)개/),
      재채점후: num(/\(\d+ → (\d+)\)/),
    }).toEqual({
      문장: n,
      'ko-chrono': [n, n],
      Gemini전체: n,
      퍼센트: ((llm / llmAll) * 100).toFixed(1),
      오답: llmAll - llm,
      분류합: llmAll - llm,
      관례예합: Number(convention?.[1]),
      실제오답예: Number(real?.[1]),
      실제오답본문: Number(real?.[1]),
      재채점후: llm,
    });
  });

  // 데이터셋 설명서가 JSON의 필드를 빠짐없이 설명한다 (필드를 더하면 설명도 더해야 통과)
  it('data/README.md가 data/ko-temporal.json의 모든 필드를 설명한다', () => {
    const md = readFileSync(new URL('../data/README.md', import.meta.url), 'utf8');
    const json = JSON.parse(readFileSync(new URL('../data/ko-temporal.json', import.meta.url), 'utf8'));
    const keys = [...Object.keys(json), ...Object.keys(json.cases[0])];
    expect(keys.filter((k) => !md.includes('`' + k + '`'))).toEqual([]);
  });

  // 설명서의 개수가 JSON과 채점 결과와 같다 (예문을 더하고 `npm run dataset`만 하면 글의 숫자가 남는다)
  it('data/README.md의 문장 개수와 "N/N를 맞힌다"가 ko-temporal.json과 같다', () => {
    const md = readFileSync(new URL('../data/README.md', import.meta.url), 'utf8');
    const json: { ref: string; cases: { text: string; date: string | null; end: string | null; source: string }[] } = JSON.parse(
      readFileSync(new URL('../data/ko-temporal.json', import.meta.url), 'utf8'),
    );
    const ref = local(json.ref);
    const right = json.cases.filter((c) => isRight(check(c, ref))).length;
    const count = (source: string) => String(json.cases.filter((c) => c.source === source).length);
    const n = String(json.cases.length);
    // "기대값 294개", "`messenger`(메신저 말투 112개)", "`stress`(오타·… 182개)", "이 셋에서 294/294를 맞힌다"
    const doc = {
      total: /기대값 (\d+)개/.exec(md)?.[1],
      messenger: /`messenger`\([^)]*?(\d+)개\)/.exec(md)?.[1],
      stress: /`stress`\([^)]*?(\d+)개\)/.exec(md)?.[1],
      score: /이 셋에서 (\d+\/\d+)를 맞힌다/.exec(md)?.[1],
    };
    expect(doc).toEqual({ total: n, messenger: count('messenger'), stress: count('stress'), score: `${right}/${n}` });
  });

  // "## 형식"의 json 예가 실제 파일에서 잘라 온 것과 같다 (기준 시각·예문 기대값을 바꾸면 예도 바꿔야 통과)
  it('data/README.md 형식 예의 값이 ko-temporal.json에 그대로 있다', () => {
    const md = readFileSync(new URL('../data/README.md', import.meta.url), 'utf8').replace(/\r/g, '');
    const json: { cases: { text: string }[] } & Record<string, unknown> = JSON.parse(
      readFileSync(new URL('../data/ko-temporal.json', import.meta.url), 'utf8'),
    );
    // ```json 블록 하나: "cases": [ ... ] 안의 한 줄짜리 객체와 그 위의 "키": 값 줄
    const block = /```json\n([\s\S]*?)\n```/.exec(md)?.[1] ?? '';
    // '    { "text": "담주 월욜 점심 ㄱ?", "date": "2026-11-02T12:00", ... },'
    const examples = [...block.matchAll(/^\s*(\{ "text".*\}),?$/gm)].map((m) => JSON.parse(m[1]) as { text: string });
    // '  "ref": "2026-10-30T14:00",'
    const fields = [...block.matchAll(/^ {2}"(\w+)": ("[^"]*"),?$/gm)].map(([, k, v]) => [k, JSON.parse(v)]);
    expect(examples.length).toBeGreaterThanOrEqual(3);
    expect(fields.length).toBeGreaterThanOrEqual(3);
    expect(examples).toEqual(examples.map((e) => json.cases.find((c) => c.text === e.text)));
    expect(fields).toEqual(fields.map(([k]) => [k, json[k]]));
  });

  // "기대값을 정한 원칙"의 예문을 기준 시각(금 14:00)에 실제로 돌린다. 원칙을 바꾸면 설명서의 예도 바꿔야 통과
  it('data/README.md 기대값 원칙의 예문이 실제 결과와 같다', () => {
    const md = readFileSync(new URL('../data/README.md', import.meta.url), 'utf8').replace(/\r/g, '');
    const section = md.split('## 기대값을 정한 원칙')[1]?.split('\n## ')[0] ?? '';
    const ref = new Date(2026, 9, 30, 14);
    const p2 = (n: number) => String(n).padStart(2, '0');
    // 적힌 값의 꼴에 맞춰 실제 Date를 같은 꼴로 쓴다: "토 09:00" / "15:00" / "11/01 00:00"
    const show = (want: string, d: Date) => {
      const hm = `${p2(d.getHours())}:${p2(d.getMinutes())}`;
      if (/^[일월화수목금토] \d{2}:\d{2}$/.test(want)) return `${'일월화수목금토'[d.getDay()]} ${hm}`;
      if (/^\d{2}:\d{2}$/.test(want)) return hm;
      if (/^\d{2}\/\d{2} \d{2}:\d{2}$/.test(want)) return `${p2(d.getMonth() + 1)}/${p2(d.getDate())} ${hm}`;
      return '읽을 수 없는 꼴';
    };
    // '"9시에 보자" → 토 09:00.'
    const arrows = [...section.matchAll(/"([^"]+)" → ([^.(\n]+?)(?:\.|\s\(|$)/gm)].map(([, s, want]) => {
      const r = parse(s, { referenceDate: ref });
      return [s, r ? show(want, r.date) : 'null', want];
    });
    expect(arrows.length).toBeGreaterThanOrEqual(3);
    expect(arrows.filter(([, got, want]) => got !== want)).toEqual([]);
    // '**애매하면 `null`.** "5일장", ...' 첫 예는 잡지 않는다
    const nullExample = /\*\*애매하면 `null`\.\*\* "([^"]+)"/.exec(section)?.[1];
    expect(nullExample && parse(nullExample, { referenceDate: ref })).toBeNull();
    // '단 "3월 매출"은 지난 달이라 내년 3월로 본다'
    const nextYear = /단 "([^"]+)"은 지난 달이라 내년 (\d+)월로 본다/.exec(section);
    const r = nextYear && parse(nextYear[1], { referenceDate: ref });
    expect(r && [r.date.getFullYear(), r.date.getMonth() + 1]).toEqual([2027, Number(nextYear?.[2])]);
  });

  // 데이터셋(data/)은 npm 패키지에 없지만, npm 페이지는 상대 링크를 GitHub 주소로 바꿔 준다
  it('두 README가 데이터셋 설명서(data/README.md)로 링크한다', () => {
    for (const file of ['README.md', 'README.en.md']) {
      expect(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')).toContain('](./data/README.md)');
    }
  });

  // 예제 README의 코드가 tool.mjs와 어긋나지 않게: 도구 이름, 각 제공사에 넘기는 필드 이름
  it('examples/function-calling/README.md가 tool.mjs의 도구와 제공사 필드 이름을 쓴다', async () => {
    const md = readFileSync(new URL('../examples/function-calling/README.md', import.meta.url), 'utf8');
    const { dateTool } = await import('../examples/function-calling/tool.mjs');
    for (const word of [dateTool.name, 'input_schema', 'tool_result', 'tool_use_id', 'function_call_output', 'call_id', 'needsLLM']) {
      expect(md).toContain(word);
    }
  });

  // README의 실행 예와 JSON 출력이 실제와 같은지. CLI가 쓰는 시간대는 tool.mjs에서, 기준 시각은 README 문장에서 읽는다
  it('examples/function-calling/README.md의 실행 예 JSON이 실제 결과와 같다', async () => {
    const md = readFileSync(new URL('../examples/function-calling/README.md', import.meta.url), 'utf8').replace(/\r/g, '');
    const tool = readFileSync(new URL('../examples/function-calling/tool.mjs', import.meta.url), 'utf8');
    const { resolveKoreanDate } = await import('../examples/function-calling/tool.mjs');
    // 'node examples/function-calling/tool.mjs "다음주 금요일까지 보고서"' 다음 ```json 블록
    const example = /node examples\/function-calling\/tool\.mjs "([^"]+)"\n```\n\n```json\n([\s\S]*?)\n```/.exec(md);
    // "위는 2026-10-30(금) 14:00 기준"
    const at = /(\d{4})-(\d{2})-(\d{2})\(.\) (\d{2}):(\d{2}) 기준/.exec(md);
    // CLI 줄: "resolveKoreanDate({ text, timezone: 'Asia/Seoul' })"
    const timezone = /resolveKoreanDate\(\{ text, timezone: '([^']+)' \}\)/.exec(tool)?.[1];
    expect([Boolean(example), Boolean(at), timezone]).toEqual([true, true, 'Asia/Seoul']);
    // 서울 벽시계 → 실제 시점 (UTC+9, 서머타임 없음)
    const [, y, mo, d, h, mi] = at!.map(Number);
    const now = new Date(Date.UTC(y, mo - 1, d, h - 9, mi));
    expect(resolveKoreanDate({ text: example![1], timezone }, now)).toEqual(JSON.parse(example![2]));
  });

  it('두 README가 function-calling 예제로 링크한다', () => {
    for (const file of ['README.md', 'README.en.md']) {
      expect(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')).toContain('](./examples/function-calling)');
    }
  });

  it('bench/RESULTS.md가 외부 기준 결과(bench/RECOGNIZERS.md)로 링크한다', () => {
    expect(readFileSync(new URL('../bench/RESULTS.md', import.meta.url), 'utf8')).toContain('](./RECOGNIZERS.md)');
  });
});

// SPEC.md 표에서 결과 칸을 읽을 수 있는 행은 모두 예문을 실제로 파싱해 적힌 결과와 비교한다 (기준 2026-10-30 (금) 14:00).
// 결과 칸 문법: "2026-11-02", "11-02"(기준 연도), "11-02 15:00", "15:00", "null", 구간 "11-02 \~ 11-06 23:59",
// 마감 "end=10-31 23:59", 시점 뒤 토큰 "11-09 rrule=…", "tense=past", "ambiguity=meridiem[10-31 03:00]", 토큰만 "interval=…"(행 이름의 "(timezone: …)"을 옵션으로),
// 따옴표 값 "text='다음주 수요일 저녁 7시' index=3", 여러 결과 "[10-31 10:00, 11-01 14:00]"(parseAll). 끝의 "(설명)"은 무시. 값이 하나뿐이면 모든 예문에 적용. 하나라도 못 읽는 칸이 있는 행은 건너뛴다
// r은 parse 결과, all은 parseAll 결과 (여러 결과 칸만 all을 본다)
type Check = (r: ParseResult | null, all: ParseResult[]) => { got: string; want: string };
const p2 = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const hm = (d: Date) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;

// 시점 하나: "2026-11-02", "11-02", "11-02 15:00", "15:00" → [적힌 값, Date에서 같은 모양을 꺼내는 함수]
function readPoint(s: string): [string, (d: Date) => string] | null {
  // "2026-11-02 15:00", "11-02"
  const day = /^(\d{4}-\d{2}-\d{2}|\d{2}-\d{2})(?: (\d{2}:\d{2}))?$/.exec(s);
  if (day) {
    const full = day[1].length === 5 ? `2026-${day[1]}` : day[1];
    return day[2] ? [`${full} ${day[2]}`, (d) => `${ymd(d)} ${hm(d)}`] : [full, ymd];
  }
  // "15:00"
  if (/^\d{2}:\d{2}$/.test(s)) return [s, hm];
  return null;
}

// 시점 뒤에 붙는 키=값 토큰. 값에는 공백이 없고, 대괄호 안만 공백을 허용한다:
// "11-09 rrule=FREQ=WEEKLY;BYDAY=MO", "10-29 15:00 tense=past ambiguity=meridiem[10-30 03:00]"
// 시점 없이 토큰만 있어도 된다: "interval=2026-10-30T14:00+09:00/2026-11-01T23:59+09:00"
// 공백이 든 값은 작은따옴표로: "text='다음주 수요일 저녁 7시' index=3"
const TOKEN = /(?:^| )(rrule|ambiguity|tense|interval|text|index)=('[^']*'|(?:[^\s[]|\[[^\]]*\])+)/g;
// 키마다: 결과와 적힌 값 → 비교할 [실제, 기대] 문자열. "없음"은 그 필드가 없어야 한다는 뜻
const TOKEN_CHECK: Record<string, (r: ParseResult, value: string) => [string, string]> = {
  rrule: (r, v) => [r.recurrence?.rrule ?? '없음', v],
  interval: (r, v) => [r.interval ?? '없음', v],
  tense: (r, v) => [r.tense ?? '없음', v],
  text: (r, v) => [`'${r.text}'`, v],
  index: (r, v) => [String(r.index), v],
  // "meridiem[10-31 03:00]", "next-weekday[11-07]", "approximate-time"(후보 없음), "없음"
  ambiguity: (r, v) => {
    if (v === '없음') return [r.ambiguity?.reason ?? '없음', v];
    const m = /^([\w-]+)(?:\[(.*)\])?$/.exec(v);
    const points = m?.[2] ? m[2].split(', ').map(readPoint) : [];
    if (!m || points.some((p) => p === null)) return ['못 읽음', v];
    const show = (reason: string, alts: string[]) => (alts.length ? `${reason}[${alts.join(', ')}]` : reason);
    const a = r.ambiguity;
    const got = a ? show(a.reason, a.alternatives.map((d, i) => (points[i] ? points[i]![1](d) : ymd(d)))) : '없음';
    return [got, show(m[1], points.map((p) => p![0]))];
  },
};

function readCell(raw: string): Check | null {
  // "15:00 (1\~6시만 오후로)" → "15:00"
  const s = raw.replace(/\s*\(.*\)$/, '').trim();
  // "[10-31 10:00, 11-01 14:00]" → parseAll 결과를 순서대로 하나씩 비교
  const many = /^\[(.*)\]$/.exec(s);
  if (many) {
    const each = many[1].split(', ').map(readCell);
    if (each.some((c) => c === null)) return null;
    return (_, all) => {
      if (all.length !== each.length) return { got: `결과 ${all.length}개`, want: `결과 ${each.length}개` };
      const parts = all.map((r, i) => each[i]!(r, [r]));
      return { got: `[${parts.map((p) => p.got).join(', ')}]`, want: `[${parts.map((p) => p.want).join(', ')}]` };
    };
  }
  const tokens = [...s.matchAll(TOKEN)].map(([, key, value]) => ({ key, value }));
  const rest = s.replace(TOKEN, '').trim();
  // 토큰만 있는 칸은 시점을 보지 않고 결과가 있는지만 본다
  const base = rest === '' && tokens.length ? (r: ParseResult | null) => ({ got: r ? '결과' : 'null', want: '결과' }) : readBase(rest);
  if (!base || tokens.length === 0) return base;
  // 시점 검사 + 토큰마다 "키=값"을 이어 붙여 한 번에 비교
  return (r, all) => {
    const b = base(r, all);
    const pairs = tokens.map(({ key, value }) => (r ? TOKEN_CHECK[key](r, value) : ['null', value]));
    const join = (first: string, i: 0 | 1) => [first, ...pairs.map((p, k) => `${tokens[k].key}=${p[i]}`)].join(' ');
    return { got: join(b.got, 0), want: join(b.want, 1) };
  };
}

function readBase(s: string): Check | null {
  if (s === 'null') return (r) => ({ got: r ? 'date' : 'null', want: 'null' });
  // "end=10-31 23:59"
  const end = /^end=(.+)$/.exec(s);
  if (end) {
    const e = readPoint(end[1]);
    return e && ((r) => ({ got: r?.end ? e[1](r.end) : 'end 없음', want: e[0] }));
  }
  // "11-02 \~ 11-06 23:59"
  const range = /^(.+?) \\~ (.+)$/.exec(s);
  if (range) {
    const a = readPoint(range[1]);
    const b = readPoint(range[2]);
    return a && b && ((r) => ({ got: r ? `${a[1](r.date)} ~ ${r.end ? b[1](r.end) : 'end 없음'}` : 'null', want: `${a[0]} ~ ${b[0]}` }));
  }
  const a = readPoint(s);
  return a && ((r) => ({ got: r ? a[1](r.date) : 'null', want: a[0] }));
}

describe('SPEC.md 실행 검사 행', () => {
  // Windows에서 체크아웃하면 줄 끝에 \r이 붙을 수 있다
  const spec = readFileSync(new URL('../SPEC.md', import.meta.url), 'utf8').replace(/\r/g, '');
  const rows: { name: string; inputs: string[]; checks: Check[] }[] = [];
  // 결과 칸을 못 읽어 검사하지 못한 행 이름. 비어 있어야 한다
  const skipped: string[] = [];
  // 세 칸짜리 표의 행만: "| 상대 일 | 오늘 / 내일 | 10-30 / 10-31 |" (네 칸인 "미구현" 표는 아님)
  for (const [, name, inputCell, resultCell] of spec.matchAll(/^\| ([^|]+?) \| ([^|]+?) \| ([^|]+?) \|$/gm)) {
    if (name === '그룹') continue; // 표 머리 "| 그룹 | 입력 예 | 결과 |"
    const inputs = inputCell.split(' / ').map((s) => s.replaceAll('\\~', '~'));
    const cells = resultCell.split(' / ').map(readCell);
    if (cells.some((c) => c === null)) {
      skipped.push(name);
      continue;
    }
    const checks = cells as Check[];
    rows.push({ name, inputs, checks: checks.length === 1 ? inputs.map(() => checks[0]) : checks });
  }

  // 표기가 바뀌어 조용히 검사가 줄어드는 것을 막는다
  it('실행 검사 행이 61개 이상', () => expect(rows.length).toBeGreaterThanOrEqual(61));
  // 결과 칸을 설명 문장으로 적으면 그 행이 조용히 빠지는데, 여기서 행 이름으로 알려 준다
  it('결과 칸을 못 읽어 건너뛴 행이 없다', () => expect(skipped).toEqual([]));
  for (const { name, inputs, checks } of rows) {
    it(`${name}: 예문마다 적힌 결과가 나온다`, () => {
      expect(checks.length).toBe(inputs.length);
      // 행 이름에 "(timezone: Asia/Seoul)"이 있으면 그 옵션으로, 기준 시각도 서울 14:00(= 05:00 UTC)로 고정한다.
      // 그래야 서버 시간대와 상관없이 같은 interval이 나온다. 지금은 서울만 쓴다
      const tz = /\(timezone: ([^)]+)\)/.exec(name)?.[1];
      if (tz && tz !== 'Asia/Seoul') throw new Error(`기준 시각을 정하지 않은 시간대: ${tz}`);
      const options = tz ? { referenceDate: new Date(Date.UTC(2026, 9, 30, 5)), timezone: tz } : { referenceDate: new Date(2026, 9, 30, 14) };
      const results = inputs.map((s, i) => ({ input: s, ...checks[i](parse(s, options), parseAll(s, options)) }));
      expect(results.map(({ input, got }) => [input, got])).toEqual(results.map(({ input, want }) => [input, want]));
    });
  }
});

// README의 parseEvent 예: `parseEvent('…');` 바로 다음 줄 `// { title: '…'`가 실제 제목과 같아야 한다
// README 코드 예를 읽는 정규식. 아래 describe들과 "모든 호출 줄이 검사된다" 안전망이 같은 것을 쓴다
const README_EXAMPLE = {
  // "parseEvent('다음주 금요일까지 보고서 제출'); // 설명\n// { title: '보고서 제출', ..."
  parseEvent: /^parseEvent\('([^']+)'\);.*\n\/\/ \{ title: '([^']*)'/gm,
  // "parse('매주 월수금 오전 7시 운동')?.recurrence?.rrule;  // every … → 'FREQ=WEEKLY;BYDAY=MO,WE,FR'"
  rrule: /^parse\('([^']+)'\)\?\.recurrence\?\.rrule;.*'([^']+)'$/gm,
  // "const r = parse('3시에 보자');" 다음 빈 줄 하나 뒤의 "r.date;      // 오늘 15:00" 줄들
  result: /^const r = parse\('([^']+)'\);.*\n\n((?:r\.\w+;\s*\/\/.*\n)+)/gm,
  // "toICS(parseEvent('다음달까지 매주 월요일 9시 팀 회의', { timezone: 'Asia/Seoul' }), { timezone: 'Asia/Seoul' });\n// BEGIN:VCALENDAR ..."
  toICS: /^toICS\(parseEvent\('([^']+)', \{ timezone: '([^']+)' \}\), \{ timezone: '([^']+)' \}\);\n\/\/ (.+)$/gm,
  // "parse('내일 오후 3시', { timezone: 'Asia/Seoul' }); // 서울 기준 오후 3시"
  timezone: /^parse\('([^']+)', \{ timezone: '([^']+)' \}\); \/\/ (.+)$/gm,
  // "parse('다음 주', { referenceDate: ref, ranges: true }); // date: 11-02(월), end: 11-08(일) 23:59, grain: 'week'"
  // "parse('내일 3시', { referenceDate: ref })?.grain;       // 'time'"
  ranges: /^parse\('([^']+)', \{ referenceDate: ref(, ranges: true)? \}\)(\?\.grain)?;\s*\/\/ (.+)$/gm,
  // "parseChange('하루 당기자', { referenceDate: ref });   // shift -1일"
  parseChange: /^parseChange\('([^']+)', \{ referenceDate: ref \}\);\s*\/\/ (.+)$/gm,
};
// g 정규식의 exec는 lastIndex를 기억하므로 첫 매치는 matchAll로 꺼낸다
const firstMatch = (re: RegExp, md: string) => [...md.matchAll(re)][0] ?? null;

describe('README parseEvent 예', () => {
  for (const file of ['README.md', 'README.en.md']) {
    it(`${file}: 적힌 제목이 실제 제목과 같다`, async () => {
      const { parseEvent } = await import('../src/index.js');
      const md = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
      const pairs = [...md.matchAll(README_EXAMPLE.parseEvent)];
      expect(pairs.length).toBeGreaterThanOrEqual(3);
      const ref = new Date(2026, 9, 30, 14);
      for (const [, input, title] of pairs) expect([input, parseEvent(input, { referenceDate: ref }).title]).toEqual([input, title]);
    });
  }
});

// README의 반복 일정 예: `parse('…')?.recurrence?.rrule; // '…'` 주석의 RRULE이 실제와 같아야 한다.
// 영문 README는 앞부분을 '...'로 줄여 쓰므로 그때는 끝부분만 비교한다
describe('README rrule 예', () => {
  const pairs = ['README.md', 'README.en.md'].flatMap((file) => {
    const md = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').replace(/\r/g, '');
    return [...md.matchAll(README_EXAMPLE.rrule)].map(([, input, rrule]) => ({ file, input, rrule }));
  });

  it('두 README에서 rrule 예가 7개 이상', () => expect(pairs.length).toBeGreaterThanOrEqual(7));
  for (const { file, input, rrule } of pairs) {
    it(`${file}: ${input}`, () => {
      const got = parse(input, { referenceDate: new Date(2026, 9, 30, 14) })?.recurrence?.rrule ?? 'recurrence 없음';
      if (rrule.startsWith('...')) expect(got.endsWith(rrule.slice(3)), `실제 ${got}, 적힘 ${rrule}`).toBe(true);
      else expect(got).toBe(rrule);
    });
  }
});

// README의 `const r = parse('…');` 예: 바로 아래 `r.date; // …`, `r.text`, `r.index`, `r.ambiguity` 주석이 실제와 같아야 한다.
// 날짜는 "2026-11-04 19:00" 또는 "오늘/today 15:00", "내일/tomorrow 03:00" (기준 2026-10-30)
const DAY_WORDS: Record<string, string> = { 오늘: '2026-10-30', today: '2026-10-30', 내일: '2026-10-31', tomorrow: '2026-10-31' };
// "오늘 15:00 (설명)" → "2026-10-30 15:00"
function readDocDate(s: string): string {
  const m = /^(\d{4}-\d{2}-\d{2}|오늘|today|내일|tomorrow) (\d{2}:\d{2})/.exec(s.trim());
  return m ? `${DAY_WORDS[m[1]] ?? m[1]} ${m[2]}` : `못 읽음: ${s}`;
}
const at = (d: Date) => `${ymd(d)} ${hm(d)}`;

describe('README parse 결과 예', () => {
  const ref = new Date(2026, 9, 30, 14);
  for (const file of ['README.md', 'README.en.md']) {
    const md = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').replace(/\r/g, '');
    const blocks = [...md.matchAll(README_EXAMPLE.result)];
    it(`${file}: parse 결과 예가 2개 이상`, () => expect(blocks.length).toBeGreaterThanOrEqual(2));
    for (const [, input, lines] of blocks) {
      it(`${file}: ${input}`, () => {
        const r = parse(input, { referenceDate: ref });
        expect(r).not.toBeNull();
        // "r.ambiguity; // { reason: 'meridiem', alternatives: [내일 03:00] }"
        for (const [, field, comment] of lines.matchAll(/^r\.(\w+);\s*\/\/ (.*)$/gm)) {
          if (field === 'date') expect([field, at(r!.date)]).toEqual([field, readDocDate(comment)]);
          else if (field === 'text') expect([field, `'${r!.text}'`]).toEqual([field, comment]);
          else if (field === 'index') expect([field, String(r!.index)]).toEqual([field, comment]);
          else if (field === 'ambiguity') {
            const m = /reason: '([\w-]+)', alternatives: \[(.*)\]/.exec(comment);
            const want = m && { reason: m[1], alternatives: m[2] ? m[2].split(', ').map(readDocDate) : [] };
            expect({ reason: r!.ambiguity?.reason, alternatives: r!.ambiguity?.alternatives.map(at) }).toEqual(want);
          } else throw new Error(`검사하지 않는 필드: r.${field}`);
        }
      });
    }
  }
});

// README의 toICS 예: "// BEGIN:VCALENDAR ... SUMMARY:팀 회의 ... DTSTART;…" 의 ' ... '로 나눈 조각이 실제 결과에 다 들어 있어야 한다
describe('README toICS 예', () => {
  for (const file of ['README.md', 'README.en.md']) {
    it(`${file}: 적힌 조각이 실제 .ics에 있다`, () => {
      const md = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').replace(/\r/g, '');
      // parseEvent에도 timezone을 넘겨야 서버 시간대와 상관없이 "9시"가 서울 9시다 (UTC 서버에서 깨졌던 예)
      const m = firstMatch(README_EXAMPLE.toICS, md);
      expect(m).not.toBeNull();
      // 기준 시각도 서울 2026-10-30 14:00 (= 05:00 UTC)로 고정
      const ev = parseEvent(m![1], { referenceDate: new Date(Date.UTC(2026, 9, 30, 5)), timezone: m![2] });
      const ics = toICS(ev, { timezone: m![3] });
      const pieces = m![4].split(' ...').map((s) => s.trim()).filter(Boolean);
      expect(pieces.length).toBeGreaterThanOrEqual(3);
      expect(pieces.filter((p) => !ics?.includes(p))).toEqual([]);
    });
  }
});

// README timezone 예: 주석에 적힌 도시와 시각이 그 시간대의 실제 벽시계와 같은지 (서버 시간대와 상관없이)
describe('README timezone 예', () => {
  const CITY: Record<string, string> = { 서울: 'Asia/Seoul', Seoul: 'Asia/Seoul' };
  for (const file of ['README.md', 'README.en.md']) {
    it(`${file}: 주석의 도시·시각이 실제와 같다`, () => {
      const md = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').replace(/\r/g, '');
      const m = firstMatch(README_EXAMPLE.timezone, md);
      expect(m).not.toBeNull();
      const [, input, timezone, comment] = m!;
      // "서울 기준 오후 3시" / "3 PM in Seoul" → 도시, 시(0~23)
      const ko = /^(\S+) 기준 (오전|오후) (\d+)시$/.exec(comment);
      const en = /^(\d+) (AM|PM) in (\S+)$/.exec(comment);
      const want = ko
        ? { zone: CITY[ko[1]], hour: (Number(ko[3]) % 12) + (ko[2] === '오후' ? 12 : 0) }
        : en
          ? { zone: CITY[en[3]], hour: (Number(en[1]) % 12) + (en[2] === 'PM' ? 12 : 0) }
          : { zone: '못 읽음', hour: -1 };
      // 기준 시각은 서울 2026-10-30 14:00 (= 05:00 UTC)
      const date = parse(input, { referenceDate: new Date(Date.UTC(2026, 9, 30, 5)), timezone })?.date;
      const hour = date ? Number(new Intl.DateTimeFormat('en-US', { timeZone: timezone, hour: 'numeric', hourCycle: 'h23' }).format(date)) : -1;
      expect({ zone: timezone, hour }).toEqual(want);
    });
  }
});

// README ranges·grain 예: 주석의 date·end(MM-DD, 23:59)·grain이 실제와 같아야 한다. README의 ref는 2026-10-30 0시
describe('README ranges 예', () => {
  const mmdd = (x: Date) => `${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  for (const file of ['README.md', 'README.en.md']) {
    it(`${file}: 주석의 date·end·grain이 실제와 같다`, () => {
      const md = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').replace(/\r/g, '');
      const rows = [...md.matchAll(README_EXAMPLE.ranges)];
      expect(rows.length).toBeGreaterThanOrEqual(4);
      for (const [, input, ranges, grainOnly, comment] of rows) {
        const r = parse(input, { referenceDate: new Date(2026, 9, 30), ranges: ranges !== undefined });
        if (grainOnly) {
          expect([input, `'${r?.grain}'`]).toEqual([input, comment.trim()]);
          continue;
        }
        const date = /date: (\d\d-\d\d)/.exec(comment)?.[1];
        const end = /end: (\d\d-\d\d)[^,]* 23:59/.exec(comment)?.[1];
        const grain = /grain: '(\w+)'/.exec(comment)?.[1];
        expect([input, r && mmdd(r.date)]).toEqual([input, date]);
        expect([input, r?.end && mmdd(r.end), r?.end?.getHours(), r?.end?.getMinutes()]).toEqual([input, end, 23, 59]);
        if (grain) expect([input, r?.grain]).toEqual([input, grain]);
      }
    });
  }
});

// README parseChange 예: 주석 "reschedule 10-30 15:00 → 10-30 16:00", "shift -1일", "cancel 11-02 08:00", "null"이
// 실제 결과를 같은 꼴로 적은 것과 같아야 한다. README의 ref는 2026-10-30 0시
describe('README parseChange 예', () => {
  const two = (n: number) => String(n).padStart(2, '0');
  const at = (r: ParseResult) =>
    `${two(r.date.getMonth() + 1)}-${two(r.date.getDate())}${r.hasTime ? ` ${two(r.date.getHours())}:${two(r.date.getMinutes())}` : ''}`;
  const words = (input: string): string => {
    const c = parseChange(input, { referenceDate: new Date(2026, 9, 30) });
    if (!c) return 'null';
    if (c.action === 'reschedule') return `reschedule ${c.from ? `${at(c.from)} ` : ''}→ ${at(c.to!)}`;
    if (c.action === 'cancel') return c.from ? `cancel ${at(c.from)}` : 'cancel';
    const n = c.delta!.days ?? c.delta!.minutes!;
    const amount = `${n > 0 ? '+' : ''}${n}${c.delta!.days !== undefined ? '일' : '분'}`;
    return c.from ? `shift ${amount} (${at(c.from)} → ${at(c.to!)})` : `shift ${amount}`;
  };
  for (const file of ['README.md', 'README.en.md']) {
    it(`${file}: 주석이 실제 결과와 같다`, () => {
      const md = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').replace(/\r/g, '');
      const rows = [...md.matchAll(README_EXAMPLE.parseChange)];
      expect(rows.length).toBeGreaterThanOrEqual(6);
      for (const [, input, comment] of rows) expect([input, words(input)]).toEqual([input, comment.trim()]);
    });
  }
});

// 안전망: 두 README 코드 블록의 parse·parseAll·parseDate·parseEvent·parseChange·toICS 호출 줄은 모두 위 README_EXAMPLE 중 하나로 읽혀야 한다.
// 새 예를 README에 넣고 검사를 안 붙이면 여기서 걸린다 (bash 블록은 제외)
describe('README 코드 예 안전망', () => {
  for (const file of ['README.md', 'README.en.md']) {
    it(`${file}: 모든 호출 줄이 실행 검사된다`, () => {
      const md = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').replace(/\r/g, '');
      // "```ts\n…\n```" → 블록 안 줄들
      const calls = [...md.matchAll(/^```(\w*)\n([\s\S]*?)^```$/gm)]
        .filter(([, lang]) => lang !== 'bash' && lang !== 'sh')
        .flatMap(([, , body]) => body.split('\n'))
        .filter((line) => /\b(?:parse|parseAll|parseDate|parseEvent|parseChange|toICS)\(/.test(line));
      // 각 정규식 매치의 첫 줄 = 검사되는 호출 줄
      const checked = new Set(Object.values(README_EXAMPLE).flatMap((re) => [...md.matchAll(re)].map((m) => m[0].split('\n')[0])));
      expect(calls.length).toBeGreaterThanOrEqual(10);
      expect(calls.filter((line) => !checked.has(line))).toEqual([]);
    });
  }
});

// README "읽을 수 있는 표현" 표: 쉼표로 나눈 예문을 그대로 넣으면 잡혀야 한다 (독자가 그대로 따라 해 볼 수 있게).
// 표 아래 "날짜가 아닌 말은 잡지 않습니다" 문장의 따옴표 예는 null이어야 한다
describe('README 표현 표', () => {
  const ref = new Date(2026, 9, 30, 14);
  const FILES = [
    // [파일, 표 머리, 예문 수 하한, 잡지 않는 말 문장]
    ['README.md', '| 분류 | 예 |', 90, '날짜가 아닌 말은 잡지'],
    ['README.en.md', '| Kind | Examples |', 65, "Phrases that aren't dates"],
  ] as const;
  for (const [file, head, min, negLine] of FILES) {
    const md = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').replace(/\r/g, '');
    const lines = md.split('\n');
    const start = lines.indexOf(head);
    const rows: string[] = [];
    for (let i = start + 2; start >= 0 && lines[i]?.startsWith('|'); i++) rows.push(lines[i]);
    // "| 시각 | 오후 3시, 3시 반, 15:30 |" → ['오후 3시', '3시 반', '15:30']. 괄호 안 쉼표("(3 AM today, not tomorrow)")에서는 나누지 않고, 끝의 "(설명)"은 뗀다
    const examples = rows.flatMap((row) => {
      const cell = /^\| .+? \| (.+) \|$/.exec(row)?.[1] ?? '';
      return cell.split(/, (?![^(]*\))/).map((e) => e.replace(/\s*\([^)]*\)$/, '').replaceAll('\\~', '~').trim());
    });

    it(`${file}: 표 예문이 ${min}개 이상`, () => expect(examples.length).toBeGreaterThanOrEqual(min));
    it(`${file}: 표 예문을 그대로 넣으면 모두 잡힌다`, () => {
      expect(examples.filter((e) => parse(e, { referenceDate: ref }) === null)).toEqual([]);
    });
    it(`${file}: 날짜가 아니라고 적은 말은 잡지 않는다`, () => {
      // '"3일 연속", "주 5일 근무" ... 날짜가 아닌 말은 잡지 않습니다.'
      const line = lines.find((l) => l.includes(negLine)) ?? '';
      const quoted = [...line.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
      expect(quoted.length).toBeGreaterThanOrEqual(3);
      expect(quoted.filter((q) => parse(q, { referenceDate: ref }) !== null)).toEqual([]);
    });
  }
});
