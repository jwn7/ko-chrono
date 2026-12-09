# ko-chrono &middot; [![npm](https://img.shields.io/npm/v/ko-chrono)](https://www.npmjs.com/package/ko-chrono) [![CI](https://github.com/jwn7/ko-chrono/actions/workflows/ci.yml/badge.svg)](https://github.com/jwn7/ko-chrono/actions/workflows/ci.yml) [![license](https://img.shields.io/npm/l/ko-chrono)](./LICENSE)

[한국어](./README.md) | English

`ko-chrono` finds dates and times in Korean sentences, like "다음주 화요일 오후 3시" (next Tuesday 3 PM), and turns them into `Date`. No runtime dependencies; works in the browser and Node.

[Try it in your browser](https://jwn7.github.io/ko-chrono/)

![playground demo](./docs/demo.gif)

## Why

[chrono-node](https://github.com/wanasit/chrono) has no Korean locale, and a few regexes stop being enough pretty quickly:

- Does "3시에 보자" (see you at 3) mean 3 AM?
- On a Friday, is "다음주 월요일" (Monday next week) 3 days away or 10?
- "내가 낼게" (I'll pay) contains 낼, slang for tomorrow. "다음주 일정" (next week's schedule) contains 일, as in Sunday. Neither is a date.

ko-chrono picks an answer for each of these, writes it down in [SPEC.md](./SPEC.md) and pins it with tests. When it isn't sure, it returns `null` or tells you the other reading.

## Install

```bash
npm install ko-chrono
```

## Examples

All results assume the reference time 2026-10-30 (Fri) 14:00.

Find a meeting time in a chat message. `text` and `index` tell you where it was.

```ts
import { parse } from 'ko-chrono';

const r = parse('그럼 다음주 수요일 저녁 7시에 강남에서 볼까?'); // "Then shall we meet in Gangnam next Wed at 7 PM?"

r.date;  // 2026-11-04 19:00
r.text;  // '다음주 수요일 저녁 7시'
r.index; // 3
```

Split a to-do line into a title and a time. Deadlines ("까지" = by) go into `end`.
Particles right after a date (에, 까지, 로, 이, 만, 이나, 랑…) and "또는" (or) between two dates are dropped from the title.

```ts
import { parseEvent } from 'ko-chrono';

parseEvent('다음주 금요일까지 보고서 제출'); // "Submit the report by next Friday"
// { title: '보고서 제출', end: 2026-11-06 23:59, hasTime: false, ... }

parseEvent('내일 오후 3시에 강남역에서 친구 만나기'); // "Meet a friend at Gangnam station tomorrow 3 PM"
// { title: '강남역에서 친구 만나기', date: 2026-10-31 15:00, hasTime: true }

parseEvent('월요일이나 화요일에 미팅'); // "Meeting on Monday or Tuesday"
// { title: '미팅', date: 2026-11-02 00:00, hasTime: false }
```

Recurrences come out as an [RRULE](https://icalendar.org/iCalendar-RFC-5545/3-8-5-3-recurrence-rule.html), and `toICS` builds an `.ics` file.

```ts
import { parse, parseEvent, toICS } from 'ko-chrono';

parse('매주 월수금 오전 7시 운동')?.recurrence?.rrule;  // every Mon/Wed/Fri 7 AM → 'FREQ=WEEKLY;BYDAY=MO,WE,FR'
parse('매달 마지막 주 금요일 회식')?.recurrence?.rrule; // last Friday of every month → 'FREQ=MONTHLY;BYDAY=-1FR'
parse('다음달까지 매주 월요일 9시')?.recurrence?.rrule; // every Monday 9 AM until next month → '...;UNTIL=20261130T235900'

toICS(parseEvent('다음달까지 매주 월요일 9시 팀 회의', { timezone: 'Asia/Seoul' }), { timezone: 'Asia/Seoul' });
// BEGIN:VCALENDAR ... SUMMARY:팀 회의 ... DTSTART;TZID=Asia/Seoul:20261102T090000 ...
```

When AM/PM is unclear, you get the default reading plus the alternative.

```ts
const r = parse('3시에 보자'); // "See you at 3"

r.date;      // today 15:00 (1-6 o'clock without AM/PM is read as PM)
r.ambiguity; // { reason: 'meridiem', alternatives: [tomorrow 03:00] }
```

If your server runs in UTC, pass `timezone`.

```ts
parse('내일 오후 3시', { timezone: 'Asia/Seoul' }); // 3 PM in Seoul
```

It also knows Korean public holidays and business days: substitute holidays, Labor Day and Constitution Day (public holidays since 2026), and scheduled election days. Only 2025\~2028 are covered (the lunar table); other years return `null`.

```ts
import { addBusinessDays, holidaysIn, isHoliday } from 'ko-chrono';

isHoliday(new Date(2026, 7, 17));                 // true (substitute for Liberation Day)
addBusinessDays(new Date(2026, 9, 2), 1);         // 2026-10-06 (skips the substitute holiday; today is not counted)
holidaysIn(2027)?.filter((h) => h.kind === 'substitute').length; // 7
isHoliday(new Date(2025, 0, 27), { extraHolidays: [new Date(2025, 0, 27)] }); // true (pass temporary holidays yourself)
```

You can also go the other way, from a date to Korean. Parsing the output gives back the same date.

```ts
import { format } from 'ko-chrono';

const ref = new Date(2026, 9, 30); // a Friday
format(new Date(2026, 9, 31), { referenceDate: ref }); // '내일' (tomorrow)
format(new Date(2026, 10, 3), { referenceDate: ref });  // '다음 주 화요일' (Tuesday next week)
format(new Date(2026, 9, 31, 15, 30), { referenceDate: ref }); // '내일 오후 3시 30분' (tomorrow 3:30 PM)
format(new Date(2026, 9, 1), { referenceDate: ref });   // '2026년 10월 1일' (past dates get the year)
format(new Date(2026, 9, 30, 2, 30), { referenceDate: ref, style: 'relative' }); // '2시간 30분 뒤' (in 2 hours 30 minutes)
```

Seconds are dropped. When daylight saving time ends, one hour happens twice (1 AM in the US). The words can't tell the two apart, so parsing gives back the first one.

By default "11월" (November) and "다음 주" (next week) give only the first day. Pass `ranges: true` to get the whole period. `grain` tells you the unit.

```ts
parse('다음 주', { referenceDate: ref, ranges: true }); // date: 11-02 (Mon), end: 11-08 (Sun) 23:59, grain: 'week'
parse('11월 초', { referenceDate: ref, ranges: true }); // date: 11-01, end: 11-10 23:59 (early/mid/late month = 1-10, 11-20, 21-end)
parse('올해', { referenceDate: ref, ranges: true });    // date: 01-01, end: 12-31 23:59, grain: 'year'
parse('이번 주 후반', { referenceDate: ref, ranges: true }); // date: 10-29 (Thu), end: 11-01 (Sun) 23:59 (early/mid/late week = Mon-Wed, Wed-Thu, Thu-Sun)
parse('앞으로 사흘 동안', { referenceDate: ref, ranges: true }); // date: 10-31, end: 11-02 23:59 (next 3 days, today not counted; only with ranges)
parse('지난 2주간', { referenceDate: ref, ranges: true }); // date: 10-16, end: 10-29 23:59 (past 2 weeks)
parse('내일 3시', { referenceDate: ref })?.grain;       // 'time'
```

Messages that change a plan go through `parseChange`. Moving (`reschedule`) gives the old `from` and new `to`, pushing or pulling (`shift`) gives the amount in `delta`, and `cancel` gives the cancelled `from`. Anything else is `null`. The examples below are "push 3 o'clock to 4", "move tomorrow's meeting to the day after", "Thursday instead of Friday", "push tomorrow's 3 PM meeting by an hour", "pull it a day earlier", "cancel Monday morning's meeting" and "see you at 3".

```ts
import { parseChange } from 'ko-chrono';

parseChange('3시에서 4시로 미루자', { referenceDate: ref });        // reschedule 10-30 15:00 → 10-30 16:00
parseChange('내일 회의 모레로 옮겨줘', { referenceDate: ref });     // reschedule 10-31 → 11-01
parseChange('금요일 말고 목요일에 보자', { referenceDate: ref });   // reschedule 10-30 → 11-05
parseChange('내일 3시 회의 1시간 미루자', { referenceDate: ref }); // shift +60분 (10-31 15:00 → 10-31 16:00)
parseChange('하루 당기자', { referenceDate: ref });                // shift -1일
parseChange('월요일 아침 회의 취소', { referenceDate: ref });       // cancel 11-02 08:00
parseChange('3시에 보자', { referenceDate: ref });                 // null
```

`from` and `to` have the same shape as `parse` results, so `text` and `hasTime` are there too. A new time with no date ("4시로") takes the date of the old one. Negations ("미루지 마", don't postpone) and "일찍" (early) without an amount are not changes.

## What it understands

| Kind | Examples |
|---|---|
| Relative days | 오늘 (today), 내일 (tomorrow), 모레, 글피, 그글피 (+4 days), 어제, 그저께, 그끄저께 (−3 days), 어젯밤 (last night), 엊저녁 (yesterday evening), 낼 3시 |
| N later / ago | 3일 뒤, 2주 전, 한 달 뒤, 한 시간 반 뒤, 30분 내로 |
| Weeks & weekdays | 다음주 화요일, 담주 월욜 (slang), 지난 금요일, 이번 주말, 11월 첫째 주 월요일 |
| Dates | 11월 5일, 2026-11-05, 11/5, 26.11.5, 11/3(화) |
| Months & years | 2015년 3월, 이번달 말, 이 달 초 (spaced), 다음달 중순, 내년 초, 연말, 내년 이맘때 |
| Times | 오후 3시, 3시 반, 15:30, 3pm, 정오, 자정, 점심, 퇴근 |
| Deadlines & ranges | 금요일까지, 3일 안에, 이번 주 안에, 12월까지 (end of December), 오늘부터 내일까지, 3\~5시, 오늘부터 3일간 |
| Business days | 영업일 기준 3일 이내 (within 3 business days), 3영업일 내, 주말 빼고 3일 뒤 (3 weekdays later), 다음 영업일 (next business day) |
| Holidays | 크리스마스, 설 연휴, 추석 전날, 부처님 오신 날, 음력 3월 3일 (lunar) |
| Business words | 금일, 익일, 차주 월요일, 익월 초, 금월 말까지 |
| Recurrence | 매일, 매주, 매주 월수금, 격주, 일주일마다, 2개월마다, 3일마다, 매달 15일, 매달 마지막 주 금요일, 다음달까지, 매주 수요일 총 8회 |
| Past tense | 새벽 3시에 깨서 못 잤어 (3 AM today, not tomorrow), 월요일에 만났어 (last Monday), 12월 1일에 이사했었어 (last December) |

Phrases that aren't dates, like "3일 연속" (3 days in a row), "주 5일 근무" (5 days a week) or "내가 낼게" (I'll pay), return `null`. The full rule set is in [SPEC.md](./SPEC.md) (Korean).

## API

| Function | Returns |
|---|---|
| `parse(text, options?)` | The first `ParseResult`, or `null` |
| `parseAll(text, options?)` | Every `ParseResult` in the sentence |
| `parseDate(text, options?)` | `parse(...)?.date` |
| `parseEvent(text, options?)` | `{ title, date, end?, interval?, hasTime, recurrence? }` |
| `parseChange(text, options?)` | `{ action: 'reschedule' \| 'shift' \| 'cancel', from?, to?, delta? }`, or `null` if it is not a change |
| `format(date, options?)` | Korean words ("내일 오후 3시"). Options: `referenceDate`, `time`, `style: 'relative'` |
| `holidaysIn(year, options?)` | That year's public holidays as `{ date, name, kind }[]`; `null` outside 2025\~2028 |
| `isHoliday(date, options?)`, `isBusinessDay(date, options?)` | `boolean`, or `null` for an unknown year. `extraHolidays` adds temporary holidays |
| `addBusinessDays(date, n, options?)`, `nextBusinessDay(date, options?)` | The date n business days later (today not counted), or `null` |

`ParseResult`

| Property | |
|---|---|
| `date` | The resolved time. Start of a range; the reference time for a deadline |
| `end` | End of a range, or the deadline |
| `interval` | When `end` is set, an ISO 8601 interval string: `'2026-10-30T14:00+09:00/2026-11-01T23:59+09:00'`. Handy as an LLM tool-call result or for other languages |
| `text`, `index` | The matched part of the sentence and its position |
| `hasTime` | Whether a time of day was given. If `false`, `date` is at `defaultHour` |
| `recurrence` | Recurrence info, including `rrule` |
| `ambiguity` | `{ reason, alternatives }` when the reading is unclear. reason is `meridiem`, `next-weekday`, `approximate-day` (엊그제, "a few days ago") or `approximate-time` |
| `grain` | Unit of the expression: `'time'` (내일 3시), `'day'` (내일), `'week'` (다음 주), `'month'` (11월), `'year'` (올해) |
| `tense` | `'past'` when the sentence is in the past tense ("3시에 만났어"). A bare time, weekday or month-day then resolves to the nearest past one instead of the next one |

Options

| Name | Default | |
|---|---|---|
| `referenceDate` | `new Date()` | What "tomorrow" and "next week" are relative to |
| `timezone` | runtime | IANA name such as `'Asia/Seoul'` |
| `weekStart` | `'monday'` | First day of the week |
| `defaultHour` | `0` | Hour used for dates without a time |
| `ranges` | `false` | If `true`, week, month and year expressions get an `end` (last day of the period, 23:59) |

## Using it with an LLM

LLMs often get "다음주 금요일" (next Friday) wrong even when given today's date. [examples/function-calling](./examples/function-calling) is a tool definition and handler for Claude, GPT or Gemini function calling: the model passes the user's words, ko-chrono does the date math, and `needsLLM` tells the model when it should decide (description in Korean).

## Test sentences

The 294 Korean test sentences and their expected dates are available as a [JSON dataset](./data/README.md) (description in Korean). Use it to score another parser or an LLM prompt against the same expectations.

## Contributing

If a sentence isn't recognised or is read wrong, please [open an issue](https://github.com/jwn7/ko-chrono/issues/new?template=sentence.yml). Korean or English is fine; real sentences help the most.

## License

[MIT](./LICENSE)
