import { Prec, type Extension } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import type { TaskParser } from '../../parser/task-parser';
import {
  isTaskMetadataLine,
  resolveEditorTaskTarget,
  type EditorLineReader,
} from '../../utils/editor-task-target';

const TASK_LIST_PREFIX_RE =
  /^([ \t]*(?:>[ \t]*)*)(?:([-*+])([ \t]+)|(\d+)([.)])([ \t]+))?/;

/**
 * Derive the line prefix to insert when pressing Enter at the end of a task
 * metadata line (`STARTED:`, `CLOSED:`, `SCHEDULED:`, `DEADLINE:`,
 * `DESCRIPTION:`) so the new line continues at the parent task's level instead
 * of inheriting 4+ spaces and triggering a Markdown indented code block.
 */
export function computeMetadataEnterPrefix(parentTaskLine: string): string {
  const match = TASK_LIST_PREFIX_RE.exec(parentTaskLine);
  if (!match) return '';

  const leading = match[1] ?? '';
  const bullet = match[2];
  const numbered = match[4];
  const numberedSep = match[5];

  if (bullet) {
    return `${leading}${bullet} `;
  }
  if (numbered && numberedSep) {
    return `${leading}${Number(numbered) + 1}${numberedSep} `;
  }
  if (leading.includes('>')) {
    return leading;
  }
  return '';
}

/**
 * Intercept Enter at the end of an owned task metadata line and continue at
 * the parent task's list/indentation level. Returns false everywhere else so
 * Obsidian's default Enter behavior remains untouched.
 */
export function handleTaskMetadataEnter(
  view: EditorView,
  getParser: () => TaskParser | null,
): boolean {
  const parser = getParser();
  if (!parser) return false;

  const { state } = view;
  if (state.selection.ranges.length !== 1 || !state.selection.main.empty) {
    return false;
  }

  const cursor = state.selection.main.head;
  const line = state.doc.lineAt(cursor);
  if (line.text.slice(cursor - line.from).trim() !== '') {
    return false;
  }

  if (!isTaskMetadataLine(line.text)) {
    return false;
  }

  const reader: EditorLineReader = {
    getLine: (index: number) =>
      index >= 0 && index < state.doc.lines
        ? state.doc.line(index + 1).text
        : '',
    lineCount: () => state.doc.lines,
  };

  const target = resolveEditorTaskTarget(reader, line.number - 1, parser);
  if (!target || !target.resolvedFromMetadata) {
    return false;
  }

  const nextPrefix = computeMetadataEnterPrefix(target.rawLine);
  view.dispatch({
    changes: {
      from: cursor,
      to: cursor,
      insert: `\n${nextPrefix}`,
    },
    selection: {
      anchor: cursor + 1 + nextPrefix.length,
    },
    scrollIntoView: true,
    userEvent: 'input',
  });
  return true;
}

/**
 * High-priority CodeMirror Enter keymap that runs before Obsidian's default
 * auto-indent handler solely on owned task metadata lines.
 */
export function taskMetadataEnterExtension(
  getParser: () => TaskParser | null,
): Extension {
  return Prec.high(
    keymap.of([
      {
        key: 'Enter',
        run: (view) => handleTaskMetadataEnter(view, getParser),
      },
    ]),
  );
}
