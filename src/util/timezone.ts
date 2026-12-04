// IANA 시간대 변환. 런타임 의존성 없이 Intl만 쓴다.
//
// resolve.ts는 Date의 로컬 getter/setter로 계산한다. timezone 옵션이 있으면
// 기준 시각을 그 시간대의 벽시계 시각(로컬 필드가 같은 Date)으로 바꿔 계산하고,
// 결과의 벽시계 시각을 다시 실제 시점으로 되돌린다.

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    // 없는 시간대면 여기서 RangeError
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/** 시점 t에서 그 시간대의 벽시계 필드 */
function fieldsAt(t: number, timeZone: string): [number, number, number, number, number, number] {
  const parts: Record<string, number> = {};
  for (const p of formatter(timeZone).formatToParts(new Date(t))) {
    if (p.type !== 'literal') parts[p.type] = +p.value;
  }
  return [parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second];
}

/** 시점 t에서 그 시간대의 UTC 오프셋(ms). 서울 = +9h */
function offsetAt(t: number, timeZone: string): number {
  const [y, m0, d, h, mi, s] = fieldsAt(t, timeZone);
  return Date.UTC(y, m0, d, h, mi, s) - (t - (t % 1000));
}

/** 실제 시점 → 그 시간대의 벽시계 시각을 로컬 필드로 갖는 Date */
export function toWallClock(instant: Date, timeZone: string): Date {
  const [y, m0, d, h, mi, s] = fieldsAt(instant.getTime(), timeZone);
  return new Date(y, m0, d, h, mi, s, instant.getMilliseconds());
}

/** 로컬 필드를 그 시간대의 벽시계 시각으로 보고 → 실제 시점 */
export function fromWallClock(wall: Date, timeZone: string): Date {
  const asUtc = Date.UTC(
    wall.getFullYear(), wall.getMonth(), wall.getDate(),
    wall.getHours(), wall.getMinutes(), wall.getSeconds(), wall.getMilliseconds(),
  );
  // 오프셋은 시점에 따라 달라지므로(서머타임) 한 번 더 맞춘다
  const first = offsetAt(asUtc, timeZone);
  const second = offsetAt(asUtc - first, timeZone);
  return new Date(asUtc - second);
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * 시점을 ISO 8601 로컬 시각 + 오프셋으로. 초는 쓰지 않는다 (파서가 분 단위까지만 만든다).
 * 시간대가 없으면 실행 환경의 시간대. 2026-10-30T14:00+09:00
 */
export function toISOWithOffset(instant: Date, timeZone?: string): string {
  const t = instant.getTime();
  const [y, m0, d, h, mi] = timeZone
    ? fieldsAt(t, timeZone)
    : [instant.getFullYear(), instant.getMonth(), instant.getDate(), instant.getHours(), instant.getMinutes()];
  const offsetMin = timeZone ? Math.round(offsetAt(t, timeZone) / 60000) : -instant.getTimezoneOffset();
  const sign = offsetMin < 0 ? '-' : '+';
  const abs = Math.abs(offsetMin);
  return `${y}-${pad(m0 + 1)}-${pad(d)}T${pad(h)}:${pad(mi)}${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}
