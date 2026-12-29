import { setTodosParentBlock } from '../src/logseq-style/todos-parent';
import { TaskParser } from '../src/parser/task-parser';
import {
  findTaskMetadataBlockEnd,
  isTaskMetadataLine,
  matchTaskLineAt,
  resolveEditorTaskTarget,
  resolveTaskLineFromCursor,
  type EditorLineReader,
} from '../src/utils/editor-task-target';
import {
  createBaseSettings,
  createTestKeywordManager,
} from './helpers/test-helper';

function readerOf(lines: string[], withLineCount = true): EditorLineReader {
  if (!withLineCount) {
    return {
      getLine: (n: number) => lines[n] ?? '',
    };
  }
  return {
    getLine: (n: number) => lines[n] ?? '',
    lineCount: () => lines.length,
  };
}

describe('editor-task-target', () => {
  let parser: TaskParser;

  beforeEach(() => {
    const settings = createBaseSettings({
      additionalInactiveKeywords: ['REVIEW'],
    });
    parser = TaskParser.create(createTestKeywordManager(settings), null as any);
  });

  describe('isTaskMetadataLine', () => {
    it('recognizes unquoted and quoted metadata lines', () => {
      expect(isTaskMetadataLine('SCHEDULED: <2026-01-15>')).toBe(true);
      expect(isTaskMetadataLine('  DEADLINE: <2026-01-20>')).toBe(true);
      expect(isTaskMetadataLine('  STARTED: [2026-01-15 Thu 09:00]')).toBe(
        true,
      );
      expect(isTaskMetadataLine('  CLOSED: [2026-01-15 Thu 10:00]')).toBe(true);
      expect(isTaskMetadataLine('  DESCRIPTION: Some notes')).toBe(true);
      expect(isTaskMetadataLine('> SCHEDULED: <2026-01-15>')).toBe(true);
      expect(isTaskMetadataLine('> > DESCRIPTION: Nested')).toBe(true);
      expect(isTaskMetadataLine('  > DESCRIPTION: Indented quote')).toBe(false);
      expect(isTaskMetadataLine('Plain prose text')).toBe(false);
    });
  });

  describe('matchTaskLineAt', () => {
    it('matches standard task lines', () => {
      const target = matchTaskLineAt(readerOf(['- TODO Buy milk']), 0, parser);
      expect(target).toEqual({
        lineNumber: 0,
        rawLine: '- TODO Buy milk',
        effectiveLine: '- TODO Buy milk',
        kind: 'standard',
        needsTrailingSpace: false,
      });
    });

    it('matches heading tasks with and without trailing text', () => {
      expect(matchTaskLineAt(readerOf(['# TODO']), 0, parser)).toEqual({
        lineNumber: 0,
        rawLine: '# TODO',
        effectiveLine: '# TODO',
        kind: 'heading',
        needsTrailingSpace: false,
      });
      expect(
        matchTaskLineAt(readerOf(['## DOING Write spec']), 0, parser),
      ).toEqual({
        lineNumber: 0,
        rawLine: '## DOING Write spec',
        effectiveLine: '## DOING Write spec',
        kind: 'heading',
        needsTrailingSpace: false,
      });
    });

    it('matches footnote tasks including custom keywords', () => {
      expect(
        matchTaskLineAt(readerOf(['[^1]: TODO Fix bug']), 0, parser),
      ).toEqual({
        lineNumber: 0,
        rawLine: '[^1]: TODO Fix bug',
        effectiveLine: '[^1]: TODO Fix bug',
        kind: 'footnote',
        needsTrailingSpace: false,
      });
      expect(
        matchTaskLineAt(readerOf(['[^42]: REVIEW Check PR']), 0, parser),
      ).toEqual({
        lineNumber: 0,
        rawLine: '[^42]: REVIEW Check PR',
        effectiveLine: '[^42]: REVIEW Check PR',
        kind: 'footnote',
        needsTrailingSpace: false,
      });
      expect(
        matchTaskLineAt(readerOf(['[^1]: UNKNOWN Not a task']), 0, parser),
      ).toBeNull();
    });

    it('matches bare keyword lines without trailing whitespace', () => {
      for (const raw of ['- TODO', 'TODO', '- [ ] TODO', '> TODO', '1. TODO']) {
        const target = matchTaskLineAt(readerOf([raw]), 0, parser);
        expect(target).toEqual({
          lineNumber: 0,
          rawLine: raw,
          effectiveLine: `${raw} `,
          kind: 'bare-keyword',
          needsTrailingSpace: true,
        });
      }
    });

    it('matches direct children of a todos: block including bold timestamps', () => {
      const lines = ['- todos:', '  - Plan sprint', '  - **14:00** Call Bob'];
      expect(matchTaskLineAt(readerOf(lines), 1, parser)).toEqual({
        lineNumber: 1,
        rawLine: '  - Plan sprint',
        effectiveLine: '  - TODO Plan sprint',
        kind: 'todos-child',
        needsTrailingSpace: false,
      });
      expect(matchTaskLineAt(readerOf(lines), 2, parser)).toEqual({
        lineNumber: 2,
        rawLine: '  - **14:00** Call Bob',
        effectiveLine: '  - **14:00** TODO Call Bob',
        kind: 'todos-child',
        needsTrailingSpace: false,
      });
    });

    it('returns null for plain items outside a todos: block and grandchildren', () => {
      const lines = [
        '- Regular item',
        '- todos:',
        '  - Parent',
        '    - Grandchild',
      ];
      expect(matchTaskLineAt(readerOf(lines), 0, parser)).toBeNull();
      expect(matchTaskLineAt(readerOf(lines), 3, parser)).toBeNull();
    });
  });

  describe('resolveEditorTaskTarget', () => {
    it('returns null when parser is null or cursorLine is negative', () => {
      expect(
        resolveEditorTaskTarget(readerOf(['TODO Task']), 0, null),
      ).toBeNull();
      expect(
        resolveEditorTaskTarget(readerOf(['TODO Task']), -1, parser),
      ).toBeNull();
    });

    it('resolves cursor on task line directly with resolvedFromMetadata=false', () => {
      const result = resolveEditorTaskTarget(
        readerOf(['- TODO Task']),
        0,
        parser,
      );
      expect(result?.lineNumber).toBe(0);
      expect(result?.resolvedFromMetadata).toBe(false);
    });

    it('resolves SCHEDULED, DEADLINE, STARTED, CLOSED, and DESCRIPTION lines upward', () => {
      const lines = [
        '- TODO Parent task',
        '  DESCRIPTION: Details here',
        '  STARTED: [2026-01-15 Thu 09:00]',
        '  SCHEDULED: <2026-01-15 Thu>',
        '  DEADLINE: <2026-01-20 Tue>',
        '  CLOSED: [2026-01-16 Fri 10:00]',
      ];
      const reader = readerOf(lines, false);
      for (let i = 1; i < lines.length; i++) {
        const result = resolveEditorTaskTarget(reader, i, parser);
        expect(result).toMatchObject({
          lineNumber: 0,
          rawLine: '- TODO Parent task',
          kind: 'standard',
          resolvedFromMetadata: true,
        });
      }
    });

    it('resolves metadata lines under todos: children, bare keyword lines, and headings', () => {
      const lines = [
        '- todos:',
        '  - Plan sprint',
        '    SCHEDULED: <2026-01-15>',
        '',
        '- TODO',
        '  SCHEDULED: <2026-01-15>',
        '',
        '# TODO',
        'SCHEDULED: <2026-01-15>',
      ];
      const reader = readerOf(lines);
      expect(resolveEditorTaskTarget(reader, 2, parser)).toMatchObject({
        lineNumber: 1,
        kind: 'todos-child',
        effectiveLine: '  - TODO Plan sprint',
        resolvedFromMetadata: true,
      });
      expect(resolveEditorTaskTarget(reader, 5, parser)).toMatchObject({
        lineNumber: 4,
        kind: 'bare-keyword',
        resolvedFromMetadata: true,
      });
      expect(resolveEditorTaskTarget(reader, 8, parser)).toMatchObject({
        lineNumber: 7,
        kind: 'heading',
        resolvedFromMetadata: true,
      });
    });

    it('resolves cursor inside or after a closed :PROPERTIES: drawer', () => {
      const lines = [
        '- TODO Tracked task',
        '  SCHEDULED: <2026-01-15>',
        '  :PROPERTIES:',
        '  :ID: task-123',
        '  :END:',
        '  DEADLINE: <2026-01-20>',
      ];
      const reader = readerOf(lines);
      expect(resolveEditorTaskTarget(reader, 2, parser)?.lineNumber).toBe(0);
      expect(resolveEditorTaskTarget(reader, 3, parser)?.lineNumber).toBe(0);
      expect(resolveEditorTaskTarget(reader, 4, parser)?.lineNumber).toBe(0);
      expect(resolveEditorTaskTarget(reader, 5, parser)?.lineNumber).toBe(0);
    });

    it('allows quoted DESCRIPTION under an unquoted task', () => {
      const lines = [
        '- [ ] TODO Task text',
        '> DESCRIPTION: Quoted note',
        '  SCHEDULED: <2026-01-15>',
      ];
      expect(
        resolveEditorTaskTarget(readerOf(lines), 1, parser)?.lineNumber,
      ).toBe(0);
      expect(
        resolveEditorTaskTarget(readerOf(lines), 2, parser)?.lineNumber,
      ).toBe(0);
    });

    it('respects quote depth ownership and stops at blank lines or prose', () => {
      expect(
        resolveEditorTaskTarget(
          readerOf(['> > TODO Parent', '> > SCHEDULED: <2026-01-15>']),
          1,
          parser,
        )?.lineNumber,
      ).toBe(0);

      expect(
        resolveEditorTaskTarget(
          readerOf(['> > TODO Parent', '> > > SCHEDULED: <2026-01-15>']),
          1,
          parser,
        ),
      ).toBeNull();

      expect(
        resolveEditorTaskTarget(
          readerOf(['> TODO Parent', 'SCHEDULED: <2026-01-15>']),
          1,
          parser,
        ),
      ).toBeNull();

      expect(
        resolveEditorTaskTarget(
          readerOf(['- TODO Parent', '', '  SCHEDULED: <2026-01-15>']),
          2,
          parser,
        ),
      ).toBeNull();

      expect(
        resolveEditorTaskTarget(
          readerOf([
            '- TODO Parent',
            'Prose line',
            '  SCHEDULED: <2026-01-15>',
          ]),
          2,
          parser,
        ),
      ).toBeNull();
    });

    it('works with minimal { getLine } reader without lineCount', () => {
      const lines = ['TODO Task', 'SCHEDULED: <2026-01-15>'];
      expect(resolveTaskLineFromCursor(readerOf(lines, false), 1, parser)).toBe(
        0,
      );
      expect(resolveTaskLineFromCursor(readerOf(lines, false), 0, parser)).toBe(
        0,
      );
      expect(
        resolveTaskLineFromCursor(
          readerOf(['Not a task', 'Still not'], false),
          1,
          parser,
        ),
      ).toBe(1);
    });
  });

  describe('TaskParser.hasAnyKeyword with todos: blocks', () => {
    afterEach(() => {
      setTodosParentBlock(true);
    });

    it('returns true for todos:-only content when enabled and false when disabled', () => {
      const content = '- todos:\n  - Plan sprint';
      setTodosParentBlock(true);
      expect(parser.hasAnyKeyword(content)).toBe(true);
      expect(parser.hasAnyKeyword('Just a note with todos word')).toBe(false);

      setTodosParentBlock(false);
      expect(parser.hasAnyKeyword(content)).toBe(false);
    });
  });

  describe('findTaskMetadataBlockEnd', () => {
    it('returns task line when no owned metadata follows', () => {
      const lines = ['- TODO Standalone', '- Next bullet'];
      const target = matchTaskLineAt(readerOf(lines), 0, parser)!;
      expect(findTaskMetadataBlockEnd(readerOf(lines), target)).toBe(0);
    });

    it('walks contiguous date lines, DESCRIPTION, and closed PROPERTIES drawer', () => {
      const lines = [
        '- DONE Ship feature',
        '  STARTED: [2026-12-29 Tue 16:00]',
        '  SCHEDULED: <2026-12-29 Tue>',
        '  CLOSED: [2026-12-29 Tue 16:30]',
        '  DESCRIPTION: Release notes ready',
        '  :PROPERTIES:',
        '  ID: abc-123',
        '  :END:',
        '  - Subtask detail',
      ];
      const target = matchTaskLineAt(readerOf(lines), 0, parser)!;
      expect(findTaskMetadataBlockEnd(readerOf(lines), target)).toBe(7);
    });

    it('stops at blank lines and ignores unowned or unclosed blocks', () => {
      const withBlank = [
        '- DOING Active',
        '  STARTED: [2026-12-29 Tue 16:00]',
        '',
        '  SCHEDULED: <2026-12-30 Wed>',
      ];
      const target1 = matchTaskLineAt(readerOf(withBlank), 0, parser)!;
      expect(findTaskMetadataBlockEnd(readerOf(withBlank), target1)).toBe(1);

      const unclosedDrawer = [
        '- TODO Open drawer',
        '  STARTED: [2026-12-29 Tue 16:00]',
        '  :PROPERTIES:',
        '  ID: missing-end',
      ];
      const target2 = matchTaskLineAt(readerOf(unclosedDrawer), 0, parser)!;
      expect(findTaskMetadataBlockEnd(readerOf(unclosedDrawer), target2)).toBe(
        1,
      );
    });

    it('supports quoted tasks and todos: children', () => {
      const quoted = [
        '> DOING Quoted task',
        '> STARTED: [2026-12-29 Tue 16:00]',
        '> DESCRIPTION: Context',
        'Outside line',
      ];
      const targetQ = matchTaskLineAt(readerOf(quoted), 0, parser)!;
      expect(findTaskMetadataBlockEnd(readerOf(quoted), targetQ)).toBe(2);

      const quotedMismatchedDesc = [
        '> DOING Quoted task',
        '> STARTED: [2026-12-29 Tue 16:00]',
        'DESCRIPTION: Unquoted',
      ];
      const targetQM = matchTaskLineAt(
        readerOf(quotedMismatchedDesc),
        0,
        parser,
      )!;
      expect(
        findTaskMetadataBlockEnd(readerOf(quotedMismatchedDesc), targetQM),
      ).toBe(1);

      setTodosParentBlock(true);
      const todos = [
        '- todos:',
        '  - Pack bag',
        '    SCHEDULED: <2026-12-30 Wed>',
        '  - Book flight',
      ];
      const targetT = matchTaskLineAt(readerOf(todos), 1, parser)!;
      expect(findTaskMetadataBlockEnd(readerOf(todos), targetT)).toBe(2);
    });
  });
});
