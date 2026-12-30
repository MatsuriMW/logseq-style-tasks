/**
 * @jest-environment jsdom
 */

import type { App, Editor, MarkdownView } from 'obsidian';
import { TFile } from 'obsidian';
import {
  CycleGroupCommands,
  cleanKeywords,
  cycleAllTaskStates,
  cycleGroupCommandId,
  getAllCycleKeywords,
  newCycleGroupId,
  nextFromList,
  nextKeyword,
} from '../src/logseq-style/cycle-groups';
import { openKeywordNote } from '../src/logseq-style/keyword-note';
import { addKeyword, canAddKeyword } from '../src/logseq-style/plain-item';
import {
  cyclePriority,
  expandShorthand,
  nextPriorityLetter,
  setPriority,
  togglePriorityAxis,
} from '../src/logseq-style/priority';
import {
  createBaseSettings,
  createTestKeywordManager,
} from './helpers/test-helper';

function createMockEditor(
  lines: string[],
  cursorLine = 0,
): {
  editor: Editor;
  lines: string[];
  getCursorLine: () => number;
  getLastTransaction: () => unknown;
} {
  const buf = [...lines];
  let currentLine = cursorLine;
  let lastTransaction: unknown = null;

  const editor = {
    getLine: (n: number) => buf[n] ?? '',
    lineCount: () => buf.length,
    getCursor: () => ({ line: currentLine, ch: 0 }),
    setCursor: (pos: { line: number; ch: number }) => {
      currentLine = pos.line;
    },
    listSelections: () => [
      {
        anchor: { line: currentLine, ch: 0 },
        head: { line: currentLine, ch: 0 },
      },
    ],
    replaceRange: (
      text: string,
      from: { line: number; ch: number },
      to?: { line: number; ch: number },
    ) => {
      const end = to ?? from;
      const line = buf[from.line] ?? '';
      buf[from.line] = line.slice(0, from.ch) + text + line.slice(end.ch);
    },
    transaction: (tx: {
      changes: Array<{
        from: { line: number; ch: number };
        to: { line: number; ch: number };
        text: string;
      }>;
    }) => {
      lastTransaction = tx;
      for (const change of tx.changes) {
        const line = buf[change.from.line] ?? '';
        buf[change.from.line] =
          line.slice(0, change.from.ch) +
          change.text +
          line.slice(change.to.ch);
      }
    },
  } as unknown as Editor;

  return {
    editor,
    lines: buf,
    getCursorLine: () => currentLine,
    getLastTransaction: () => lastTransaction,
  };
}

describe('logseq-style plain-item helpers', () => {
  it('blocks headings, tables, fences, math, HTML, rules, checkboxes, and frontmatter', () => {
    const fm = createMockEditor(['---', 'title: demo', '---', 'Plain item']);
    expect(canAddKeyword(fm.editor, 0, '---')).toBe(false);
    expect(canAddKeyword(fm.editor, 1, 'title: demo')).toBe(false);
    expect(canAddKeyword(fm.editor, 2, '---')).toBe(false);
    expect(canAddKeyword(fm.editor, 3, 'Plain item')).toBe(true);

    const openFm = createMockEditor(['---', 'unclosed: true']);
    expect(canAddKeyword(openFm.editor, 1, 'unclosed: true')).toBe(true);

    const normal = createMockEditor(['hello']);
    expect(canAddKeyword(normal.editor, 0, '# Heading')).toBe(false);
    expect(canAddKeyword(normal.editor, 0, '| a | b |')).toBe(false);
    expect(canAddKeyword(normal.editor, 0, '```ts')).toBe(false);
    expect(canAddKeyword(normal.editor, 0, '~~~')).toBe(false);
    expect(canAddKeyword(normal.editor, 0, '$$x$$')).toBe(false);
    expect(canAddKeyword(normal.editor, 0, '<div></div>')).toBe(false);
    expect(canAddKeyword(normal.editor, 0, '---')).toBe(false);
    expect(canAddKeyword(normal.editor, 0, '- ---')).toBe(false);
    expect(canAddKeyword(normal.editor, 0, '- [ ] checkbox')).toBe(false);
    expect(canAddKeyword(normal.editor, 0, '- plain bullet')).toBe(true);
  });

  it('inserts keywords properly on bare bullets, blank lines, and quoted items', () => {
    const bareBullet = createMockEditor(['-']);
    addKeyword(bareBullet.editor, 0, '-', 'TODO');
    expect(bareBullet.lines[0]).toBe('- TODO ');

    const blank = createMockEditor(['']);
    addKeyword(blank.editor, 0, '', 'TODO');
    expect(blank.lines[0]).toBe('- TODO ');

    const quoted = createMockEditor(['> - Note']);
    addKeyword(quoted.editor, 0, '> - Note', 'DOING');
    expect(quoted.lines[0]).toBe('> - DOING Note');

    const plain = createMockEditor(['Write spec']);
    addKeyword(plain.editor, 0, 'Write spec', 'TODO');
    expect(plain.lines[0]).toBe('TODO Write spec');
  });
});

describe('logseq-style openKeywordNote', () => {
  it('creates folder and note from template, then opens a preview tab', async () => {
    const files = new Map<string, TFile>();
    const openFile = jest.fn(async () => undefined);
    const createFolder = jest.fn(async () => undefined);
    const create = jest.fn(async (path: string, content: string) => {
      const f = new TFile();
      f.path = path;
      files.set(path, f);
      expect(content).toBe('```todoseq\nDOING\n```');
      return f;
    });

    const app = {
      vault: {
        getAbstractFileByPath: jest.fn((p: string) => files.get(p) ?? null),
        createFolder,
        create,
      },
      workspace: {
        getLeavesOfType: jest.fn(() => []),
        getLeaf: jest.fn(() => ({ openFile })),
        setActiveLeaf: jest.fn(),
      },
    } as unknown as App;

    await openKeywordNote(app, 'DOING', '', '```todoseq\n{{keyword}}\n```');

    expect(createFolder).toHaveBeenCalledWith('Keyword queries');
    expect(create).toHaveBeenCalledWith(
      'Keyword queries/DOING.md',
      '```todoseq\nDOING\n```',
    );
    expect(openFile).toHaveBeenCalledTimes(1);
  });

  it('reuses and rerenders an already open keyword note leaf', async () => {
    const existing = new TFile();
    existing.path = 'Queries/TODO.md';
    const rerender = jest.fn();
    const leaf = {
      view: {
        file: existing,
        previewMode: { rerender },
      },
    };
    const setActiveLeaf = jest.fn();

    const app = {
      vault: {
        getAbstractFileByPath: jest.fn((p: string) =>
          p === 'Queries/TODO.md' ? existing : null,
        ),
        createFolder: jest.fn(),
        create: jest.fn(),
      },
      workspace: {
        getLeavesOfType: jest.fn(() => [leaf]),
        setActiveLeaf,
        getLeaf: jest.fn(),
      },
    } as unknown as App;

    await openKeywordNote(app, 'TODO', 'Queries', '{{keyword}}');

    expect(setActiveLeaf).toHaveBeenCalledWith(leaf, { focus: true });
    expect(rerender).toHaveBeenCalledWith(true);
  });
});

describe('logseq-style cycle-groups', () => {
  it('cleans, advances, and generates IDs for keyword cycle groups', () => {
    expect(cleanKeywords([' todo ', 'DOING', 'TODO', ''])).toEqual([
      'TODO',
      'DOING',
    ]);
    expect(
      nextKeyword({ id: 'g1', name: 'Work', keywords: ['TODO', 'DOING'] }, ''),
    ).toBe('TODO');
    expect(
      nextKeyword(
        { id: 'g1', name: 'Work', keywords: ['TODO', 'DOING'] },
        'DOING',
      ),
    ).toBe('TODO');
    expect(nextFromList([], 'TODO')).toBeNull();
    expect(nextFromList(['TODO', 'DONE'], 'todo')).toBe('DONE');
    expect(cycleGroupCommandId({ id: 'abc', name: '', keywords: [] })).toBe(
      'cycle-group-abc',
    );
    expect(newCycleGroupId().length).toBeGreaterThan(5);

    const km = createTestKeywordManager(createBaseSettings());
    const all = getAllCycleKeywords(km);
    expect(all).toContain('TODO');
    expect(all).toContain('DOING');
    expect(all).toContain('DONE');
  });

  it('cycles all task states and syncs/destroys dynamic group commands', () => {
    const km = createTestKeywordManager(createBaseSettings());
    const handleUpdate = jest.fn();
    const added = new Map<
      string,
      { editorCheckCallback: (...args: unknown[]) => unknown }
    >();
    const removed: string[] = [];

    const plugin = {
      settings: {
        cycleGroups: [
          { id: 'main', name: '', keywords: ['todo', 'doing'] },
          { id: 'empty', name: 'Empty', keywords: ['   '] },
        ],
      },
      keywordManager: km,
      getVaultScanner: () => ({
        getKeywordManager: () => km,
        getParser: () => ({
          parseLineAsTask: (line: string) =>
            line.includes('TODO') ? { state: 'TODO' } : null,
        }),
      }),
      editorController: {
        handleUpdateTaskCycleStateAtLine: handleUpdate,
      },
      addCommand: jest.fn(
        (cmd: {
          id: string;
          editorCheckCallback: (...args: unknown[]) => unknown;
        }) => {
          added.set(cmd.id, cmd);
        },
      ),
      removeCommand: jest.fn((id: string) => {
        removed.push(id);
      }),
    };

    const { editor } = createMockEditor(['- TODO Write tests']);
    const view = { file: { path: 'a.md' } } as MarkdownView;
    expect(cycleAllTaskStates(plugin as any, true, editor, view)).toBe(true);
    expect(cycleAllTaskStates(plugin as any, false, editor, view)).toBe(true);
    expect(handleUpdate).toHaveBeenCalledTimes(1);

    const commands = new CycleGroupCommands(plugin as any);
    commands.sync();
    expect(added.has('cycle-group-main')).toBe(true);
    expect(added.has('cycle-group-empty')).toBe(false);

    plugin.settings.cycleGroups = [];
    commands.sync();
    expect(removed).toContain('cycle-group-main');

    commands.destroy();
  });
});

describe('logseq-style priority branch coverage', () => {
  const keywords = ['TODO', 'DOING', 'DONE', 'NO'];

  it('handles shorthand expansion, uppercase normalization, and inline time ranges', () => {
    expect(expandShorthand('plain text', keywords)).toBeNull();
    expect(expandShorthand('- todo task', keywords, ['TODO'])).toBe(
      '- TODO task',
    );
    expect(expandShorthand('- TODO task', keywords, ['TODO'])).toBeNull();
    expect(expandShorthand('- todoa 14:05 write report', keywords)).toBe(
      '- TODO 14:05 [#A] write report',
    );
    expect(expandShorthand('- doingb: 中文任务', keywords)).toBe(
      '- DOING [#B] 中文任务',
    );
    expect(expandShorthand('- doing b 中文任务', keywords)).toBe(
      '- DOING [#B] 中文任务',
    );
    expect(expandShorthand('- no a sentence', keywords)).toBeNull();
    expect(nextPriorityLetter('c')).toBe('');
  });

  it('sets, preserves, and removes priorities with checkboxes and time ranges', () => {
    expect(setPriority('- [ ] TODO 09:00-10:00 Meet team', 'A', keywords)).toBe(
      '- [ ] TODO 09:00-10:00 [#A] Meet team',
    );
    expect(setPriority('plain line', 'B', keywords)).toBe('plain line');
    expect(setPriority('- TODO [#B] Task', '', keywords)).toBe('- TODO Task');
  });

  it('cycles priority and toggles Eisenhower axes on list items and rejects non-list lines', () => {
    const list = createMockEditor(['- TODO 10:00 Call Alice']);
    togglePriorityAxis(list.editor, 0, keywords, []); // important -> C
    expect(list.lines[0]).toBe('- TODO 10:00 [#C] Call Alice');
    togglePriorityAxis(list.editor, 1, keywords, []); // + urgent -> A
    expect(list.lines[0]).toBe('- TODO 10:00 [#A] Call Alice');
    togglePriorityAxis(list.editor, 0, keywords, []); // - important -> B
    expect(list.lines[0]).toBe('- TODO 10:00 [#B] Call Alice');
    togglePriorityAxis(list.editor, 1, keywords, []); // - urgent -> none
    expect(list.lines[0]).toBe('- TODO 10:00 Call Alice');

    cyclePriority(list.editor, keywords, []);
    expect(list.lines[0]).toBe('- TODO 10:00 [#A] Call Alice');

    const hr = createMockEditor(['- ---']);
    togglePriorityAxis(hr.editor, 0, keywords, []);
    cyclePriority(hr.editor, keywords, []);
    expect(hr.getLastTransaction()).toBeNull();

    const multi = createMockEditor(['- TODO First', '  - TODO Second']);
    const multiEditor = {
      ...multi.editor,
      listSelections: () => [
        {
          anchor: { line: 0, ch: 0 },
          head: { line: 1, ch: 5 },
        },
      ],
    } as unknown as Editor;
    cyclePriority(multiEditor, keywords, []);
    expect(multi.lines).toEqual(['- TODO [#A] First', '  - TODO [#A] Second']);
  });
});
