// 예문 하나가 맞았는지 판정하는 곳. real-world·dataset·docs 테스트가 모두 이것을 쓴다.
// 기대값의 뜻(날짜 없음 = null, 마감 = date는 기준 시각·end는 마감)은 messenger.ts 머리 주석과 data/README.md에 있다.
import { parse } from '../../src/index.js';

/** 날짜·끝을 'YYYY-MM-DDTHH:mm' 벽시계로 적은 것. 날짜 표현이 없으면 둘 다 null */
export interface Answer {
  date: string | null;
  end: string | null;
}

// 'YYYY-MM-DDTHH:mm' → 로컬 Date. "2026-10-30T14:00" → [2026, 10, 30, 14, 0]
export const local = (s: string) => {
  const [y, m, d, h, min] = s.split(/[-T:]/).map(Number);
  return new Date(y, m - 1, d, h, min);
};

const p2 = (n: number) => String(n).padStart(2, '0');
const wall = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;

/** 예문을 기준 시각에 파싱해 기대값과 같은 꼴로 낸다. got과 want가 같으면 맞은 것 */
export function check(c: { text: string; date: string | null; end?: string | null }, ref: Date): { got: Answer; want: Answer } {
  const r = parse(c.text, { referenceDate: ref });
  const want: Answer = { date: c.date, end: c.end ?? null };
  // 기대 end가 없으면 실제 end는 보지 않는다
  const got: Answer = { date: r ? wall(r.date) : null, end: r?.end && want.end !== null ? wall(r.end) : null };
  return { got, want };
}

/** got과 want가 같은가 */
export const isRight = ({ got, want }: { got: Answer; want: Answer }) => got.date === want.date && got.end === want.end;
