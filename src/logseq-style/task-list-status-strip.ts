import { setTooltip } from 'obsidian';
import {
  normalizeTaskStatus,
  type StatusCountEntry,
} from './task-list-status-groups';

const ALL_STATUS_KEY = 'ALL';
const PULSE_DURATION_MS = 900;

export interface TaskListStatusStripDeps {
  onSelectStatus(status: string | null): void;
}

/**
 * Compact horizontal status count strip mounted at the bottom of the Task List
 * toolbar. Reuses pill nodes in place by `data-status` so horizontal scroll
 * position and keyboard focus survive refreshes.
 */
export class TaskListStatusStrip {
  private stripEl: HTMLElement | null = null;
  private activeStatus: string | null = null;
  private pulseTimers = new Map<string, number>();

  constructor(private readonly deps: TaskListStatusStripDeps) {}

  mount(toolbar: HTMLElement): void {
    const strip = toolbar.createDiv({
      cls: 'tsq-status-strip todoseq-hidden',
      attr: {
        role: 'tablist',
        'aria-label': 'Filter tasks by status',
      },
    });
    strip.addEventListener('click', this.handleClick);
    strip.addEventListener('keydown', this.handleKeydown);
    this.stripEl = strip;
  }

  update(
    totalCount: number,
    entries: readonly StatusCountEntry[],
    activeStatus: string | null,
  ): void {
    const strip = this.stripEl;
    if (!strip) return;

    const normalizedActive = activeStatus
      ? normalizeTaskStatus(activeStatus)
      : null;
    this.activeStatus = normalizedActive;

    if (totalCount === 0 && normalizedActive === null) {
      strip.addClass('todoseq-hidden');
      strip.empty();
      return;
    }

    strip.removeClass('todoseq-hidden');

    const existingPills = new Map<string, HTMLButtonElement>();
    for (const child of Array.from(strip.children)) {
      if (child instanceof HTMLButtonElement) {
        const key = child.getAttribute('data-status');
        if (key) existingPills.set(key, child);
      }
    }

    const orderedPills: HTMLButtonElement[] = [];
    const desiredKeys = new Set<string>();

    // Leading "All" pill
    desiredKeys.add(ALL_STATUS_KEY);
    const allPill = this.upsertPill(
      existingPills.get(ALL_STATUS_KEY) ?? null,
      ALL_STATUS_KEY,
      'All',
      totalCount,
      normalizedActive === null,
      false,
      false,
    );
    orderedPills.push(allPill);

    for (const entry of entries) {
      const key = normalizeTaskStatus(entry.keyword);
      desiredKeys.add(key);
      const pill = this.upsertPill(
        existingPills.get(key) ?? null,
        key,
        key,
        entry.count,
        normalizedActive === key,
        entry.count === 0,
        true,
      );
      orderedPills.push(pill);
    }

    // Remove stale pills before reordering so live indices match orderedPills.
    for (const [key, pill] of existingPills.entries()) {
      if (!desiredKeys.has(key)) {
        pill.remove();
      }
    }

    for (let i = 0; i < orderedPills.length; i++) {
      const wanted = orderedPills[i];
      if (strip.children[i] !== wanted) {
        strip.insertBefore(wanted, strip.children[i] ?? null);
      }
    }
  }

  /** Briefly highlight a destination pill when a task moves out of an exclusive zone. */
  pulseStatus(keyword: string): void {
    const strip = this.stripEl;
    if (!strip) return;
    const key = normalizeTaskStatus(keyword);
    const pill = Array.from(
      strip.querySelectorAll<HTMLButtonElement>('button.tsq-status-pill'),
    ).find((el) => el.getAttribute('data-status') === key);
    if (!pill) return;

    const prevTimer = this.pulseTimers.get(key);
    if (prevTimer !== undefined) {
      window.clearTimeout(prevTimer);
    }

    pill.removeClass('tsq-pill-pulse');
    // Restart animation if the same status receives consecutive moves.
    void pill.offsetWidth;
    pill.addClass('tsq-pill-pulse');

    const timer = window.setTimeout(() => {
      this.pulseTimers.delete(key);
      pill.removeClass('tsq-pill-pulse');
    }, PULSE_DURATION_MS);
    this.pulseTimers.set(key, timer);
  }

  clear(): void {
    const strip = this.stripEl;
    if (!strip) return;
    strip.addClass('todoseq-hidden');
    strip.empty();
  }

  destroy(): void {
    for (const timer of this.pulseTimers.values()) {
      window.clearTimeout(timer);
    }
    this.pulseTimers.clear();
    if (this.stripEl) {
      this.stripEl.removeEventListener('click', this.handleClick);
      this.stripEl.removeEventListener('keydown', this.handleKeydown);
      this.stripEl = null;
    }
    this.activeStatus = null;
  }

  private upsertPill(
    existing: HTMLButtonElement | null,
    key: string,
    label: string,
    count: number,
    isActive: boolean,
    isEmpty: boolean,
    withDot: boolean,
  ): HTMLButtonElement {
    const strip = this.stripEl!;
    let pill = existing;
    if (!pill) {
      pill = strip.createEl('button', {
        cls: 'tsq-status-pill',
        attr: {
          type: 'button',
          role: 'tab',
          'data-status': key,
        },
      });
      if (withDot) {
        pill.setAttr('data-task-keyword', key);
        pill.createSpan({
          cls: 'tsq-status-pill-dot',
          attr: { 'aria-hidden': 'true' },
        });
      }
      pill.createSpan({ cls: 'tsq-status-pill-label', text: label });
      pill.createSpan({ cls: 'tsq-status-pill-count', text: String(count) });
    } else {
      const labelEl = pill.querySelector<HTMLElement>('.tsq-status-pill-label');
      if (labelEl && labelEl.textContent !== label) labelEl.setText(label);
      const countEl = pill.querySelector<HTMLElement>('.tsq-status-pill-count');
      const countText = String(count);
      if (countEl && countEl.textContent !== countText) {
        countEl.setText(countText);
      }
    }

    pill.toggleClass('is-active', isActive);
    pill.toggleClass('is-empty', isEmpty && !isActive);
    pill.setAttr('aria-selected', String(isActive));
    pill.setAttr('tabindex', isActive ? '0' : '-1');

    const tooltip =
      key === ALL_STATUS_KEY
        ? `Show all tasks (${count})`
        : isActive
          ? `Showing only ${label} tasks (${count}). Click to show all.`
          : `Show only ${label} tasks (${count})`;
    setTooltip(pill, tooltip);
    pill.setAttr('aria-label', `${label}, ${count} tasks`);

    return pill;
  }

  private handleClick = (event: MouseEvent): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const pill = target.closest<HTMLButtonElement>('button.tsq-status-pill');
    if (!pill) return;

    const status = pill.getAttribute('data-status');
    if (!status) return;
    if (status === ALL_STATUS_KEY || status === this.activeStatus) {
      this.deps.onSelectStatus(null);
      return;
    }
    this.deps.onSelectStatus(status);
  };

  private handleKeydown = (event: KeyboardEvent): void => {
    const strip = this.stripEl;
    if (!strip) return;
    if (
      event.key !== 'ArrowLeft' &&
      event.key !== 'ArrowRight' &&
      event.key !== 'Home' &&
      event.key !== 'End'
    ) {
      return;
    }

    const pills = Array.from(
      strip.querySelectorAll<HTMLButtonElement>('button.tsq-status-pill'),
    );
    if (pills.length === 0) return;

    const target = event.target;
    const currentIndex =
      target instanceof HTMLButtonElement ? pills.indexOf(target) : -1;
    if (currentIndex === -1) return;

    event.preventDefault();
    let nextIndex = currentIndex;
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % pills.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + pills.length) % pills.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = pills.length - 1;
    }

    pills[nextIndex].focus();
  };
}
