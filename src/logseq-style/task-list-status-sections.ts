import { setIcon, setTooltip } from 'obsidian';

export interface StatusSectionElements {
  sectionEl: HTMLLIElement;
  listEl: HTMLUListElement;
}

/**
 * Build a collapsible sticky status section container. Task rows live inside
 * `listEl` so the outer `ul.todoseq-task-list` can reconcile sections in place.
 */
export function createStatusSectionElement(
  keyword: string,
  count: number,
  collapsed: boolean,
  onToggle: (keyword: string, sectionEl: HTMLLIElement) => void,
  ownerDoc: Document = activeDocument,
): StatusSectionElements {
  const sectionEl = ownerDoc.createElement('li');
  sectionEl.addClass('tsq-status-section');
  sectionEl.setAttr('data-task-keyword', keyword);
  sectionEl.toggleClass('is-collapsed', collapsed);

  const header = sectionEl.createEl('button', {
    cls: 'tsq-status-section-header',
    attr: {
      type: 'button',
      'aria-expanded': String(!collapsed),
      'aria-label': `${keyword} section, ${count} ${count === 1 ? 'task' : 'tasks'}`,
    },
  });
  setTooltip(header, `Toggle ${keyword} section`);

  header.createSpan({
    cls: 'tsq-status-section-bar',
    attr: { 'aria-hidden': 'true' },
  });
  const caretEl = header.createSpan({
    cls: 'tsq-status-section-caret',
    attr: { 'aria-hidden': 'true' },
  });
  setIcon(caretEl, 'chevron-down');
  header.createSpan({
    cls: 'tsq-status-section-label',
    text: keyword,
  });
  header.createSpan({
    cls: 'tsq-status-section-count',
    text: String(count),
  });
  header.createSpan({
    cls: 'tsq-status-section-hint',
    text: 'Collapsed',
  });

  header.addEventListener('click', () => {
    onToggle(keyword, sectionEl);
  });

  const listEl = sectionEl.createEl('ul', {
    cls: 'tsq-status-section-list',
  });
  listEl.toggleClass('is-collapsed', collapsed);

  return { sectionEl, listEl };
}

/**
 * Update an existing status section header in place without replacing its
 * `<button>`, preserving keyboard focus across refreshes.
 */
export function updateStatusSectionElement(
  sectionEl: HTMLLIElement,
  keyword: string,
  count: number,
  collapsed: boolean,
): HTMLUListElement {
  sectionEl.setAttr('data-task-keyword', keyword);
  sectionEl.toggleClass('is-collapsed', collapsed);

  const header = sectionEl.querySelector<HTMLButtonElement>(
    '.tsq-status-section-header',
  );
  if (header) {
    header.setAttr('aria-expanded', String(!collapsed));
    header.setAttr(
      'aria-label',
      `${keyword} section, ${count} ${count === 1 ? 'task' : 'tasks'}`,
    );
    setTooltip(header, `Toggle ${keyword} section`);

    const labelEl = header.querySelector<HTMLElement>(
      '.tsq-status-section-label',
    );
    if (labelEl && labelEl.textContent !== keyword) labelEl.setText(keyword);

    const countEl = header.querySelector<HTMLElement>(
      '.tsq-status-section-count',
    );
    const countText = String(count);
    if (countEl && countEl.textContent !== countText) {
      countEl.setText(countText);
    }
  }

  let listEl = sectionEl.querySelector<HTMLUListElement>(
    'ul.tsq-status-section-list',
  );
  if (!listEl) {
    listEl = sectionEl.createEl('ul', {
      cls: 'tsq-status-section-list',
    });
  }
  listEl.toggleClass('is-collapsed', collapsed);
  return listEl;
}

/**
 * When the user collapses a long section via its sticky header while scrolled
 * inside that section, return the section's offsetTop so the scroll container
 * snaps back cleanly instead of leaving the viewport stranded below it.
 */
export function captureStickyCollapseScrollTarget(
  scrollContainer: HTMLElement | null,
  sectionEl: HTMLLIElement,
  wasCollapsed: boolean,
): number | null {
  if (wasCollapsed || !scrollContainer) return null;
  const sectionTop = sectionEl.offsetTop;
  if (scrollContainer.scrollTop > sectionTop + 8) {
    return sectionTop;
  }
  return null;
}
