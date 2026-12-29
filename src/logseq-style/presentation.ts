import type { EventRef } from 'obsidian';
import type TodoTracker from '../main';
import { isAgentDeckLoaded } from './agent-deck-interop';

export const NO_COMPLETED_STRIKETHROUGH_CLASS =
  'tsq-no-completed-strikethrough';
export const AGENT_DECK_ACTIVE_CLASS = 'tsq-agent-deck-active';

type WorkspaceWithEvents = {
  on?: (name: string, callback: (...args: unknown[]) => void) => EventRef;
  onLayoutReady?: (callback: () => void) => void;
};

/**
 * Keeps `document.body` classes synchronized across the main window and any
 * Obsidian pop-out windows:
 * - `tsq-no-completed-strikethrough`: suppresses completed/archived line-through
 *   when `completedTaskStrikethrough` is off (the default).
 * - `tsq-agent-deck-active`: yields Logseq Style Tasks' fallback keyword/icon
 *   palette whenever Agent Deck is loaded.
 */
export class LogseqPresentationController {
  private trackedDocs = new Set<Document>();

  constructor(private plugin: TodoTracker) {}

  register(): void {
    this.sync();

    const workspace = this.plugin.app?.workspace as
      WorkspaceWithEvents | undefined;
    if (!workspace) return;

    if (typeof workspace.on === 'function') {
      const winRef = workspace.on('window-open', (...args: unknown[]) => {
        const win = args[1] as { document?: Document } | undefined;
        if (win?.document) {
          this.trackedDocs.add(win.document);
        }
        this.sync();
      });
      if (winRef && typeof this.plugin.registerEvent === 'function') {
        this.plugin.registerEvent(winRef);
      }

      const cssRef = workspace.on('css-change', () => {
        this.sync();
      });
      if (cssRef && typeof this.plugin.registerEvent === 'function') {
        this.plugin.registerEvent(cssRef);
      }
    }

    if (typeof workspace.onLayoutReady === 'function') {
      workspace.onLayoutReady(() => {
        this.sync();
      });
    }
  }

  sync(): void {
    const mainDoc =
      typeof activeDocument !== 'undefined'
        ? activeDocument
        : typeof activeWindow !== 'undefined'
          ? activeWindow.document
          : undefined;
    if (mainDoc) {
      this.trackedDocs.add(mainDoc);
    }

    const hideStrikethrough = !this.plugin.settings.completedTaskStrikethrough;
    const agentDeckActive = isAgentDeckLoaded(this.plugin.app);

    for (const doc of this.trackedDocs) {
      const classList = doc.body?.classList;
      if (!classList) continue;
      classList.toggle(NO_COMPLETED_STRIKETHROUGH_CLASS, hideStrikethrough);
      classList.toggle(AGENT_DECK_ACTIVE_CLASS, agentDeckActive);
    }
  }

  destroy(): void {
    for (const doc of this.trackedDocs) {
      const classList = doc.body?.classList;
      if (!classList) continue;
      classList.remove(NO_COMPLETED_STRIKETHROUGH_CLASS);
      classList.remove(AGENT_DECK_ACTIVE_CLASS);
    }
    this.trackedDocs.clear();
  }
}
