import type { Task } from '../types/task';
import type { KeywordManager } from '../utils/keyword-manager';
import {
  BUILTIN_ACTIVE_KEYWORDS,
  BUILTIN_INACTIVE_KEYWORDS,
  BUILTIN_WAITING_KEYWORDS,
  BUILTIN_COMPLETED_KEYWORDS,
  BUILTIN_ARCHIVED_KEYWORDS,
} from '../utils/constants';

export interface StatusCountEntry {
  keyword: string;
  count: number;
}

export interface TaskStatusSection {
  keyword: string;
  tasks: Task[];
}

export interface RenderedTaskStatusSection {
  keyword: string;
  totalCount: number;
  collapsed: boolean;
  tasks: Task[];
}

export interface GroupedRenderWindow {
  renderedSections: RenderedTaskStatusSection[];
  renderedTaskCount: number;
  totalExpandableTasks: number;
}

const ORDERED_GROUPS = [
  'activeKeywords',
  'inactiveKeywords',
  'waitingKeywords',
] as const;

export function normalizeTaskStatus(state: string): string {
  return state.trim().toUpperCase();
}

function getGroupKeywords(
  group:
    | 'activeKeywords'
    | 'inactiveKeywords'
    | 'waitingKeywords'
    | 'completedKeywords'
    | 'archivedKeywords',
  keywordManager?: KeywordManager | null,
): readonly string[] {
  if (typeof keywordManager?.getKeywordsForGroup === 'function') {
    return keywordManager.getKeywordsForGroup(group);
  }
  switch (group) {
    case 'activeKeywords':
      return BUILTIN_ACTIVE_KEYWORDS;
    case 'inactiveKeywords':
      return BUILTIN_INACTIVE_KEYWORDS;
    case 'waitingKeywords':
      return BUILTIN_WAITING_KEYWORDS;
    case 'completedKeywords':
      return BUILTIN_COMPLETED_KEYWORDS;
    case 'archivedKeywords':
      return BUILTIN_ARCHIVED_KEYWORDS;
  }
}

/**
 * Order present task keywords by effective KeywordManager group order:
 * active -> inactive -> waiting -> unknown (alphabetical) -> completed -> archived.
 */
export function orderStatusKeywords(
  presentKeywords: Iterable<string>,
  keywordManager?: KeywordManager | null,
): string[] {
  const remaining = new Set<string>();
  for (const raw of presentKeywords) {
    const normalized = normalizeTaskStatus(raw);
    if (normalized.length > 0) remaining.add(normalized);
  }

  const ordered: string[] = [];
  const pushFromGroup = (
    group:
      | 'activeKeywords'
      | 'inactiveKeywords'
      | 'waitingKeywords'
      | 'completedKeywords'
      | 'archivedKeywords',
  ): void => {
    for (const kw of getGroupKeywords(group, keywordManager)) {
      const normalized = normalizeTaskStatus(kw);
      if (remaining.delete(normalized)) {
        ordered.push(normalized);
      }
    }
  };

  for (const group of ORDERED_GROUPS) {
    pushFromGroup(group);
  }

  const trailing: string[] = [];
  for (const group of ['completedKeywords', 'archivedKeywords'] as const) {
    for (const kw of getGroupKeywords(group, keywordManager)) {
      const normalized = normalizeTaskStatus(kw);
      if (remaining.delete(normalized)) {
        trailing.push(normalized);
      }
    }
  }

  const unknown = Array.from(remaining).sort((a, b) => a.localeCompare(b));
  return [...ordered, ...unknown, ...trailing];
}

/**
 * Build per-status counts from already filtered tasks (viewMode / future / search).
 * Keeps `activeStatus` at count 0 if the user moved the last task out of an
 * exclusive status view, so the selected pill does not vanish mid-interaction.
 */
export function buildStatusCountEntries(
  tasks: readonly Task[],
  keywordManager?: KeywordManager | null,
  activeStatus: string | null = null,
): StatusCountEntry[] {
  const counts = new Map<string, number>();
  for (const task of tasks) {
    const keyword = normalizeTaskStatus(task.state);
    if (!keyword) continue;
    counts.set(keyword, (counts.get(keyword) ?? 0) + 1);
  }

  const normalizedActive = activeStatus
    ? normalizeTaskStatus(activeStatus)
    : null;
  if (normalizedActive && !counts.has(normalizedActive)) {
    counts.set(normalizedActive, 0);
  }

  return orderStatusKeywords(counts.keys(), keywordManager).map((keyword) => ({
    keyword,
    count: counts.get(keyword) ?? 0,
  }));
}

export function filterTasksByStatus(
  tasks: readonly Task[],
  activeStatus: string | null,
): Task[] {
  if (!activeStatus) return tasks.slice();
  const normalized = normalizeTaskStatus(activeStatus);
  return tasks.filter((task) => normalizeTaskStatus(task.state) === normalized);
}

/**
 * Group tasks by normalized status keyword while preserving the caller's
 * intra-group task ordering. Empty groups are omitted.
 */
export function groupTasksByStatus(
  tasks: readonly Task[],
  keywordManager?: KeywordManager | null,
): TaskStatusSection[] {
  const buckets = new Map<string, Task[]>();
  for (const task of tasks) {
    const keyword = normalizeTaskStatus(task.state);
    if (!keyword) continue;
    const bucket = buckets.get(keyword);
    if (bucket) {
      bucket.push(task);
    } else {
      buckets.set(keyword, [task]);
    }
  }

  return orderStatusKeywords(buckets.keys(), keywordManager).map((keyword) => ({
    keyword,
    tasks: buckets.get(keyword) ?? [],
  }));
}

/**
 * Compute the lazy-loading render window across ordered sections.
 * Collapsed sections remain visible with their full `totalCount` and consume
 * zero task-row budget so collapsed backlogs do not starve open sections.
 */
export function planGroupedRenderWindow(
  sections: readonly TaskStatusSection[],
  collapsedStatuses: ReadonlySet<string>,
  limit: number,
): GroupedRenderWindow {
  const safeLimit = Math.max(0, limit);
  const renderedSections: RenderedTaskStatusSection[] = [];
  let renderedTaskCount = 0;
  let totalExpandableTasks = 0;
  let budgetExhausted = false;

  for (const section of sections) {
    const collapsed = collapsedStatuses.has(section.keyword);
    if (collapsed) {
      renderedSections.push({
        keyword: section.keyword,
        totalCount: section.tasks.length,
        collapsed: true,
        tasks: [],
      });
      continue;
    }

    totalExpandableTasks += section.tasks.length;
    if (budgetExhausted) continue;

    const remaining = safeLimit - renderedTaskCount;
    if (remaining <= 0) {
      budgetExhausted = true;
      continue;
    }

    const slice = section.tasks.slice(0, remaining);
    renderedTaskCount += slice.length;
    renderedSections.push({
      keyword: section.keyword,
      totalCount: section.tasks.length,
      collapsed: false,
      tasks: slice,
    });

    if (slice.length < section.tasks.length || renderedTaskCount >= safeLimit) {
      budgetExhausted = true;
    }
  }

  return {
    renderedSections,
    renderedTaskCount,
    totalExpandableTasks,
  };
}
