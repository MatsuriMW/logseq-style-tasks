import {
  EditorState,
  Extension,
  RangeSetBuilder,
  StateField,
} from '@codemirror/state';
import {
  Decoration,
  DecorationSet,
  EditorView,
  WidgetType,
} from '@codemirror/view';
import { editorLivePreviewField, setTooltip } from 'obsidian';
import { refreshEditorDecorationsEffect } from '../utils/editor-refresh-effect';
import { getOwnedDateLineType } from '../utils/task-line-utils';
import {
  formatCompactTimestampPair,
  parseMetadataTimestampLine,
  type ParsedMetadataTimestamp,
} from './compact-timestamps';
import { BOLD_TIME_STAMP_REGEX, createKeywordRegexCache } from './syntax';

export interface CompactTimestampConfig {
  keywords: string[];
  format: string;
}

class CompactTimestampWidget extends WidgetType {
  constructor(
    readonly text: string,
    readonly tooltip: string,
    readonly revealPos: number,
  ) {
    super();
  }

  eq(other: CompactTimestampWidget): boolean {
    return (
      other.text === this.text &&
      other.tooltip === this.tooltip &&
      other.revealPos === this.revealPos
    );
  }

  toDOM(view: EditorView): HTMLElement {
    const el = createEl('code', {
      cls: 'tsq-compact-ts',
      text: this.text,
      attr: {
        'aria-label': this.tooltip.replace(/\n/g, '; '),
      },
    });
    setTooltip(el, this.tooltip);
    el.addEventListener('mousedown', (event: MouseEvent) => {
      event.preventDefault();
      view.dispatch({
        selection: { anchor: this.revealPos },
      });
      view.focus();
    });
    return el;
  }

  ignoreEvent(): boolean {
    return true;
  }
}

interface OwnedTimestampLine {
  lineNumber: number;
  from: number;
  to: number;
  parsed: ParsedMetadataTimestamp;
}

const TASK_PREFIX_RE =
  /^([ \t]*(?:>[ \t]*)*)(?:(?:[-*+]|\d+[.)])[ \t]+(?:\[.\][ \t]+)?|(#{1,6}[ \t]+)|(\[\^\d+\]:[ \t]+))?(.*)$/;

function selectionIntersectsRange(
  state: EditorState,
  from: number,
  to: number,
): boolean {
  for (const range of state.selection.ranges) {
    if (range.from <= to && range.to >= from) {
      return true;
    }
  }
  return false;
}

function getTaskIndentIfTaskLine(
  lineText: string,
  keywordRe: RegExp,
): string | null {
  const match = TASK_PREFIX_RE.exec(lineText);
  if (!match) return null;
  const rest = match[4].replace(BOLD_TIME_STAMP_REGEX, '');
  if (!keywordRe.test(rest)) return null;
  const quoteOrIndent = match[1];
  const headingPrefix = match[2];
  const footnotePrefix = match[3];
  if (footnotePrefix && quoteOrIndent.trim() === '') return '';
  return headingPrefix && quoteOrIndent.trim() === ''
    ? headingPrefix
    : quoteOrIndent;
}

/**
 * Collect owned `STARTED:` / `CLOSED:` lines immediately belonging to a task.
 * Walks past sibling `SCHEDULED:`, `DEADLINE:`, `DESCRIPTION:` lines and
 * `:PROPERTIES: ... :END:` drawers without swallowing them.
 */
function collectOwnedTimestamps(
  state: EditorState,
  taskLineNumber: number,
  taskIndent: string,
): OwnedTimestampLine[] {
  const doc = state.doc;
  const collected: OwnedTimestampLine[] = [];
  const maxLine = Math.min(doc.lines, taskLineNumber + 12);
  let inPropertiesDrawer = false;

  for (let n = taskLineNumber + 1; n <= maxLine; n++) {
    const line = doc.line(n);
    const trimmed = line.text.replace(/^(?:[ \t]*>[ \t]*)*/, '').trim();

    if (inPropertiesDrawer) {
      if (trimmed === ':END:') {
        inPropertiesDrawer = false;
      }
      continue;
    }
    if (trimmed === ':PROPERTIES:') {
      inPropertiesDrawer = true;
      continue;
    }
    if (trimmed.length === 0) break;

    const dateType = getOwnedDateLineType(line.text, taskIndent);
    if (dateType === 'started' || dateType === 'closed') {
      const parsed = parseMetadataTimestampLine(line.text);
      if (parsed) {
        collected.push({
          lineNumber: n,
          from: line.from,
          to: line.to,
          parsed,
        });
      }
      continue;
    }

    if (
      dateType === 'scheduled' ||
      dateType === 'deadline' ||
      trimmed.startsWith('DESCRIPTION:')
    ) {
      continue;
    }

    break;
  }

  return collected;
}

function buildCompactTimestampDecorations(
  state: EditorState,
  getConfig: () => CompactTimestampConfig | null,
  getKeywordRegex: (keywords: string[]) => RegExp,
): DecorationSet {
  const config = getConfig();
  if (!config || config.keywords.length === 0) {
    return Decoration.none;
  }
  const isLivePreview = state.field(editorLivePreviewField, false);
  if (!isLivePreview) {
    return Decoration.none;
  }

  const keywordRe = getKeywordRegex(config.keywords);
  const builder = new RangeSetBuilder<Decoration>();
  const doc = state.doc;
  const totalLines = doc.lines;

  for (let lineNo = 1; lineNo <= totalLines; lineNo++) {
    const taskLine = doc.line(lineNo);
    const taskIndent = getTaskIndentIfTaskLine(taskLine.text, keywordRe);
    if (taskIndent === null) continue;

    const tsLines = collectOwnedTimestamps(state, lineNo, taskIndent);
    if (tsLines.length === 0) continue;

    const lastTsLine = tsLines[tsLines.length - 1];
    // Expand raw lines whenever any selection range touches the task block.
    if (selectionIntersectsRange(state, taskLine.from, lastTsLine.to)) {
      lineNo = lastTsLine.lineNumber;
      continue;
    }

    let started: ParsedMetadataTimestamp | null = null;
    let closed: ParsedMetadataTimestamp | null = null;
    for (const entry of tsLines) {
      if (entry.parsed.kind === 'started' && !started) started = entry.parsed;
      if (entry.parsed.kind === 'closed' && !closed) closed = entry.parsed;
    }

    const display = formatCompactTimestampPair(started, closed, config.format);
    if (!display) continue;

    const widget = new CompactTimestampWidget(
      display.text,
      display.tooltip,
      tsLines[0].from,
    );

    if (tsLines[0].lineNumber === taskLine.number + 1) {
      // Absorb contiguous STARTED/CLOSED lines immediately after the task line.
      let contiguousEnd = 0;
      while (
        contiguousEnd + 1 < tsLines.length &&
        tsLines[contiguousEnd + 1].lineNumber ===
          tsLines[contiguousEnd].lineNumber + 1
      ) {
        contiguousEnd++;
      }
      builder.add(
        taskLine.to,
        tsLines[contiguousEnd].to,
        Decoration.replace({ widget }),
      );
      for (let i = contiguousEnd + 1; i < tsLines.length; i++) {
        builder.add(tsLines[i].from - 1, tsLines[i].to, Decoration.replace({}));
      }
    } else {
      // A SCHEDULED/DEADLINE/DESCRIPTION line sits between the task line and
      // the first timestamp: place the pill inline and hide only timestamp lines.
      builder.add(
        taskLine.to,
        taskLine.to,
        Decoration.widget({ widget, side: 1 }),
      );
      for (const entry of tsLines) {
        builder.add(entry.from - 1, entry.to, Decoration.replace({}));
      }
    }

    lineNo = lastTsLine.lineNumber;
  }

  return builder.finish();
}

/**
 * CodeMirror 6 extension that renders `STARTED:` / `CLOSED:` lines inline on
 * the task line as a compact code chip in Live Preview. Source mode and
 * active cursor blocks always show the untouched Markdown lines.
 */
export function compactTimestampsExtension(
  getConfig: () => CompactTimestampConfig | null,
): Extension {
  const getKeywordRegex = createKeywordRegexCache(
    (alt) => new RegExp(`^(?:${alt})(?:\\s|$)`),
  );

  return StateField.define<DecorationSet>({
    create(state) {
      return buildCompactTimestampDecorations(
        state,
        getConfig,
        getKeywordRegex,
      );
    },
    update(deco, tr) {
      const modeChanged =
        tr.startState.field(editorLivePreviewField, false) !==
        tr.state.field(editorLivePreviewField, false);
      if (
        !tr.docChanged &&
        !tr.selection &&
        !modeChanged &&
        !tr.effects.some((effect) => effect.is(refreshEditorDecorationsEffect))
      ) {
        return deco;
      }
      return buildCompactTimestampDecorations(
        tr.state,
        getConfig,
        getKeywordRegex,
      );
    },
    provide(field) {
      return EditorView.decorations.from(field);
    },
  });
}
