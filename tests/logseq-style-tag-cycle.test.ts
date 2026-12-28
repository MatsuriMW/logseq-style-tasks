import {
  getAllCycleKeywords,
  nextFromList,
} from '../src/logseq-style/cycle-groups';
import {
  cyclePriority,
  nextPriorityLetter,
} from '../src/logseq-style/priority';
import {
  TagCycleGroupCommands,
  cleanTags,
  cycleTagInLine,
  tagCycleGroupCommandId,
} from '../src/logseq-style/tag-cycle-groups';
import { createTestKeywordManager } from './helpers/test-helper';

jest.mock('obsidian', () => ({
  Notice: jest.fn(),
  MarkdownView: class MockMarkdownView {},
}));

describe('cycle-all-task-states helpers', () => {
  it('orders all non-archived keywords across groups without duplicates', () => {
    const km = createTestKeywordManager({
      additionalActiveKeywords: ['FOCUS'],
      additionalWaitingKeywords: ['PAUSED'],
      additionalCompletedKeywords: ['SHIPPED'],
      additionalArchivedKeywords: ['ARCHIVED'],
    });
    const all = getAllCycleKeywords(km);
    expect(all).toEqual([
      'TODO',
      'LATER',
      'NOW',
      'DOING',
      'IN-PROGRESS',
      'FOCUS',
      'WAIT',
      'WAITING',
      'PAUSED',
      'DONE',
      'CANCELED',
      'CANCELLED',
      'SHIPPED',
    ]);
    expect(all).not.toContain('ARCHIVED');
  });

  it('cycles through list and wraps around cleanly', () => {
    const list = ['TODO', 'LATER', 'DOING', 'DONE'];
    expect(nextFromList(list, '')).toBe('TODO');
    expect(nextFromList(list, 'todo')).toBe('LATER');
    expect(nextFromList(list, 'DONE')).toBe('TODO');
    expect(nextFromList(list, 'UNKNOWN')).toBe('TODO');
    expect(nextFromList([], 'TODO')).toBeNull();
  });
});

describe('cyclePriority', () => {
  it('cycles none -> A -> B -> C -> none', () => {
    expect(nextPriorityLetter('')).toBe('A');
    expect(nextPriorityLetter('A')).toBe('B');
    expect(nextPriorityLetter('B')).toBe('C');
    expect(nextPriorityLetter('C')).toBe('');
  });

  it('cycles priority on a task line in an editor transaction', () => {
    const lines = ['- TODO Write summary'];
    const transactions: unknown[] = [];
    const editor = {
      listSelections: () => [
        { anchor: { line: 0, ch: 2 }, head: { line: 0, ch: 2 } },
      ],
      getLine: (n: number) => lines[n],
      transaction: (tx: { changes: Array<{ text: string }> }) => {
        transactions.push(tx);
        lines[0] = tx.changes[0].text;
      },
    };
    const kws = ['TODO', 'DOING', 'DONE'];

    cyclePriority(editor as any, kws, []);
    expect(lines[0]).toBe('- TODO [#A] Write summary');

    cyclePriority(editor as any, kws, []);
    expect(lines[0]).toBe('- TODO [#B] Write summary');

    cyclePriority(editor as any, kws, []);
    expect(lines[0]).toBe('- TODO [#C] Write summary');

    cyclePriority(editor as any, kws, []);
    expect(lines[0]).toBe('- TODO Write summary');
    expect(transactions).toHaveLength(4);
  });
});

describe('tag-cycle-groups', () => {
  it('normalizes tags, drops blanks and whitespace entries, and deduplicates case-insensitively', () => {
    expect(
      cleanTags(['P1', '#p1', '  ##高  ', '', 'has space', '#work/urgent']),
    ).toEqual(['#P1', '#高', '#work/urgent']);
  });

  it('cycles none -> first -> next -> none without colliding with prefix tags', () => {
    const tags = ['#P1', '#P2', '#高'];
    // Should NOT match #P10 as #P1
    const r0 = cycleTagInLine('- TODO Review #P10 report', tags);
    expect(r0.line).toBe('- TODO Review #P10 report #P1');
    expect(r0.applied).toBe('#P1');

    const r1 = cycleTagInLine(r0.line, tags);
    expect(r1.line).toBe('- TODO Review #P10 report #P2');
    expect(r1.applied).toBe('#P2');

    const r2 = cycleTagInLine(r1.line, tags);
    expect(r2.line).toBe('- TODO Review #P10 report #高');
    expect(r2.applied).toBe('#高');

    const r3 = cycleTagInLine(r2.line, tags);
    expect(r3.line).toBe('- TODO Review #P10 report');
    expect(r3.applied).toBe('');
  });

  it('preserves trailing block anchors when adding, swapping, and removing tags', () => {
    const tags = ['#P1', '#P2'];
    const base = '- TODO Sync task ^todoseq-abc123';

    const a = cycleTagInLine(base, tags);
    expect(a.line).toBe('- TODO Sync task #P1 ^todoseq-abc123');

    const b = cycleTagInLine(a.line, tags);
    expect(b.line).toBe('- TODO Sync task #P2 ^todoseq-abc123');

    const c = cycleTagInLine(b.line, tags);
    expect(c.line).toBe('- TODO Sync task ^todoseq-abc123');
  });

  it('registers, updates, and destroys tag cycle commands', () => {
    const addCommand = jest.fn();
    const removeCommand = jest.fn();
    const group = { id: 'g1', name: 'Priority tags', tags: ['#P1', '#P2'] };
    const plugin = {
      settings: { tagCycleGroups: [group] },
      addCommand,
      removeCommand,
    };

    const manager = new TagCycleGroupCommands(plugin as any);
    manager.sync();
    expect(addCommand).toHaveBeenCalledWith(
      expect.objectContaining({
        id: tagCycleGroupCommandId(group),
        name: 'Cycle tags: Priority tags',
      }),
    );

    plugin.settings.tagCycleGroups = [];
    manager.sync();
    expect(removeCommand).toHaveBeenCalledWith(tagCycleGroupCommandId(group));

    plugin.settings.tagCycleGroups = [group];
    manager.sync();
    manager.destroy();
    expect(removeCommand).toHaveBeenCalledTimes(2);
  });
});
