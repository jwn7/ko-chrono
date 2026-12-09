import type { Components, Fragment, Parser } from '../types.js';
import { parseKoreanNumber } from '../util/number.js';

type Unit = NonNullable<Components['span']>['unit'];

// 하루 단위 낱말: 이틀 = 2일 … 보름 = 15일, 일주일 = 1주
const WORDS: Record<string, [number, Unit]> = {
  이틀: [2, 'day'], 사흘: [3, 'day'], 나흘: [4, 'day'], 닷새: [5, 'day'], 엿새: [6, 'day'],
  이레: [7, 'day'], 열흘: [10, 'day'], 보름: [15, 'day'], 일주일: [1, 'week'],
};
const UNITS: Record<string, Unit> = { 일: 'day', 주: 'week', 주일: 'week', 달: 'month', 개월: 'month', 년: 'year' };

// "앞으로 사흘 동안", "향후 일주일", "앞으로 2주 동안", "앞으로 한 달", "최근 일주일", "지난 5년 동안", "지난 2주간"
// "지난"은 동안·간이 붙을 때만 ("지난 3일에 만났어"는 3일이라는 날짜일 수 있다)
const RE =
  /(?<![가-힣])(앞으로|향후|최근|지난)\s*(?:(\d+|[한두세네다섯여섯일곱여덟아홉열]+)\s*(일|주일|주|개월|달|년)|(이틀|사흘|나흘|닷새|엿새|이레|열흘|보름|일주일))(\s*(?:동안|간))?/g;

/** ranges 옵션에서만 쓰는 기간 표현. 오늘을 뺀 앞뒤 N단위 (계산은 resolve) */
export const span: Parser = (text) => {
  const out: Fragment[] = [];
  for (const m of text.matchAll(RE)) {
    if (m[1] === '지난' && !m[5]) continue;
    const [n, unit] = m[4] ? WORDS[m[4]] : [parseKoreanNumber(m[2]), UNITS[m[3]]];
    if (n == null || n < 1) continue;
    const dir = m[1] === '앞으로' || m[1] === '향후' ? 1 : -1;
    out.push({ text: m[0], index: m.index!, components: { span: { unit, n, dir } } });
  }
  return out;
};
