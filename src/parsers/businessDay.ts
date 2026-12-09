import type { Components, Fragment, Parser } from '../types.js';
import { parseKoreanNumber } from '../util/number.js';

// "영업일 기준 3일 이내", "영업일로 5일 뒤", "주말 빼고 3일 뒤", "공휴일 빼고 이틀 뒤", "주말·공휴일 제외하고 5일 후"
// 뒤의 말: 뒤·후·이내·안에·안으로·내로·까지, "내"는 뒤에 한글이 붙지 않을 때만 ("3일 내 배송")
const PREFIXED =
  /(?<![가-힣])(영업일\s*(?:기준(?:으로)?|로)|(?:주말|공휴일|휴일)(?:\s*(?:이나|과|와|·|,|및)\s*(?:주말|공휴일|휴일))?\s*(?:빼고|제외(?:하고)?))\s*(?:(\d+|[일이삼사오육칠팔구십한두세네다섯여섯일곱여덟아홉열]+)\s*일|(이틀|사흘|나흘|닷새|엿새|이레|여드레|아흐레|열흘))\s*(?:쯤|정도)?\s*(뒤|후|이내|안에|안으로|내로|까지|내(?![가-힣]))/g;
// "3영업일 내 배송", "5영업일 이내", "2 영업일 후"
const COUNTED =
  /(\d+|[일이삼사오육칠팔구십한두세네다섯여섯일곱여덟아홉열]+)\s*영업일\s*(뒤|후|이내|안에|안으로|내로|까지|내(?![가-힣]))/g;
// "다음 영업일", "익영업일"
const NEXT = /(?<![가-힣])(?:다음\s*영업일|익영업일)/g;

const END = ['이내', '안에', '안으로', '내로', '까지', '내'];

/** 영업일 표현: dayOffset을 영업일(토·일·공휴일 제외) 또는 평일(토·일 제외) 수로 센다. 계산은 resolve가 한다 */
export const businessDay: Parser = (text) => {
  const out: Fragment[] = [];
  const push = (m: RegExpMatchArray, n: number | null, mode: Components['businessDays'], suffix: string | undefined) => {
    if (n == null || n < 1) return;
    const c: Components = { dayOffset: n, businessDays: mode };
    if (suffix && END.includes(suffix)) c.isEnd = true;
    out.push({ text: m[0], index: m.index!, components: c });
  };
  for (const m of text.matchAll(PREFIXED)) {
    // "주말 빼고"만 말하면 평일 수, 공휴일·영업일이 들어가면 공휴일도 뺀다
    const mode = /영업일|휴일/.test(m[1]) ? 'business' : 'weekday';
    push(m, parseKoreanNumber(m[2] ?? m[3]), mode, m[4]);
  }
  for (const m of text.matchAll(COUNTED)) push(m, parseKoreanNumber(m[1]), 'business', m[2]);
  for (const m of text.matchAll(NEXT)) push(m, 1, 'business', undefined);
  return out;
};
