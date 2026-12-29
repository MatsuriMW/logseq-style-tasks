import type { Task } from '../types/task';
import { isTodosChild, withTodo } from '../logseq-style/todos-parent';
import { isDrawerEndLine } from './block-anchor';
import { escapeRegExp, TASK_TEXT_SOURCE } from './patterns';
import {
  getOwnedDateLineType,
  parseDescriptionLineInfo,
} from './task-line-utils';

/**
 * Minimal editor line source. `lineCount` is optional so callers and tests
 * that only expose `getLine` remain compatible during upward walks.
 */
export interface EditorLineReader {
  getLine(line: number): string;
  lineCount?: () => number;
}

/**
 * Structural parser contract used by editor target resolution so Layer 0
 * utilities stay free of runtime imports from `src/parser/`.
 */
export interface EditorTaskLineParser {
  readonly testRegex: RegExp;
  readonly headingRegex?: RegExp;
  readonly allKeywords: string[];
  parseLine(line: string, lineNumber: number, filePath: string): Task | null;
  parseLineAsTask?(
    line: string,
    lineNumber: number,
    filePath: string,
  ): Task | null;
}

export type TaskLineKind =
  'standard' | 'heading' | 'footnote' | 'bare-keyword' | 'todos-child';

export interface MatchedTaskLine {
  lineNumber: number;
  rawLine: string;
  /**
   * Line text suitable for `parser.parseLine` / `parseLineAsTask`. Matches
   * `rawLine` for standard/heading/footnote tasks, appends a trailing space
   * for bare keyword lines, and injects `TODO` for `todos:` children.
   */
  effectiveLine: string;
  kind: TaskLineKind;
  needsTrailingSpace: boolean;
}

export interface ResolvedEditorTaskTarget extends MatchedTaskLine {
  resolvedFromMetadata: boolean;
}

const DATE_LINE_PREFIX_RE = /^(SCHEDULED|DEADLINE|CLOSED|STARTED):/;
const QUOTED_DATE_LINE_PREFIX_RE =
  /^(>\s*)+(SCHEDULED|DEADLINE|CLOSED|STARTED):/;
const LEADING_QUOTE_OR_WS_RE = /^([ \t]*(?:>[ \t]*)*)(.*)$/;
const LEADING_QUOTE_PREFIX_RE = /^[ \t]*(?:>[ \t]*)+/;
const LEADING_WS_RE = /^[ \t]*/;
const HEADING_PREFIX_RE = /^#{1,6}\s+/;

function stripQuoteOrIndent(line: string): { prefix: string; body: string } {
  const match = LEADING_QUOTE_OR_WS_RE.exec(line);
  return {
    prefix: match?.[1] ?? '',
    body: match?.[2] ?? line,
  };
}

function isDrawerStartLine(line: string): boolean {
  return stripQuoteOrIndent(line).body.trim() === ':PROPERTIES:';
}

function isDrawerCloseLine(line: string): boolean {
  return isDrawerEndLine(stripQuoteOrIndent(line).body, 'markdown');
}

function matchesFootnoteTask(
  line: string,
  keywords: readonly string[],
): boolean {
  if (!line.startsWith('[^') || keywords.length === 0) return false;
  const escaped = keywords
    .filter((keyword) => keyword.length > 0)
    .map((keyword) => escapeRegExp(keyword))
    .join('|');
  if (!escaped) return false;
  const regex = new RegExp(
    `^\\[\\^\\d+\\]:\\s+(?:${escaped})\\s+${TASK_TEXT_SOURCE}$`,
  );
  return regex.test(line);
}

/**
 * True when `line` is a standard task metadata line (`SCHEDULED:`,
 * `DEADLINE:`, `CLOSED:`, `STARTED:`, or `DESCRIPTION:`).
 */
export function isTaskMetadataLine(line: string): boolean {
  const trimmed = line.trimStart();
  if (
    DATE_LINE_PREFIX_RE.test(trimmed) ||
    QUOTED_DATE_LINE_PREFIX_RE.test(trimmed)
  ) {
    return true;
  }
  return parseDescriptionLineInfo(line) !== null;
}

/**
 * Match a single editor line against all task syntaxes supported by the editor
 * (standard, heading, dynamic footnote, bare keyword, and `todos:` children).
 */
export function matchTaskLineAt(
  source: EditorLineReader,
  lineNumber: number,
  parser: EditorTaskLineParser,
): MatchedTaskLine | null {
  if (lineNumber < 0) return null;
  const rawLine = source.getLine(lineNumber);
  if (typeof rawLine !== 'string') return null;

  if (parser.headingRegex?.test(rawLine)) {
    return {
      lineNumber,
      rawLine,
      effectiveLine: rawLine,
      kind: 'heading',
      needsTrailingSpace: false,
    };
  }

  if (parser.testRegex.test(rawLine)) {
    return {
      lineNumber,
      rawLine,
      effectiveLine: rawLine,
      kind: 'standard',
      needsTrailingSpace: false,
    };
  }

  if (matchesFootnoteTask(rawLine, parser.allKeywords)) {
    return {
      lineNumber,
      rawLine,
      effectiveLine: rawLine,
      kind: 'footnote',
      needsTrailingSpace: false,
    };
  }

  if (
    rawLine.length > 0 &&
    !/\s$/.test(rawLine) &&
    parser.testRegex.test(`${rawLine} `)
  ) {
    return {
      lineNumber,
      rawLine,
      effectiveLine: `${rawLine} `,
      kind: 'bare-keyword',
      needsTrailingSpace: true,
    };
  }

  if (isTodosChild((n) => source.getLine(n), lineNumber, parser.allKeywords)) {
    return {
      lineNumber,
      rawLine,
      effectiveLine: withTodo(rawLine),
      kind: 'todos-child',
      needsTrailingSpace: false,
    };
  }

  return null;
}

function getTaskIndentForOwnership(candidate: MatchedTaskLine): string {
  if (candidate.kind === 'heading') {
    return HEADING_PREFIX_RE.exec(candidate.rawLine)?.[0] ?? '';
  }
  if (candidate.kind === 'footnote') {
    return '';
  }
  return (
    LEADING_QUOTE_PREFIX_RE.exec(candidate.rawLine)?.[0] ??
    LEADING_WS_RE.exec(candidate.rawLine)?.[0] ??
    ''
  );
}

function isInsideClosedDrawer(
  source: EditorLineReader,
  lineNumber: number,
): boolean {
  const current = source.getLine(lineNumber);
  if (typeof current !== 'string' || current.trim() === '') return false;

  // Locate opening :PROPERTIES: upward.
  let openLine = -1;
  if (isDrawerStartLine(current)) {
    openLine = lineNumber;
  } else {
    for (let i = lineNumber - 1; i >= 0; i--) {
      const prev = source.getLine(i);
      if (typeof prev !== 'string' || prev.trim() === '') return false;
      if (isDrawerStartLine(prev)) {
        openLine = i;
        break;
      }
      if (isDrawerCloseLine(prev)) return false;
      if (!prev.includes(':')) return false;
    }
  }
  if (openLine < 0) return false;

  // Confirm matching closing :END: downward.
  if (isDrawerCloseLine(current)) return true;
  const maxLines = source.lineCount ? source.lineCount() : undefined;
  for (let i = lineNumber + 1; maxLines === undefined || i < maxLines; i++) {
    const next = source.getLine(i);
    if (typeof next !== 'string' || next === '') {
      if (maxLines === undefined) return false;
      continue;
    }
    if (isDrawerCloseLine(next)) return true;
    if (isDrawerStartLine(next)) return false;
    if (next.trim() !== '' && !next.includes(':')) return false;
  }
  return false;
}

function findMatchingDrawerStart(
  source: EditorLineReader,
  endLine: number,
): number {
  for (let i = endLine - 1; i >= 0; i--) {
    const prev = source.getLine(i);
    if (typeof prev !== 'string' || prev.trim() === '') return -1;
    if (isDrawerStartLine(prev)) return i;
    if (isDrawerCloseLine(prev)) return -1;
    if (!prev.includes(':')) return -1;
  }
  return -1;
}

function findOwnedDrawerEnd(
  source: EditorLineReader,
  startLine: number,
  taskIsQuoted: boolean,
  taskQuotePrefix: string,
): number {
  const startLineText = source.getLine(startLine);
  if (typeof startLineText !== 'string' || !isDrawerStartLine(startLineText)) {
    return -1;
  }
  const { prefix } = stripQuoteOrIndent(startLineText);
  if (taskIsQuoted && !prefix.includes('>')) return -1;
  if (taskQuotePrefix && !prefix.includes(taskQuotePrefix.trim())) {
    return -1;
  }
  if (!taskIsQuoted && prefix.includes('>')) return -1;

  const maxLines = source.lineCount ? source.lineCount() : undefined;
  for (let k = startLine + 1; maxLines === undefined || k < maxLines; k++) {
    const inner = source.getLine(k);
    if (typeof inner !== 'string') return -1;
    if (isDrawerCloseLine(inner)) return k;
    if (inner === '' && maxLines === undefined) return -1;
    if (inner.trim() !== '' && !inner.includes(':')) return -1;
  }
  return -1;
}

function isOwnedMetadataRange(
  source: EditorLineReader,
  candidate: MatchedTaskLine,
  endLine: number,
): boolean {
  const taskIndent = getTaskIndentForOwnership(candidate);
  const taskIsQuoted = taskIndent.includes('>');
  const taskQuotePrefix = taskIndent.match(/(?:>[ \t]*)+/)?.[0] ?? '';

  for (let j = candidate.lineNumber + 1; j <= endLine; j++) {
    const line = source.getLine(j);
    if (typeof line !== 'string') return false;
    if (line.trim() === '') continue;

    if (isDrawerStartLine(line)) {
      const closedAt = findOwnedDrawerEnd(
        source,
        j,
        taskIsQuoted,
        taskQuotePrefix,
      );
      if (closedAt < 0) return false;
      j = closedAt;
      continue;
    }

    if (getOwnedDateLineType(line, taskIndent) !== null) {
      continue;
    }

    if (parseDescriptionLineInfo(line) !== null) {
      if (taskIsQuoted && !line.startsWith('>')) return false;
      continue;
    }

    return false;
  }

  return true;
}

/**
 * Find the 0-based line index of the last contiguous metadata line owned by
 * `task` (date lines, `DESCRIPTION:`, or closed `:PROPERTIES:` drawers).
 * Stops at blank lines and non-metadata lines; returns `task.lineNumber` when
 * the task has no owned metadata immediately below it.
 */
export function findTaskMetadataBlockEnd(
  source: EditorLineReader,
  task: MatchedTaskLine,
): number {
  const taskIndent = getTaskIndentForOwnership(task);
  const taskIsQuoted = taskIndent.includes('>');
  const taskQuotePrefix = taskIndent.match(/(?:>[ \t]*)+/)?.[0] ?? '';
  const maxLines = source.lineCount ? source.lineCount() : undefined;
  let lastOwnedLine = task.lineNumber;

  for (
    let j = task.lineNumber + 1;
    maxLines === undefined || j < maxLines;
    j++
  ) {
    const line = source.getLine(j);
    if (typeof line !== 'string' || line.trim() === '') {
      break;
    }

    if (isDrawerStartLine(line)) {
      const closedAt = findOwnedDrawerEnd(
        source,
        j,
        taskIsQuoted,
        taskQuotePrefix,
      );
      if (closedAt < 0) break;
      lastOwnedLine = closedAt;
      j = closedAt;
      continue;
    }

    if (getOwnedDateLineType(line, taskIndent) !== null) {
      lastOwnedLine = j;
      continue;
    }

    if (parseDescriptionLineInfo(line) !== null) {
      if (taskIsQuoted && !line.startsWith('>')) break;
      lastOwnedLine = j;
      continue;
    }

    break;
  }

  return lastOwnedLine;
}

/**
 * Resolve the owning task for an editor cursor line. Handles task lines
 * directly and walks upward through owned metadata lines and closed
 * `:PROPERTIES:` drawers.
 */
export function resolveEditorTaskTarget(
  source: EditorLineReader,
  cursorLine: number,
  parser: EditorTaskLineParser | null | undefined,
): ResolvedEditorTaskTarget | null {
  if (!parser || cursorLine < 0) return null;

  const direct = matchTaskLineAt(source, cursorLine, parser);
  if (direct) {
    return {
      ...direct,
      resolvedFromMetadata: false,
    };
  }

  const line = source.getLine(cursorLine);
  if (typeof line !== 'string') return null;

  const startsInDrawer = isInsideClosedDrawer(source, cursorLine);
  if (!isTaskMetadataLine(line) && !startsInDrawer) {
    return null;
  }

  let walkStart = cursorLine - 1;
  if (startsInDrawer && !isDrawerStartLine(line)) {
    const drawerStart = isDrawerCloseLine(line)
      ? findMatchingDrawerStart(source, cursorLine)
      : (() => {
          for (let i = cursorLine - 1; i >= 0; i--) {
            const prev = source.getLine(i);
            if (isDrawerStartLine(prev)) return i;
          }
          return -1;
        })();
    if (drawerStart < 0) return null;
    walkStart = drawerStart - 1;
  }

  for (let i = walkStart; i >= 0; i--) {
    const prev = source.getLine(i);
    if (typeof prev !== 'string' || prev.trim() === '') break;

    if (isDrawerCloseLine(prev)) {
      const drawerStart = findMatchingDrawerStart(source, i);
      if (drawerStart < 0) break;
      i = drawerStart;
      continue;
    }

    const candidate = matchTaskLineAt(source, i, parser);
    if (candidate) {
      return isOwnedMetadataRange(source, candidate, cursorLine)
        ? { ...candidate, resolvedFromMetadata: true }
        : null;
    }

    if (!isTaskMetadataLine(prev)) {
      break;
    }
  }

  return null;
}

/**
 * Convenience wrapper returning the resolved task line number, or `cursorLine`
 * when the cursor is not on a task or its owned metadata.
 */
export function resolveTaskLineFromCursor(
  source: EditorLineReader,
  cursorLine: number,
  parser: EditorTaskLineParser | null | undefined,
): number {
  return (
    resolveEditorTaskTarget(source, cursorLine, parser)?.lineNumber ??
    cursorLine
  );
}
