/**
 * Agent Deck journal records.
 *
 * Agent Deck writes AI auto-records into the daily note as task lines that carry
 * its 🤖 marker, e.g. `- DONE 🤖 10:00-10:12 project -> summary`. The marker is
 * how those records are told apart from tasks the user wrote by hand.
 *
 * Completed styling (strikethrough) is meant for the user's own tasks: an AI
 * record already says what happened through its keyword and timing, so TODOseq
 * leaves those lines unstruck. The line gets {@link AGENT_DECK_RECORD_CLASS} and
 * `styles.css` cancels the completed decoration beneath it.
 */

export const AGENT_DECK_RECORD_MARK = '🤖';

export const AGENT_DECK_RECORD_CLASS = 'todoseq-agent-record';

/** Host elements that own one rendered task line. */
const RECORD_HOST_SELECTOR = 'li, td, p, .todoseq-task';

/**
 * Completed records put everything after the keyword — including the 🤖 marker —
 * inside this container, so one small text check per completed line is enough.
 */
const COMPLETED_TEXT_SELECTOR = '.todoseq-completed-task-text';

export function isAgentDeckRecord(text: string | null | undefined): boolean {
  return typeof text === 'string' && text.includes(AGENT_DECK_RECORD_MARK);
}

/**
 * Tag rendered Agent Deck records with {@link AGENT_DECK_RECORD_CLASS}.
 *
 * Matching starts from the completed spans TODOseq just produced and stops at
 * the nearest task host, so a section-level container never leaks the class
 * onto neighbouring hand-written tasks.
 */
export function markAgentDeckRecords(root: HTMLElement): void {
  for (const span of Array.from(
    root.querySelectorAll(COMPLETED_TEXT_SELECTOR),
  )) {
    if (!isAgentDeckRecord(span.textContent)) continue;
    const host = span.closest(RECORD_HOST_SELECTOR);
    if (host instanceof HTMLElement) {
      host.classList.add(AGENT_DECK_RECORD_CLASS);
    }
  }
}
