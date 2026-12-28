import { setTooltip } from 'obsidian';
import {
  formatCompactTimestampPair,
  parseMetadataTimestampLine,
  type ParsedMetadataTimestamp,
} from './compact-timestamps';

const TASK_KEYWORD_SELECTOR =
  '.todoseq-keyword-formatted, .todoseq-task, .todoseq-completed-task-text, .todoseq-archived-task-text';

function hidePrecedingBreak(node: HTMLElement): void {
  let prev: ChildNode | null = node.previousSibling;
  while (prev && prev.nodeType === Node.TEXT_NODE) {
    if ((prev.textContent ?? '').trim().length > 0) return;
    prev = prev.previousSibling;
  }
  if (prev instanceof HTMLElement && prev.tagName === 'BR') {
    prev.addClass('tsq-compact-ts-hidden');
  }
}

function findInlineInsertAnchor(host: HTMLElement): ChildNode | null {
  for (const child of Array.from(host.childNodes)) {
    if (child instanceof HTMLElement) {
      if (
        child.tagName === 'BR' ||
        child.tagName === 'UL' ||
        child.tagName === 'OL' ||
        child.classList.contains('todoseq-started-line') ||
        child.classList.contains('todoseq-closed-line') ||
        child.classList.contains('todoseq-scheduled-line') ||
        child.classList.contains('todoseq-deadline-line')
      ) {
        return child;
      }
    }
  }
  return null;
}

/**
 * In Reading view, hide standard `.todoseq-started-line` / `.todoseq-closed-line`
 * spans and display a compact inline `<code>` chip at the end of the task line.
 */
export function applyCompactTimestampsInReader(
  element: HTMLElement,
  format: string,
): void {
  const metadataLines = element.querySelectorAll<HTMLElement>(
    '.todoseq-started-line, .todoseq-closed-line',
  );
  if (metadataLines.length === 0) return;

  const grouped = new Map<HTMLElement, HTMLElement[]>();
  for (const lineEl of Array.from(metadataLines)) {
    const host = lineEl.parentElement;
    if (!host || !host.querySelector(TASK_KEYWORD_SELECTOR)) continue;
    const bucket = grouped.get(host);
    if (bucket) {
      bucket.push(lineEl);
    } else {
      grouped.set(host, [lineEl]);
    }
  }

  for (const [host, lines] of grouped.entries()) {
    // Avoid duplicating pills if a container is processed twice.
    host.querySelector('.tsq-compact-ts')?.remove();

    let started: ParsedMetadataTimestamp | null = null;
    let closed: ParsedMetadataTimestamp | null = null;
    const validLineEls: HTMLElement[] = [];

    for (const lineEl of lines) {
      const parsed = parseMetadataTimestampLine(lineEl.textContent ?? '');
      if (!parsed) continue;
      validLineEls.push(lineEl);
      if (parsed.kind === 'started' && !started) started = parsed;
      if (parsed.kind === 'closed' && !closed) closed = parsed;
    }

    const display = formatCompactTimestampPair(started, closed, format);
    if (!display || validLineEls.length === 0) continue;

    for (const lineEl of validLineEls) {
      hidePrecedingBreak(lineEl);
      lineEl.addClass('tsq-compact-ts-hidden');
    }

    const chip = host.ownerDocument.createElement('code');
    chip.addClass('tsq-compact-ts');
    chip.setText(display.text);
    chip.setAttr('aria-label', display.tooltip.replace(/\n/g, '; '));
    setTooltip(chip, display.tooltip);

    const anchor = findInlineInsertAnchor(host);
    if (anchor) {
      host.insertBefore(chip, anchor);
    } else {
      host.appendChild(chip);
    }
  }
}
