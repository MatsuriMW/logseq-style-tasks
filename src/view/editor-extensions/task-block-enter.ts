import { Prec, type Extension } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import type { TaskParser } from '../../parser/task-parser';
import {
  findTaskMetadataBlockEnd,
  isTaskMetadataLine,
  resolveEditorTaskTarget,
  type EditorLineReader,
} from '../../utils/editor-task-target';

const TASK_LIST_PREFIX_RE =
  /^([ \t]*(?:>[ \t]*)*)(?:([-*+])([ \t]+)|(\d+)([.)])([ \t]+))?/;

/**
 * Derive the line prefix to insert when pressing Enter at the end of a task
 * block (either on a task line with owned metadata or on an owned metadata
 * line) so the new line continues at the parent task's level instead of
 * splitting metadata lines or triggering a Markdown indented code block.
 */
export function computeTaskEnterContinuationPrefix(
  parentTaskLine: string,
): string {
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
 * Intercept Enter at the end of a task line that has owned metadata below it,
 * or at the end of an owned task metadata line (`STARTED:`, `CLOSED:`,
 * `SCHEDULED:`, `DEADLINE:`, `DESCRIPTION:`), and continue after the
 * contiguous metadata block at the parent task's list/indentation level.
 */
export function handleTaskBlockEnter(
  view: EditorView,
  getParser: () => TaskParser | null,
): boolean {
  if (view.composing) return false;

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

  const reader: EditorLineReader = {
    getLine: (index: number) =>
      index >= 0 && index < state.doc.lines
        ? state.doc.line(index + 1).text
        : '',
    lineCount: () => state.doc.lines,
  };

  const lineIndex = line.number - 1;
  const target = resolveEditorTaskTarget(reader, lineIndex, parser);
  if (!target) {
    return false;
  }

  const blockEndLineIndex = findTaskMetadataBlockEnd(reader, target);
  let insertLineIndex: number;

  if (!target.resolvedFromMetadata) {
    if (blockEndLineIndex <= target.lineNumber) {
      return false;
    }
    insertLineIndex = blockEndLineIndex;
  } else {
    if (!isTaskMetadataLine(line.text)) {
      return false;
    }
    insertLineIndex = Math.max(lineIndex, blockEndLineIndex);
  }

  const insertPos = state.doc.line(insertLineIndex + 1).to;
  const nextPrefix = computeTaskEnterContinuationPrefix(target.rawLine);
  view.dispatch({
    changes: {
      from: insertPos,
      to: insertPos,
      insert: `\n${nextPrefix}`,
    },
    selection: {
      anchor: insertPos + 1 + nextPrefix.length,
    },
    scrollIntoView: true,
    userEvent: 'input',
  });
  return true;
}

/**
 * High-priority CodeMirror Enter keymap that runs before Obsidian's default
 * auto-indent handler on task blocks with owned metadata.
 */
export function taskBlockEnterExtension(
  getParser: () => TaskParser | null,
): Extension {
  return Prec.high(
    keymap.of([
      {
        key: 'Enter',
        run: (view) => handleTaskBlockEnter(view, getParser),
      },
    ]),
  );
}
