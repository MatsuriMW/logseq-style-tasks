import type { Editor, MarkdownView } from 'obsidian';
import type { TaskParser } from '../parser/task-parser';
import type { Task } from '../types/task';
import type { KeywordManager } from '../utils/keyword-manager';
import {
  matchTaskLineAt,
  resolveEditorTaskTarget,
  type ResolvedEditorTaskTarget,
} from '../utils/editor-task-target';
import { relocateBlockAnchorInEditor } from '../utils/task-block-anchor';
import { findTaskBlockAnchor } from '../utils/task-block-anchor';
import {
  findDateLine,
  getDateLineIndent,
  getTaskIndent,
  isTableRow,
  parseTableCells,
} from '../utils/task-line-utils';
import type { TaskWriter } from './task-writer';

export interface EditorDateCommandDeps {
  getParser: () => TaskParser | null;
  getKeywordManager: () => KeywordManager;
  getTaskWriter: () => TaskWriter | null;
  parseTaskFromLine: (
    line: string,
    lineNumber: number,
    filePath: string,
  ) => Task | null;
}

export interface AddDateHooks {
  findExistingDateLine?: (
    editor: Editor,
    taskLineNumber: number,
    dateType: 'SCHEDULED' | 'DEADLINE',
    resolvedTarget?: ResolvedEditorTaskTarget,
  ) => number | null;
  insertDateLine?: (
    editor: Editor,
    taskLineNumber: number,
    dateType: 'SCHEDULED' | 'DEADLINE',
    resolvedTarget?: ResolvedEditorTaskTarget,
  ) => void;
  moveCursorToDateLine?: (editor: Editor, dateLineNumber: number) => void;
}

export type DatePickerTarget =
  | { kind: 'table'; task: Task }
  | { kind: 'line'; target: ResolvedEditorTaskTarget; task: Task };

/**
 * Owns editor date-line insertion/navigation and date-picker target
 * resolution so `Add scheduled/deadline date` and `Open scheduled/deadline
 * date picker` share one resolution path across standard, heading, footnote,
 * bare-keyword, `todos:` child, and table-cell tasks.
 */
export class EditorDateCommands {
  constructor(private readonly deps: EditorDateCommandDeps) {}

  handleAddDateAtLine(
    checking: boolean,
    lineNumber: number,
    editor: Editor,
    dateType: 'SCHEDULED' | 'DEADLINE',
    hooks?: AddDateHooks,
  ): boolean {
    const parser = this.deps.getParser();
    if (!parser) {
      return false;
    }

    const target = resolveEditorTaskTarget(editor, lineNumber, parser);
    if (!target) {
      return false;
    }

    if (checking) {
      return true;
    }

    let effectiveTarget = target;
    if (
      target.needsTrailingSpace &&
      editor.getLine(target.lineNumber) === target.rawLine
    ) {
      const endPos = { line: target.lineNumber, ch: target.rawLine.length };
      editor.replaceRange(' ', endPos, endPos);
      effectiveTarget = {
        ...target,
        rawLine: `${target.rawLine} `,
        effectiveLine: `${target.rawLine} `,
        needsTrailingSpace: false,
      };
    }

    const findExisting =
      hooks?.findExistingDateLine ??
      ((ed, taskLine, dt, resolved) =>
        this.findExistingDateLine(ed, taskLine, dt, resolved));
    const moveCursor =
      hooks?.moveCursorToDateLine ??
      ((ed, dl) => this.moveCursorToDateLine(ed, dl));
    const insert =
      hooks?.insertDateLine ??
      ((ed, taskLine, dt, resolved) =>
        this.insertDateLine(ed, taskLine, dt, resolved));

    const existingDateLine = findExisting(
      editor,
      effectiveTarget.lineNumber,
      dateType,
      effectiveTarget,
    );

    if (existingDateLine !== null) {
      moveCursor(editor, existingDateLine);
      return true;
    }

    insert(editor, effectiveTarget.lineNumber, dateType, effectiveTarget);
    return true;
  }

  findExistingDateLine(
    editor: Editor,
    taskLineNumber: number,
    dateType: 'SCHEDULED' | 'DEADLINE',
    resolvedTarget?: ResolvedEditorTaskTarget,
  ): number | null {
    const totalLines = editor.lineCount();
    const parser = this.deps.getParser();
    const taskLine =
      resolvedTarget?.effectiveLine ??
      (parser
        ? matchTaskLineAt(editor, taskLineNumber, parser)?.effectiveLine
        : undefined) ??
      editor.getLine(taskLineNumber);

    const task = parser?.parseLine(taskLine, taskLineNumber, '') ?? null;
    const taskIndent = task
      ? getTaskIndent(task)
      : (taskLine.match(/^(\s*)/)?.[1] ?? '');

    const lines = this.editorLines(editor, totalLines);
    const dateLineIndex = findDateLine(
      lines,
      taskLineNumber + 1,
      dateType,
      taskIndent,
      this.deps.getKeywordManager(),
    );

    return dateLineIndex >= 0 ? dateLineIndex : null;
  }

  insertDateLine(
    editor: Editor,
    taskLineNumber: number,
    dateType: 'SCHEDULED' | 'DEADLINE',
    resolvedTarget?: ResolvedEditorTaskTarget,
  ): void {
    const currentDate = this.getCurrentDateString();
    let insertLine = taskLineNumber + 1;

    const totalLines = editor.lineCount();
    const parser = this.deps.getParser();
    const taskLine =
      resolvedTarget?.effectiveLine ??
      (parser
        ? matchTaskLineAt(editor, taskLineNumber, parser)?.effectiveLine
        : undefined) ??
      editor.getLine(taskLineNumber);

    const task = parser?.parseLine(taskLine, taskLineNumber, '') ?? null;
    const taskIndent = task
      ? getTaskIndent(task)
      : (taskLine.match(/^(\s*)/)?.[1] ?? '');
    const dateLineIndent = task ? getDateLineIndent(task) : taskIndent;
    const taskLineAnchor = task ? this.blockAnchorOfEditor(editor, task) : null;

    const writer = this.deps.getTaskWriter();
    if (task && writer?.insertDateLineFromEditor) {
      const result = writer.insertDateLineFromEditor(
        editor,
        task,
        dateType,
        `<${currentDate}>`,
      );
      this.moveCursorToDateLine(editor, result.line);
      return;
    }

    const dateLine = `${dateLineIndent}${dateType}: <${currentDate}>`;
    const lines = this.editorLines(editor, totalLines);

    const scheduledLineIndex = findDateLine(
      lines,
      taskLineNumber + 1,
      'SCHEDULED',
      taskIndent,
      this.deps.getKeywordManager(),
    );

    if (dateType === 'SCHEDULED') {
      insertLine = taskLineNumber + 1;
    } else if (dateType === 'DEADLINE') {
      insertLine =
        scheduledLineIndex >= 0 ? scheduledLineIndex + 1 : taskLineNumber + 1;
    }

    const lineBeforeInsert = editor.getLine(insertLine - 1);
    const newlineBefore = lineBeforeInsert.endsWith('\n') ? '' : '\n';
    const endPos = {
      line: insertLine - 1,
      ch: lineBeforeInsert.length,
    };
    editor.replaceRange(newlineBefore + dateLine, endPos, endPos);

    if (task) {
      relocateBlockAnchorInEditor(
        editor,
        task.line,
        getTaskIndent(task),
        taskLineAnchor,
      );
    }
    this.moveCursorToDateLine(editor, insertLine);
  }

  moveCursorToDateLine(editor: Editor, dateLineNumber: number): void {
    const dateLine = editor.getLine(dateLineNumber);
    const dateMatch = dateLine.match(/<([^>]+)>/);

    if (dateMatch && dateMatch.index !== undefined) {
      const dateStart = dateMatch.index + 1;
      const dateEnd = dateStart + dateMatch[1].length;

      editor.setCursor({ line: dateLineNumber, ch: dateStart });
      editor.setSelection(
        { line: dateLineNumber, ch: dateStart },
        { line: dateLineNumber, ch: dateEnd },
      );
    }
  }

  /** Local YYYY-MM-DD date string (timezone-independent). */
  getCurrentDateString(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  resolveDatePickerTarget(
    editor: Editor,
    view: MarkdownView,
  ): DatePickerTarget | null {
    const parser = this.deps.getParser();
    if (!parser) {
      return null;
    }

    const cursor = editor.getCursor();
    const line = editor.getLine(cursor.line);
    const filePath = view.file?.path ?? '';

    if (isTableRow(line) && !parser.testRegex.test(line)) {
      const cells = parseTableCells(line);
      for (let i = 0; i < cells.length; i++) {
        const { content, start, end } = cells[i];
        if (!content) continue;
        if (cursor.ch >= start && cursor.ch < end) {
          const task = parser.parseTableTaskFromCell(
            content,
            cursor.line,
            filePath,
            i,
          );
          if (task) {
            return { kind: 'table', task };
          }
          break;
        }
      }
    }

    const target = resolveEditorTaskTarget(editor, cursor.line, parser);
    if (!target) {
      return null;
    }

    const task = this.deps.parseTaskFromLine(
      target.effectiveLine,
      target.lineNumber,
      filePath,
    );
    if (!task) {
      return null;
    }

    return { kind: 'line', target, task };
  }

  private editorLines(editor: Editor, totalLines?: number): string[] {
    const count = totalLines ?? editor.lineCount();
    const lines: string[] = [];
    for (let i = 0; i < count; i++) {
      lines.push(editor.getLine(i));
    }
    return lines;
  }

  private blockAnchorOfEditor(editor: Editor, task: Task): string | null {
    if (
      task.isTableTask ||
      task.sourceFormat === 'org' ||
      task.sourceFormat === 'code-comment'
    ) {
      return null;
    }
    return (
      findTaskBlockAnchor(
        this.editorLines(editor),
        task.line,
        getTaskIndent(task),
      )?.anchor ?? null
    );
  }
}
