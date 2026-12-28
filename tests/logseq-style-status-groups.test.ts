import {
  buildStatusCountEntries,
  filterTasksByStatus,
  groupTasksByStatus,
  normalizeTaskStatus,
  orderStatusKeywords,
  planGroupedRenderWindow,
} from '../src/logseq-style/task-list-status-groups';
import {
  createBaseTask,
  createTestKeywordManager,
} from './helpers/test-helper';

describe('task-list-status-groups', () => {
  it('normalizes task status keywords', () => {
    expect(normalizeTaskStatus('  doing ')).toBe('DOING');
    expect(normalizeTaskStatus('todo')).toBe('TODO');
  });

  it('orders keywords using KeywordManager groups with unknown keywords before completed', () => {
    const km = createTestKeywordManager({
      additionalActiveKeywords: ['FOCUS'],
      additionalWaitingKeywords: ['PAUSED'],
      additionalCompletedKeywords: ['SHIPPED'],
    });

    const ordered = orderStatusKeywords(
      [
        'DONE',
        'custom-b',
        'TODO',
        'PAUSED',
        'DOING',
        'FOCUS',
        'custom-a',
        'SHIPPED',
        'NOW',
      ],
      km,
    );

    expect(ordered).toEqual([
      'NOW',
      'DOING',
      'FOCUS',
      'TODO',
      'PAUSED',
      'CUSTOM-A',
      'CUSTOM-B',
      'DONE',
      'SHIPPED',
    ]);
  });

  it('falls back to built-in keyword ordering when KeywordManager is partial or missing', () => {
    const ordered = orderStatusKeywords(
      ['DONE', 'WAITING', 'TODO', 'DOING'],
      null,
    );
    expect(ordered).toEqual(['DOING', 'TODO', 'WAITING', 'DONE']);
  });

  it('counts tasks per status and preserves an empty active exclusive status', () => {
    const km = createTestKeywordManager();
    const tasks = [
      createBaseTask({ state: 'todo', line: 0 }),
      createBaseTask({ state: 'TODO', line: 1 }),
      createBaseTask({ state: 'DOING', line: 2 }),
      createBaseTask({ state: 'DONE', line: 3, completed: true }),
    ];

    expect(buildStatusCountEntries(tasks, km, null)).toEqual([
      { keyword: 'DOING', count: 1 },
      { keyword: 'TODO', count: 2 },
      { keyword: 'DONE', count: 1 },
    ]);

    expect(buildStatusCountEntries(tasks, km, 'WAITING')).toEqual([
      { keyword: 'DOING', count: 1 },
      { keyword: 'TODO', count: 2 },
      { keyword: 'WAITING', count: 0 },
      { keyword: 'DONE', count: 1 },
    ]);
  });

  it('filters tasks by normalized active status', () => {
    const tasks = [
      createBaseTask({ state: 'todo', line: 0 }),
      createBaseTask({ state: 'DOING', line: 1 }),
      createBaseTask({ state: 'TODO', line: 2 }),
    ];

    expect(filterTasksByStatus(tasks, null)).toHaveLength(3);
    expect(filterTasksByStatus(tasks, 'TODO').map((t) => t.line)).toEqual([
      0, 2,
    ]);
  });

  it('groups tasks while preserving intra-group order and omitting empty groups', () => {
    const km = createTestKeywordManager();
    const tasks = [
      createBaseTask({ path: 'b.md', state: 'TODO', line: 0 }),
      createBaseTask({ path: 'a.md', state: 'DONE', line: 1, completed: true }),
      createBaseTask({ path: 'c.md', state: 'DOING', line: 2 }),
      createBaseTask({ path: 'd.md', state: 'TODO', line: 3 }),
    ];

    const sections = groupTasksByStatus(tasks, km);
    expect(sections.map((s) => s.keyword)).toEqual(['DOING', 'TODO', 'DONE']);
    expect(sections[1].tasks.map((t) => t.path)).toEqual(['b.md', 'd.md']);
  });

  it('plans lazy render window without letting collapsed sections consume row budget', () => {
    const km = createTestKeywordManager();
    const tasks = [
      ...Array.from({ length: 10 }, (_, i) =>
        createBaseTask({ path: `doing-${i}.md`, state: 'DOING', line: i }),
      ),
      ...Array.from({ length: 5 }, (_, i) =>
        createBaseTask({ path: `todo-${i}.md`, state: 'TODO', line: i }),
      ),
      ...Array.from({ length: 5 }, (_, i) =>
        createBaseTask({ path: `wait-${i}.md`, state: 'WAITING', line: i }),
      ),
    ];

    const sections = groupTasksByStatus(tasks, km);
    const collapsed = new Set(['DOING']);
    const result = planGroupedRenderWindow(sections, collapsed, 7);

    expect(result.totalExpandableTasks).toBe(10);
    expect(result.renderedTaskCount).toBe(7);
    expect(result.renderedSections).toEqual([
      { keyword: 'DOING', totalCount: 10, collapsed: true, tasks: [] },
      {
        keyword: 'TODO',
        totalCount: 5,
        collapsed: false,
        tasks: sections[1].tasks,
      },
      {
        keyword: 'WAITING',
        totalCount: 5,
        collapsed: false,
        tasks: sections[2].tasks.slice(0, 2),
      },
    ]);
  });
});
