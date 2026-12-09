/**
 * 날짜 → 한국어. parse의 반대 방향: format(d)를 다시 parse하면 d가 나오게 만든다 (왕복 성질).
 *
 * 왕복이 깨지는 꼴은 쓰지 않는다 (.loop/research/2026-12-05-format.md):
 * - 오전·오후 없는 1~6시는 parse가 오후로 읽으므로(규칙 20) 시각에는 늘 오전·오후를 붙인다. 0시는 "0시", 12시는 "낮 12시".
 * - 연도 없는 지난 월일은 parse가 내년으로 읽으므로(규칙 5) 기준일 앞의 날짜에는 연도를 붙인다.
 * - "다음 X요일"은 "다음 주 X요일"과 다를 수 있어(규칙 23) "다음 주 X요일"만 쓴다.
 */

export interface FormatOptions {
  /** 기준 시각 (기본: 지금). "내일", "다음 주"를 이 날 기준으로 고른다 */
  referenceDate?: Date;
  /** 시각을 쓸지. 기본: 0시 0분이 아니면 쓴다. 0시를 "0시"로 쓰려면 true */
  time?: boolean;
  /** 'calendar'(기본): "내일 오후 3시". 'relative': "3일 뒤", "2시간 뒤", "30분 전" */
  style?: 'calendar' | 'relative';
}

/**
 * @example format(new Date(2026, 9, 31, 15), { referenceDate: new Date(2026, 9, 30, 14) }) // '내일 오후 3시'
 */
export function format(date: Date, options: FormatOptions = {}): string {
  const ref = options.referenceDate ?? new Date();
  if (options.style === 'relative') return relativeWords(date, ref);
  const time =options.time ?? (date.getHours() !== 0 || date.getMinutes() !== 0);
  const day = dayWords(date, ref);
  return time ? `${day} ${clockWords(date)}` : day;
}

/**
 * 상대 말. 하루(24시간) 미만은 "2시간 30분 뒤"처럼 분까지, 그 이상은 달력 날짜 차이로 "3일 뒤".
 * "3일 뒤"를 parse하면 그날 0시가 나오므로 하루 이상은 날짜까지만 맞는다. 1분 미만 차이는 "지금" (parse는 못 읽는다)
 */
function relativeWords(date: Date, ref: Date): string {
  const minutes = Math.round((date.getTime() - ref.getTime()) / 60_000);
  const suffix = minutes > 0 ? '뒤' : '전';
  const abs = Math.abs(minutes);
  if (abs === 0) return '지금';
  if (abs < 24 * 60) {
    const h = Math.floor(abs / 60), m = abs % 60;
    return [h && `${h}시간`, m && `${m}분`].filter(Boolean).join(' ') + ` ${suffix}`;
  }
  return `${Math.abs(dayDiff(date, ref))}일 ${suffix}`;
}

/**
 * 시각 부분. 0시는 "0시", 12시는 "낮 12시" ("오전/오후 12시"는 자정·정오 둘 다로 읽힘).
 * 1~11시는 늘 오전·오후를 붙인다 (없으면 1~6시를 parse가 오후로 읽는다, 규칙 20). 분은 "30분"으로 쓴다("반" 대신)
 */
function clockWords(date: Date): string {
  const h = date.getHours(), m = date.getMinutes();
  const hour = h === 0 ? '0시' : h === 12 ? '낮 12시' : h < 12 ? `오전 ${h}시` : `오후 ${h - 12}시`;
  return m ? `${hour} ${m}분` : hour;
}

const DAY = 86_400_000;
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
// 그저께 ~ 모레만 쓴다. 글피·그끄저께는 덜 쓰는 말이라 "다음 주 월요일" 같은 주 표현을 먼저 쓴다
const NEAR: Record<number, string> = { [-2]: '그저께', [-1]: '어제', 0: '오늘', 1: '내일', 2: '모레' };

const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
/** 두 날짜 사이의 날 수. 서머타임으로 하루가 23·25시간인 날도 있어 반올림한다 */
const dayDiff = (a: Date, b: Date) => Math.round((midnight(a).getTime() - midnight(b).getTime()) / DAY);
/** 그 주 월요일 (주 시작은 월요일, 규칙 1) */
const mondayOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));

/** 날짜 부분: 오늘·내일 → 이번 주·다음 주·지난주 X요일 → M월 D일 → YYYY년 M월 D일 */
function dayWords(date: Date, ref: Date): string {
  const diff = dayDiff(date, ref);
  if (NEAR[diff] !== undefined) return NEAR[diff];
  const weeks = dayDiff(mondayOf(date), mondayOf(ref)) / 7;
  const weekday = `${WEEKDAYS[date.getDay()]}요일`;
  if (weeks === 0) return `이번 주 ${weekday}`;
  if (weeks === 1) return `다음 주 ${weekday}`;
  if (weeks === -1) return `지난주 ${weekday}`;
  const md = `${date.getMonth() + 1}월 ${date.getDate()}일`;
  // 연도 없는 월일은 parse가 "지났으면 내년"으로 읽으므로(규칙 5) 올해이면서 기준일 뒤일 때만 연도를 뺀다
  if (date.getFullYear() === ref.getFullYear() && diff > 0) return md;
  return `${date.getFullYear()}년 ${md}`;
}
