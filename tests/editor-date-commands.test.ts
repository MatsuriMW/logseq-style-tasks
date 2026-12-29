import { Editor, MarkdownView } from 'obsidian';
import { TaskParser } from '../src/parser/task-parser';
import { TaskWriter } from '../src/services/task-writer';
import { EditorDateCommands } from '../src/services/editor-date-commands';
import {
  createBaseSettings,
  createTestKeywordManager,
  emulateEditorReplaceRange,
} from './helpers/test-helper';

function localTodayString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function createFakeEditor(initialLines: string[]) {
  const lines = [...initialLines];
  let cursor = { line: 0, ch: 0 };
  let selection: {
    from: { line: number; ch: number };
    to: { line: number; ch: number };
  } | null = null;

  const editor = {
    lines,
    lineCount: () => lines.length,
    getLine: (n: number) => lines[n] ?? '',
    getCursor: () => ({ ...cursor }),
    setCursor: jest.fn((pos: { line: number; ch: number }) => {
      cursor = { ...pos };
    }),
    setSelection: jest.fn(
      (
        from: { line: number; ch: number },
        to: { line: number; ch: number },
      ) => {
        selection = { from: { ...from }, to: { ...to } };
      },
    ),
    getSelectionRange: () => selection,
    replaceRange: jest.fn(
      (
        text: string,
        from: { line: number; ch: number },
        to?: { line: number; ch: number },
      ) => {
        emulateEditorReplaceRange(lines, text, from, to ?? from);
      },
    ),
  };

  return editor;
}

describe('EditorDateCommands', () => {
  let parser: TaskParser;
  let dateCommands: EditorDateCommands;
  let taskWriter: TaskWriter;
  const today = localTodayString();

  beforeEach(() => {
    const settings = createBaseSettings({
      additionalInactiveKeywords: ['REVIEW'],
    });
    const keywordManager = createTestKeywordManager(settings);
    parser = TaskParser.create(keywordManager, null as any);
    taskWriter = new TaskWriter(
      { app: { vault: {}, workspace: {} }, settings } as any,
      keywordManager,
    );
    dateCommands = new EditorDateCommands({
      getParser: () => parser,
      getKeywordManager: () => keywordManager,
      getTaskWriter: () => taskWriter,
      parseTaskFromLine: (line, lineNumber, filePath) =>
        parser.parseLineAsTask(line, lineNumber, filePath),
    });
  });

  it('chains Add scheduled date -> Add deadline date from the newly inserted SCHEDULED line', () => {
    const editor = createFakeEditor(['- TODO Ship feature']);

    expect(
      dateCommands.handleAddDateAtLine(
        false,
        0,
        editor as unknown as Editor,
        'SCHEDULED',
      ),
    ).toBe(true);

    expect(editor.lines).toEqual([
      '- TODO Ship feature',
      `  SCHEDULED: <${today}>`,
    ]);
    expect(editor.getCursor().line).toBe(1);
    expect(editor.getSelectionRange()).toEqual({
      from: { line: 1, ch: `  SCHEDULED: <`.length },
      to: { line: 1, ch: `  SCHEDULED: <${today}`.length },
    });

    // Cursor is now on the SCHEDULED line; immediately add DEADLINE.
    expect(
      dateCommands.handleAddDateAtLine(
        false,
        editor.getCursor().line,
        editor as unknown as Editor,
        'DEADLINE',
      ),
    ).toBe(true);

    expect(editor.lines).toEqual([
      '- TODO Ship feature',
      `  SCHEDULED: <${today}>`,
      `  DEADLINE: <${today}>`,
    ]);
    expect(editor.getCursor().line).toBe(2);

    // Re-running Add scheduled date while on DEADLINE jumps back to existing SCHEDULED.
    expect(
      dateCommands.handleAddDateAtLine(
        false,
        editor.getCursor().line,
        editor as unknown as Editor,
        'SCHEDULED',
      ),
    ).toBe(true);
    expect(editor.lines).toHaveLength(3);
    expect(editor.getCursor().line).toBe(1);
  });

  it('inserts SCHEDULED/DEADLINE in order when cursor is on STARTED, CLOSED, or DESCRIPTION', () => {
    const editor = createFakeEditor([
      '- TODO Investigate bug',
      '  DESCRIPTION: Repro steps',
      '  STARTED: [2026-01-15 Thu 09:00]',
      '  CLOSED: [2026-01-16 Fri 10:00]',
    ]);

    expect(
      dateCommands.handleAddDateAtLine(
        false,
        1,
        editor as unknown as Editor,
        'SCHEDULED',
      ),
    ).toBe(true);
    expect(editor.lines).toEqual([
      '- TODO Investigate bug',
      '  DESCRIPTION: Repro steps',
      '  STARTED: [2026-01-15 Thu 09:00]',
      `  SCHEDULED: <${today}>`,
      '  CLOSED: [2026-01-16 Fri 10:00]',
    ]);

    expect(
      dateCommands.handleAddDateAtLine(
        false,
        4,
        editor as unknown as Editor,
        'DEADLINE',
      ),
    ).toBe(true);
    expect(editor.lines).toEqual([
      '- TODO Investigate bug',
      '  DESCRIPTION: Repro steps',
      '  STARTED: [2026-01-15 Thu 09:00]',
      `  SCHEDULED: <${today}>`,
      `  DEADLINE: <${today}>`,
      '  CLOSED: [2026-01-16 Fri 10:00]',
    ]);
  });

  it('supports todos: child tasks with proper 4-space indentation and chaining', () => {
    const editor = createFakeEditor(['- todos:', '  - Plan sprint']);

    expect(
      dateCommands.handleAddDateAtLine(
        true,
        1,
        editor as unknown as Editor,
        'SCHEDULED',
      ),
    ).toBe(true);
    expect(editor.replaceRange).not.toHaveBeenCalled();

    expect(
      dateCommands.handleAddDateAtLine(
        false,
        1,
        editor as unknown as Editor,
        'SCHEDULED',
      ),
    ).toBe(true);
    expect(
      dateCommands.handleAddDateAtLine(
        false,
        editor.getCursor().line,
        editor as unknown as Editor,
        'DEADLINE',
      ),
    ).toBe(true);

    expect(editor.lines).toEqual([
      '- todos:',
      '  - Plan sprint',
      `    SCHEDULED: <${today}>`,
      `    DEADLINE: <${today}>`,
    ]);

    const parsed = parser.parseFile(editor.lines.join('\n'), 'test.md');
    expect(parsed).toHaveLength(1);
    expect(parsed[0].text).toBe('Plan sprint');
    expect(parsed[0].scheduledDate).not.toBeNull();
    expect(parsed[0].deadlineDate).not.toBeNull();
  });

  it('supports bare keyword line (- TODO) without mutating during check', () => {
    const editor = createFakeEditor(['- TODO']);

    expect(
      dateCommands.handleAddDateAtLine(
        true,
        0,
        editor as unknown as Editor,
        'SCHEDULED',
      ),
    ).toBe(true);
    expect(editor.replaceRange).not.toHaveBeenCalled();
    expect(editor.lines).toEqual(['- TODO']);

    expect(
      dateCommands.handleAddDateAtLine(
        false,
        0,
        editor as unknown as Editor,
        'SCHEDULED',
      ),
    ).toBe(true);
    expect(editor.lines).toEqual(['- TODO ', `  SCHEDULED: <${today}>`]);

    const parsed = parser.parseFile(editor.lines.join('\n'), 'test.md');
    expect(parsed).toHaveLength(1);
    expect(parsed[0].state).toBe('TODO');
    expect(parsed[0].scheduledDate).not.toBeNull();
  });

  it('supports bare heading task (# TODO) without adding trailing space', () => {
    const editor = createFakeEditor(['# TODO']);

    expect(
      dateCommands.handleAddDateAtLine(
        false,
        0,
        editor as unknown as Editor,
        'SCHEDULED',
      ),
    ).toBe(true);
    expect(editor.lines).toEqual(['# TODO', `SCHEDULED: <${today}>`]);

    expect(
      dateCommands.handleAddDateAtLine(
        false,
        editor.getCursor().line,
        editor as unknown as Editor,
        'DEADLINE',
      ),
    ).toBe(true);
    expect(editor.lines).toEqual([
      '# TODO',
      `SCHEDULED: <${today}>`,
      `DEADLINE: <${today}>`,
    ]);
  });

  it('supports footnote tasks including custom keywords', () => {
    const editor = createFakeEditor(['[^1]: REVIEW Check edge case']);

    expect(
      dateCommands.handleAddDateAtLine(
        false,
        0,
        editor as unknown as Editor,
        'SCHEDULED',
      ),
    ).toBe(true);
    expect(editor.lines).toEqual([
      '[^1]: REVIEW Check edge case',
      `SCHEDULED: <${today}>`,
    ]);
  });

  describe('resolveDatePickerTarget', () => {
    const view = { file: { path: 'note.md' } } as unknown as MarkdownView;

    it('resolves metadata lines, todos: children, bare keywords, and custom footnote tasks', () => {
      const editor = createFakeEditor([
        '- todos:',
        '  - Draft memo',
        `    SCHEDULED: <${today}>`,
        '- TODO',
        '[^2]: REVIEW Audit logs',
      ]);

      editor.setCursor({ line: 2, ch: 4 });
      const metaTarget = dateCommands.resolveDatePickerTarget(
        editor as unknown as Editor,
        view,
      );
      expect(metaTarget?.kind).toBe('line');
      if (metaTarget?.kind === 'line') {
        expect(metaTarget.target.lineNumber).toBe(1);
        expect(metaTarget.target.kind).toBe('todos-child');
        expect(metaTarget.task.text).toBe('Draft memo');
      }

      editor.setCursor({ line: 3, ch: 6 });
      const bareTarget = dateCommands.resolveDatePickerTarget(
        editor as unknown as Editor,
        view,
      );
      expect(bareTarget?.kind).toBe('line');
      if (bareTarget?.kind === 'line') {
        expect(bareTarget.target.needsTrailingSpace).toBe(true);
        expect(bareTarget.task.state).toBe('TODO');
      }

      editor.setCursor({ line: 4, ch: 10 });
      const footnoteTarget = dateCommands.resolveDatePickerTarget(
        editor as unknown as Editor,
        view,
      );
      expect(footnoteTarget?.kind).toBe('line');
      if (footnoteTarget?.kind === 'line') {
        expect(footnoteTarget.target.kind).toBe('footnote');
        expect(footnoteTarget.task.state).toBe('REVIEW');
      }
    });

    it('resolves table cell task at cursor', () => {
      const editor = createFakeEditor(['| Notes | TODO Table task |']);
      editor.setCursor({ line: 0, ch: 14 });
      const target = dateCommands.resolveDatePickerTarget(
        editor as unknown as Editor,
        view,
      );
      expect(target?.kind).toBe('table');
      expect(target?.task.text).toBe('Table task');
    });

    it('returns null for plain non-task lines', () => {
      const editor = createFakeEditor(['Just a normal line']);
      expect(
        dateCommands.resolveDatePickerTarget(editor as unknown as Editor, view),
      ).toBeNull();
    });
  });
});
