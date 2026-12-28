import type { EditorView } from '@codemirror/view';
import { App, MarkdownView, Platform } from 'obsidian';
import { refreshEditorDecorationsEffect } from '../../utils/editor-refresh-effect';

export {
  hasRefreshEditorDecorationsEffect,
  refreshEditorDecorationsEffect,
} from '../../utils/editor-refresh-effect';

interface DeferredCompositionEntry {
  dom: HTMLElement;
  onCompositionEnd: () => void;
  timerId: number | null;
}

/**
 * Refreshes visible CodeMirror 6 editor decorations safely:
 * - uses `refreshEditorDecorationsEffect` instead of a dummy `selection` change;
 * - defers refreshes while an IME composition is active until after
 *   `compositionend` settles;
 * - owns and cancels all listeners and timers on `dispose()`.
 */
export class EditorDecorationRefresher {
  private deferredCompositions = new Map<
    EditorView,
    DeferredCompositionEntry
  >();
  private pendingMeasureTimers = new Map<EditorView, number>();
  private mobileLayoutTimer: number | null = null;

  refreshVisibleEditors(app: App): void {
    const leaves = app?.workspace?.getLeavesOfType?.('markdown');
    if (!leaves) return;

    let refreshed = false;
    for (const leaf of leaves) {
      const view = leaf.view;
      if (view instanceof MarkdownView && view.editor) {
        const editorView = (view.editor as { cm?: EditorView })?.cm;
        if (editorView && this.refreshEditorView(editorView)) {
          refreshed = true;
        }
      }
    }

    if (Platform.isMobile && !refreshed) {
      if (this.mobileLayoutTimer !== null) {
        window.clearTimeout(this.mobileLayoutTimer);
      }
      this.mobileLayoutTimer = window.setTimeout(() => {
        this.mobileLayoutTimer = null;
        app.workspace.trigger('layout-change');
      }, 50);
    }
  }

  refreshEditorView(editorView: EditorView): boolean {
    if (editorView.composing) {
      this.deferUntilCompositionEnd(editorView);
      return true;
    }
    return this.applyRefresh(editorView);
  }

  private deferUntilCompositionEnd(editorView: EditorView): void {
    this.clearPendingMeasureTimer(editorView);
    if (this.deferredCompositions.has(editorView)) return;

    const dom = editorView.contentDOM;
    if (!dom || typeof dom.addEventListener !== 'function') return;

    const entry: DeferredCompositionEntry = {
      dom,
      timerId: null,
      onCompositionEnd: () => {
        entry.timerId = window.setTimeout(() => {
          if (this.deferredCompositions.get(editorView) !== entry) return;
          this.deferredCompositions.delete(editorView);
          if (dom.isConnected === false) return;
          if (editorView.composing) {
            this.deferUntilCompositionEnd(editorView);
            return;
          }
          this.applyRefresh(editorView);
        }, 0);
      },
    };

    this.deferredCompositions.set(editorView, entry);
    dom.addEventListener('compositionend', entry.onCompositionEnd, {
      once: true,
    });
  }

  private applyRefresh(editorView: EditorView): boolean {
    let refreshed = false;

    if (typeof editorView.dispatch === 'function') {
      editorView.dispatch({
        effects: refreshEditorDecorationsEffect.of(null),
      });
      refreshed = true;
    }

    if (typeof editorView.requestMeasure === 'function') {
      editorView.requestMeasure();
      this.clearPendingMeasureTimer(editorView);
      const timerId = window.setTimeout(() => {
        if (this.pendingMeasureTimers.get(editorView) !== timerId) return;
        this.pendingMeasureTimers.delete(editorView);
        if (editorView.composing) return;
        if (editorView.contentDOM?.isConnected === false) return;
        editorView.requestMeasure();
      }, 0);
      this.pendingMeasureTimers.set(editorView, timerId);
      refreshed = true;
    }

    return refreshed;
  }

  private clearPendingMeasureTimer(editorView: EditorView): void {
    const timerId = this.pendingMeasureTimers.get(editorView);
    if (timerId !== undefined) {
      window.clearTimeout(timerId);
      this.pendingMeasureTimers.delete(editorView);
    }
  }

  dispose(): void {
    for (const entry of this.deferredCompositions.values()) {
      entry.dom.removeEventListener('compositionend', entry.onCompositionEnd);
      if (entry.timerId !== null) {
        window.clearTimeout(entry.timerId);
      }
    }
    this.deferredCompositions.clear();

    for (const timerId of this.pendingMeasureTimers.values()) {
      window.clearTimeout(timerId);
    }
    this.pendingMeasureTimers.clear();

    if (this.mobileLayoutTimer !== null) {
      window.clearTimeout(this.mobileLayoutTimer);
      this.mobileLayoutTimer = null;
    }
  }
}
