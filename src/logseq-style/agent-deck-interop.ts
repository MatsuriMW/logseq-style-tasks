import type { App } from 'obsidian';

/**
 * Agent Deck interoperability helpers.
 *
 * 1. Auto-records: Agent Deck writes AI auto-records into daily notes as task
 *    lines carrying its 🤖 marker, e.g. `- DONE 🤖 10:00-10:12 project -> summary`.
 *    Even when the user turns completed strikethrough back on, these records
 *    already state what happened through their keyword and timing, so they stay
 *    unstruck via {@link AGENT_DECK_RECORD_CLASS}.
 * 2. Plugin detection: when Agent Deck is loaded/enabled in Obsidian, Logseq
 *    Style Tasks yields its fallback keyword/icon palette so Agent Deck's
 *    status colors take priority.
 */

export const AGENT_DECK_PLUGIN_ID = 'agent-deck';

export const AGENT_DECK_RECORD_MARK = '🤖';

export const AGENT_DECK_RECORD_CLASS = 'todoseq-agent-record';

/** Host elements that own one rendered task line. */
const RECORD_HOST_SELECTOR = 'li, td, p, .todoseq-task';

/**
 * Completed records put everything after the keyword — including the 🤖 marker —
 * inside this container, so one small text check per completed line is enough.
 */
const COMPLETED_TEXT_SELECTOR = '.todoseq-completed-task-text';

interface ObsidianPluginRegistry {
  plugins?: Record<string, unknown>;
  enabledPlugins?: ReadonlySet<string>;
}

type AppWithPlugins = App & { plugins?: ObsidianPluginRegistry };

export function isAgentDeckLoaded(app: App): boolean {
  const registry = (app as AppWithPlugins)?.plugins;
  if (!registry) return false;
  return Boolean(
    registry.plugins?.[AGENT_DECK_PLUGIN_ID] ||
    registry.enabledPlugins?.has(AGENT_DECK_PLUGIN_ID),
  );
}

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
