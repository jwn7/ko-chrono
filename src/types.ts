export type WeekStart = 'monday' | 'sunday';

export interface ParseOptions {
  /** 기준 시각. 기본값: new Date() */
  referenceDate?: Date;
  /** 주의 시작 요일. "이번주/다음주" 계산 기준. 기본값: 'monday' */
  weekStart?: WeekStart;
  /** 시간이 명시되지 않았을 때 넣을 시(hour). 기본값: 0 (00:00) */
  defaultHour?: number;
  /**
   * "오후 3시"를 어느 시간대의 3시로 볼지. IANA 이름 ('Asia/Seoul', 'UTC', 'America/New_York').
   * 기본값: 실행 환경의 시간대. 서버(UTC)에서 한국 사용자 문장을 처리할 땐 'Asia/Seoul'을 넘긴다.
   * 없는 이름이면 RangeError.
   */
  timezone?: string;
  /**
   * 기간 표현("11월", "다음 주", "올해", "11월 초")의 end를 그 기간의 마지막 날 23:59로 채운다.
   * 기본값: false (지금처럼 시작만). 마감·구간·반복처럼 이미 end가 있는 결과는 바꾸지 않는다
   */
  ranges?: boolean;
}

/** resolve()가 쓰는 옵션. timezone은 parseAll()이 앞뒤에서 처리하므로 빠진다. */
export type ResolveOptions = Required<Omit<ParseOptions, 'timezone'>>;

/** 파서들이 추출하는 중간 결과. 날짜/시간 중 아는 것만 채운다. */
export interface Components {
  year?: number;
  month?: number; // 1-12
  day?: number;
  hour?: number; // 0-23
  minute?: number;
  /** 기준일로부터 일 단위 이동 (내일=+1) */
  dayOffset?: number;
  /** dayOffset을 달력 날이 아니라 영업일(토·일·공휴일 제외, 'business')이나 평일(토·일 제외, 'weekday')로 센다 */
  businessDays?: 'business' | 'weekday';
  /** 기준 주로부터 주 단위 이동 (다음주=+1) */
  weekOffset?: number;
  /** 0=일 … 6=토 (JS getDay 규약) */
  weekday?: number;
  /** "주말" 단독: 오늘이 토/일이면 오늘, 아니면 다가오는 토요일 */
  weekend?: boolean;
  /** "지난 금요일"(오늘 제외 과거) / "다음 금요일"(오늘 제외 미래) */
  weekdayDir?: 'past' | 'next';
  /** "1년 뒤", "내년 이맘때": 연/월/주 이동 시 기준일의 날짜를 유지 */
  sameDay?: boolean;
  /** "저녁", "아침"처럼 관례로 정한 시각 */
  approximate?: boolean;
  /** "엊그제"처럼 "며칠 전"을 어림한 날 (규칙 40) */
  approximateDay?: boolean;
  /** "내일 이 시간": 기준 시각의 시:분을 쓴다 */
  sameTime?: boolean;
  /** 음력 명절 (설날·추석·부처님 오신 날). 양력 날짜는 resolve가 util/lunarHolidays 표에서 찾는다 */
  lunar?: 'seollal' | 'chuseok' | 'buddha';
  /** "음력 3월 3일", "음력 윤5월 1일" */
  lunarDate?: { month: number; day: number; leap: boolean };
  /** "매주 월요일", "매달 15일": 반복 규칙 (rrule은 resolve가 만든다) */
  recur?: Omit<Recurrence, 'rrule'>;
  /** 연 단위 이동 (내년=+1). 지정되면 "지난 월일 → 내년" 규칙을 적용하지 않는다 */
  yearOffset?: number;
  /** 월 단위 이동 (다음달=+1) */
  monthOffset?: number;
  /** "올해 초", "연말": 해 안의 위치. monthPart와 함께 오며, ranges 옵션에서 그 달 전체(1월·12월)로 본다 */
  yearPart?: boolean;
  /** "앞으로 사흘 동안", "지난 5년 동안": 오늘을 뺀 앞(dir 1)·뒤(dir -1) N단위. ranges 옵션에서만 만든다 */
  span?: { unit: 'day' | 'week' | 'month' | 'year'; n: number; dir: 1 | -1 };
  /** 월 안의 위치: 초(1일)/중순(15일)/말(마지막날) */
  monthPart?: 'start' | 'middle' | 'end';
  /** 오전/오후 등이 명시됨 (15:30 같은 24시간 표기 포함). 시 범위의 끝을 맞출 때 쓴다 */
  meridiem?: boolean;
  /** "자정", "24시", "밤 12시": 날짜가 있으면 그 날의 끝(다음날 00:00) */
  midnight?: boolean;
  /** 시/분 단위 상대 이동 */
  hourOffset?: number;
  minuteOffset?: number;
  /** "3일간", "2주 동안", "3박 4일": 앞의 날짜부터 이어지는 기간. 날짜 없이 단독이면 null */
  durationDays?: number;
  durationMonths?: number;
  durationMinutes?: number;
  /** "N째 주": 1~5, 마지막은 -1. weekday가 있으면 그 달의 N번째 그 요일, 없으면 N번째 주 시작일 */
  nthWeek?: number;
  /** "이번 주 내내": 그 기간 전체. date는 시작, end는 기간의 끝 */
  whole?: boolean;
  /** 뒤따르는 말이 과거형 ("3시에 만났어"). 규칙 37: 가까운 미래가 아니라 가까운 과거를 고른다 */
  past?: boolean;
  /** 이 조각이 "~까지" 종료점인지 */
  isEnd?: boolean;
  /** 이 조각이 "~부터" 시작점인지 */
  isStart?: boolean;
}

export type Frequency = 'MINUTELY' | 'HOURLY' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

/** 반복 일정. 필드 이름과 값은 RFC 5545 RRULE을 따른다 */
export interface Recurrence {
  freq: Frequency;
  /** 몇 번째마다 (격주 = 2) */
  interval: number;
  /** 요일들. 0=일 … 6=토 */
  byWeekday?: number[];
  /** 매달 N번째 요일 ("마지막 주 금요일" = -1). byWeekday와 함께 쓴다 */
  byWeekdayNth?: number;
  /** 매달 며칠 (말일 = -1) */
  byMonthDay?: number;
  /** 매년 몇 월 */
  byMonth?: number;
  /** 마지막 발생 한도 ("다음달까지 매주 월요일" → 다음달 말일 23:59). count와 함께 오지 않는다 */
  until?: Date;
  /** 전체 횟수 ("총 8회", "10번 반복") */
  count?: number;
  /**
   * 'FREQ=WEEKLY;BYDAY=MO,WE,FR'. date를 DTSTART로 함께 쓰면 캘린더에 그대로 넣을 수 있다.
   * UNTIL은 date와 같은 벽시계 시각(floating time)으로 쓴다. 시각이 없으면 'UNTIL=20261130'처럼 날짜만.
   * DTSTART를 UTC나 TZID로 쓰는 캘린더 파일에는 toICS()가 UNTIL을 UTC로 바꿔 넣는다
   */
  rrule: string;
}

export interface Fragment {
  text: string;
  index: number;
  components: Components;
}

/**
 * 해석이 갈릴 수 있다는 표시 (규칙 31). 기본 해석은 결과의 date(마감이면 end)이고, 다른 후보가 alternatives.
 * - meridiem: 오전/오후 없는 시각 ("3시" → 15시, 후보 3시)
 * - next-weekday: "다음 토요일"이 이번 주의 다음 토요일인지 다음 주 토요일인지
 * - approximate-day: "엊그제"처럼 "며칠 전"을 이틀 전으로 어림한 날 (후보 없음)
 * - approximate-time: "저녁", "아침"처럼 관례로 정한 시각 (후보 없음)
 * 겹치면 meridiem → next-weekday → approximate-day → approximate-time 순으로 하나만 고른다.
 */
export interface Ambiguity {
  reason: 'meridiem' | 'next-weekday' | 'approximate-day' | 'approximate-time';
  alternatives: Date[];
}

/** 결과가 가리키는 시간의 단위. 'time'은 시각까지, 'day'는 하루, 'week'·'month'·'year'는 그 기간 전체 */
export type Grain = 'time' | 'day' | 'week' | 'month' | 'year';

export interface ParseResult {
  /** 해석된 시각 (구간이면 시작) */
  date: Date;
  /** 구간의 끝. "~까지", "A부터 B까지" 인 경우만 */
  end?: Date;
  /**
   * end가 있을 때 date~end를 ISO 8601 기간 문자열로. 오프셋은 timezone 옵션(없으면 실행 환경)의 것.
   * '2026-10-30T14:00+09:00/2026-11-01T23:59+09:00'. LLM 도구 호출이나 다른 언어로 넘길 때 쓴다
   */
  interval?: string;
  /** 입력에서 날짜로 인식된 부분 */
  text: string;
  /** 입력 내 위치 */
  index: number;
  /** 시간이 명시되었는지 */
  hasTime: boolean;
  /** 반복 일정이면 그 규칙. date는 기준 시각 이후 첫 발생 */
  recurrence?: Recurrence;
  /** 해석이 갈릴 수 있으면 그 이유와 다른 후보. 사용자에게 되묻거나 LLM에 넘길지 판단할 때 쓴다 */
  ambiguity?: Ambiguity;
  /** 뒤따르는 말이 과거형이면 'past' ("3시에 만났어"). 이때 연도·날짜 없는 표현은 가까운 과거로 해석한다 (규칙 37) */
  tense?: 'past';
  /** 표현의 단위: "내일 3시" → 'time', "내일" → 'day', "다음 주" → 'week', "11월" → 'month', "올해" → 'year' */
  grain?: Grain;
}

export type Parser = (text: string) => Fragment[];
