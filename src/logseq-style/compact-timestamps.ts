/**
 * Pure parser and formatter for compact inline display of standard `STARTED:`
 * and `CLOSED:` metadata lines. Leaves underlying Markdown files untouched.
 */

export const DEFAULT_COMPACT_TIMESTAMP_FORMAT = 'YYMMDD-HH:mm';

export interface ParsedMetadataTimestamp {
  kind: 'started' | 'closed';
  year: number;
  month: number;
  day: number;
  hours: number | null;
  minutes: number | null;
  raw: string;
}

export interface CompactTimestampDisplay {
  text: string;
  tooltip: string;
}

const WEEKDAY_ABBR = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const METADATA_TIMESTAMP_LINE_RE =
  /^\s*(?:>\s*)*(STARTED|CLOSED):\s*([[<](\d{4})-(\d{2})-(\d{2})(?:\s+(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun))?(?:\s+(\d{2}):(\d{2}))?(?:\s+(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun))?[\]>])\s*(?:\^[A-Za-z0-9-]+)?\s*$/i;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function isValidDateTime(
  year: number,
  month: number,
  day: number,
  hours: number | null,
  minutes: number | null,
): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const check = new Date(year, month - 1, day);
  if (
    check.getFullYear() !== year ||
    check.getMonth() !== month - 1 ||
    check.getDate() !== day
  ) {
    return false;
  }
  if (hours !== null && (hours < 0 || hours > 23)) return false;
  if (minutes !== null && (minutes < 0 || minutes > 59)) return false;
  return true;
}

/**
 * Parse a `STARTED:` or `CLOSED:` metadata line (including optional quote
 * prefixes and trailing block anchor). Returns null for any other line.
 */
export function parseMetadataTimestampLine(
  line: string,
): ParsedMetadataTimestamp | null {
  const match = METADATA_TIMESTAMP_LINE_RE.exec(line);
  if (!match) return null;

  const kind = match[1].toLowerCase() === 'started' ? 'started' : 'closed';
  const bracketed = match[2];
  const year = Number(match[3]);
  const month = Number(match[4]);
  const day = Number(match[5]);
  const hours = match[6] !== undefined ? Number(match[6]) : null;
  const minutes = match[7] !== undefined ? Number(match[7]) : null;

  if (!isValidDateTime(year, month, day, hours, minutes)) return null;

  return {
    kind,
    year,
    month,
    day,
    hours,
    minutes,
    raw: `${match[1].toUpperCase()}: ${bracketed}`,
  };
}

/**
 * Format a parsed timestamp according to `pattern`.
 * Supported tokens: `YYYY`, `YY`, `MM`, `M`, `DD`, `D`, `HH`, `H`, `mm`, `ddd`.
 * When the timestamp has no time component, time tokens and their leading
 * separator are stripped so no fake `00:00` is shown.
 */
export function formatCompactTimestamp(
  ts: ParsedMetadataTimestamp,
  pattern: string = DEFAULT_COMPACT_TIMESTAMP_FORMAT,
): string {
  let effective = pattern.trim() || DEFAULT_COMPACT_TIMESTAMP_FORMAT;
  const hasTime = ts.hours !== null && ts.minutes !== null;

  if (!hasTime) {
    effective = effective
      .replace(/[-T\s/:]*H{1,2}:mm/g, '')
      .replace(/[-T\s/:]*H{1,2}/g, '')
      .replace(/[-T\s/:]*mm/g, '')
      .trim();
  }

  const weekday =
    WEEKDAY_ABBR[new Date(ts.year, ts.month - 1, ts.day).getDay()];
  const hours = ts.hours ?? 0;
  const minutes = ts.minutes ?? 0;

  return effective.replace(
    /YYYY|YY|ddd|MM|DD|HH|mm|M|D|H/g,
    (token): string => {
      switch (token) {
        case 'YYYY':
          return String(ts.year);
        case 'YY':
          return pad2(ts.year % 100);
        case 'MM':
          return pad2(ts.month);
        case 'M':
          return String(ts.month);
        case 'DD':
          return pad2(ts.day);
        case 'D':
          return String(ts.day);
        case 'HH':
          return pad2(hours);
        case 'H':
          return String(hours);
        case 'mm':
          return pad2(minutes);
        case 'ddd':
          return weekday;
        default:
          return token;
      }
    },
  );
}

function isSameCalendarDay(
  a: ParsedMetadataTimestamp,
  b: ParsedMetadataTimestamp,
): boolean {
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

/**
 * Format a task's optional `STARTED:` / `CLOSED:` pair into a compact inline
 * label plus a full-detail tooltip showing the untouched source lines.
 */
export function formatCompactTimestampPair(
  started: ParsedMetadataTimestamp | null,
  closed: ParsedMetadataTimestamp | null,
  pattern: string = DEFAULT_COMPACT_TIMESTAMP_FORMAT,
): CompactTimestampDisplay | null {
  if (!started && !closed) return null;

  const effectivePattern = pattern.trim() || DEFAULT_COMPACT_TIMESTAMP_FORMAT;
  const tooltipLines: string[] = [];
  if (started) tooltipLines.push(started.raw);
  if (closed) tooltipLines.push(closed.raw);
  const tooltip = tooltipLines.join('\n');

  if (started && !closed) {
    return {
      text: `${formatCompactTimestamp(started, effectivePattern)} →`,
      tooltip,
    };
  }

  if (!started && closed) {
    return {
      text: `✓ ${formatCompactTimestamp(closed, effectivePattern)}`,
      tooltip,
    };
  }

  // Both started and closed are present.
  const s = started!;
  const c = closed!;
  const startedText = formatCompactTimestamp(s, effectivePattern);
  const patternHasTime = /H{1,2}|mm/.test(effectivePattern);

  let closedText: string;
  if (
    isSameCalendarDay(s, c) &&
    s.hours !== null &&
    s.minutes !== null &&
    c.hours !== null &&
    c.minutes !== null &&
    patternHasTime
  ) {
    const timeToken = effectivePattern.includes('HH') ? 'HH:mm' : 'H:mm';
    closedText = formatCompactTimestamp(c, timeToken);
  } else {
    closedText = formatCompactTimestamp(c, effectivePattern);
  }

  return {
    text: `${startedText} → ${closedText}`,
    tooltip,
  };
}
