/**
 * Shared keyword regex and task-line metadata helpers for Logseq Style Tasks.
 * Keeps prefix/timestamp/priority stripping and alternation caching consistent
 * across keyword icons, sounds, priority shorthand, and todos: parent blocks.
 */

export const BOLD_TIME_STAMP_REGEX = /^\*\*\d{1,2}[:：]\d{2}\*\*\s*/;

export const INLINE_TIME_RANGE_REGEX =
  /^\d{1,2}[:：]\d{2}(?:\s*[-–~～]\s*\d{1,2}[:：]\d{2})?\s*/;

export const INLINE_PRIORITY_REGEX = /^\[#[ABC]\]\s*/;

const TASK_LINE_PREFIX_REGEX =
  /^\s*(?:>\s*)*(?:(?:#{1,6}|[-*+]|\d+[.)])\s+)?(?:\[[ xX/-]\]\s+)?(?:\*\*\d{1,2}[:：]\d{2}\*\*\s*)?/;

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Build a longest-first escaped alternation suitable for `(${alt})`. */
export function buildKeywordAlternation(keywords: readonly string[]): string {
  if (keywords.length === 0) return '';
  return keywords
    .slice()
    .sort((a, b) => b.length - a.length)
    .map(escapeRegex)
    .join('|');
}

/** Memoize a compiled regex builder keyed by the ordered keyword list. */
export function createKeywordRegexCache<T>(
  build: (alternation: string) => T,
): (keywords: readonly string[]) => T {
  let cachedKey: string | null = null;
  let cachedValue: T | undefined;
  return (keywords: readonly string[]): T => {
    const key = keywords.join('|');
    if (cachedKey !== key || cachedValue === undefined) {
      cachedKey = key;
      cachedValue = build(buildKeywordAlternation(keywords));
    }
    return cachedValue;
  };
}

/**
 * Strip list/quote/heading/checkbox prefixes, bold timestamps, inline priority
 * tags, and inline time ranges so only the task body remains for diffing.
 */
export function stripTaskPrefixAndMeta(text: string): string {
  return text
    .replace(TASK_LINE_PREFIX_REGEX, '')
    .replace(INLINE_PRIORITY_REGEX, '')
    .replace(INLINE_TIME_RANGE_REGEX, '')
    .replace(INLINE_PRIORITY_REGEX, '')
    .trim();
}
