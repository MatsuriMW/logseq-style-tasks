/**
 * @jest-environment jsdom
 */

import { installObsidianDomMocks } from './helpers/obsidian-dom-mock';
import { TaskListStatusStrip } from '../src/logseq-style/task-list-status-strip';
import {
  captureStickyCollapseScrollTarget,
  createStatusSectionElement,
  updateStatusSectionElement,
} from '../src/logseq-style/task-list-status-sections';

jest.mock('obsidian', () => ({
  setIcon: jest.fn(),
  setTooltip: jest.fn(),
}));

beforeAll(() => {
  installObsidianDomMocks();
});

describe('TaskListStatusStrip', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    activeDocument.body.innerHTML = '';
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('hides when empty and no active status is selected', () => {
    const toolbar = activeDocument.createElement('div');
    const strip = new TaskListStatusStrip({ onSelectStatus: jest.fn() });
    strip.mount(toolbar);

    strip.update(0, [], null);
    const stripEl = toolbar.querySelector('.tsq-status-strip');
    expect(stripEl?.classList.contains('todoseq-hidden')).toBe(true);
    strip.destroy();
  });

  it('reuses pill nodes in place and handles exclusive selection + toggle back', () => {
    const onSelectStatus = jest.fn();
    const toolbar = activeDocument.createElement('div');
    activeDocument.body.appendChild(toolbar);
    const strip = new TaskListStatusStrip({ onSelectStatus });
    strip.mount(toolbar);

    strip.update(
      3,
      [
        { keyword: 'DOING', count: 1 },
        { keyword: 'TODO', count: 2 },
      ],
      null,
    );
    const todoBefore = toolbar.querySelector(
      'button.tsq-status-pill[data-status="TODO"]',
    ) as HTMLButtonElement;
    expect(todoBefore).not.toBeNull();
    expect(todoBefore.getAttribute('aria-selected')).toBe('false');

    strip.update(
      4,
      [
        { keyword: 'DOING', count: 1 },
        { keyword: 'TODO', count: 3 },
      ],
      'TODO',
    );
    const todoAfter = toolbar.querySelector(
      'button.tsq-status-pill[data-status="TODO"]',
    ) as HTMLButtonElement;
    expect(todoAfter).toBe(todoBefore);
    expect(todoAfter.classList.contains('is-active')).toBe(true);
    expect(todoAfter.getAttribute('aria-selected')).toBe('true');
    expect(todoAfter.querySelector('.tsq-status-pill-count')?.textContent).toBe(
      '3',
    );

    // Clicking active exclusive pill returns to null (All)
    todoAfter.click();
    expect(onSelectStatus).toHaveBeenLastCalledWith(null);

    // Clicking another status selects it
    const doingBtn = toolbar.querySelector(
      'button.tsq-status-pill[data-status="DOING"]',
    ) as HTMLButtonElement;
    doingBtn.click();
    expect(onSelectStatus).toHaveBeenLastCalledWith('DOING');

    strip.destroy();
  });

  it('supports arrow/home/end keyboard navigation across pills', () => {
    const toolbar = activeDocument.createElement('div');
    activeDocument.body.appendChild(toolbar);
    const strip = new TaskListStatusStrip({ onSelectStatus: jest.fn() });
    strip.mount(toolbar);

    strip.update(
      3,
      [
        { keyword: 'DOING', count: 1 },
        { keyword: 'TODO', count: 2 },
      ],
      null,
    );

    const pills = Array.from(
      toolbar.querySelectorAll<HTMLButtonElement>('button.tsq-status-pill'),
    );
    pills[0].focus();
    pills[0].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    );
    expect(activeDocument.activeElement).toBe(pills[1]);

    pills[1].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'End', bubbles: true }),
    );
    expect(activeDocument.activeElement).toBe(pills[2]);

    pills[2].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Home', bubbles: true }),
    );
    expect(activeDocument.activeElement).toBe(pills[0]);

    strip.destroy();
  });

  it('pulses destination pill and cleans up class after timeout', () => {
    const toolbar = activeDocument.createElement('div');
    activeDocument.body.appendChild(toolbar);
    const strip = new TaskListStatusStrip({ onSelectStatus: jest.fn() });
    strip.mount(toolbar);

    strip.update(2, [{ keyword: 'DOING', count: 2 }], 'TODO');
    strip.pulseStatus('doing');

    const doingPill = toolbar.querySelector(
      'button.tsq-status-pill[data-status="DOING"]',
    ) as HTMLButtonElement;
    expect(doingPill.classList.contains('tsq-pill-pulse')).toBe(true);

    jest.advanceTimersByTime(950);
    expect(doingPill.classList.contains('tsq-pill-pulse')).toBe(false);
    strip.destroy();
  });
});

describe('task-list-status-sections', () => {
  it('creates and updates sticky status sections in place preserving header focus node', () => {
    const onToggle = jest.fn();
    const { sectionEl, listEl } = createStatusSectionElement(
      'TODO',
      4,
      false,
      onToggle,
    );
    const headerBefore = sectionEl.querySelector(
      '.tsq-status-section-header',
    ) as HTMLButtonElement;
    expect(headerBefore.getAttribute('aria-expanded')).toBe('true');

    headerBefore.click();
    expect(onToggle).toHaveBeenCalledWith('TODO', sectionEl);

    const updatedList = updateStatusSectionElement(sectionEl, 'TODO', 9, true);
    const headerAfter = sectionEl.querySelector(
      '.tsq-status-section-header',
    ) as HTMLButtonElement;
    expect(headerAfter).toBe(headerBefore);
    expect(updatedList).toBe(listEl);
    expect(sectionEl.classList.contains('is-collapsed')).toBe(true);
    expect(headerAfter.getAttribute('aria-expanded')).toBe('false');
    expect(
      headerAfter.querySelector('.tsq-status-section-count')?.textContent,
    ).toBe('9');
  });

  it('captures sticky collapse scroll target only when scrolled into an open section', () => {
    const scrollContainer = activeDocument.createElement('div');
    const { sectionEl } = createStatusSectionElement(
      'TODO',
      10,
      false,
      jest.fn(),
    );
    Object.defineProperty(sectionEl, 'offsetTop', { value: 120 });

    Object.defineProperty(scrollContainer, 'scrollTop', {
      value: 300,
      configurable: true,
    });
    expect(
      captureStickyCollapseScrollTarget(scrollContainer, sectionEl, false),
    ).toBe(120);
    expect(
      captureStickyCollapseScrollTarget(scrollContainer, sectionEl, true),
    ).toBeNull();

    Object.defineProperty(scrollContainer, 'scrollTop', {
      value: 100,
      configurable: true,
    });
    expect(
      captureStickyCollapseScrollTarget(scrollContainer, sectionEl, false),
    ).toBeNull();
  });
});
