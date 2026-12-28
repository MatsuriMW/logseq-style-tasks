/**
 * @jest-environment jsdom
 */

import { EditorState } from '@codemirror/state';
import { EditorView, ViewUpdate } from '@codemirror/view';
import { App, MarkdownView, Platform } from 'obsidian';
import {
  EditorDecorationRefresher,
  hasRefreshEditorDecorationsEffect,
  refreshEditorDecorationsEffect,
} from '../src/view/editor-extensions/editor-decoration-refresh';
import { taskKeywordPlugin } from '../src/view/editor-extensions/task-formatting';
import { keywordIconsExtension } from '../src/logseq-style/keyword-icons';
import { TaskParser } from '../src/parser/task-parser';
import {
  createBaseSettings,
  createTestKeywordManager,
} from './helpers/test-helper';
import { installObsidianDomMocks } from './helpers/obsidian-dom-mock';

jest.mock('obsidian', () => ({
  MarkdownView: class MarkdownView {
    editor: unknown = null;
  },
  Platform: { isMobile: false },
  editorInfoField: undefined,
  setIcon: jest.fn(),
  setTooltip: jest.fn(),
}));

function createMockApp(views: EditorView[]) {
  const trigger = jest.fn();
  const leaves = views.map((cm) => {
    const view = new MarkdownView();
    (view as unknown as { editor: { cm: EditorView } }).editor = { cm };
    return { view };
  });
  const app = {
    workspace: {
      getLeavesOfType: jest.fn().mockReturnValue(leaves),
      trigger,
    },
  } as unknown as App;
  return { app, trigger };
}

function createFakeEditorView(options?: {
  composing?: boolean;
  connected?: boolean;
}) {
  const dom = document.createElement('div');
  if (options?.connected !== false) {
    document.body.appendChild(dom);
  }
  const dispatch = jest.fn();
  const requestMeasure = jest.fn();
  const view = {
    composing: options?.composing ?? false,
    contentDOM: dom,
    dispatch,
    requestMeasure,
  } as unknown as EditorView & { composing: boolean };
  return { view, dom, dispatch, requestMeasure };
}

describe('EditorDecorationRefresher', () => {
  const originalIsMobile = Platform.isMobile;

  beforeAll(() => {
    installObsidianDomMocks();
  });

  beforeEach(() => {
    jest.useFakeTimers();
    (Platform as { isMobile: boolean }).isMobile = false;
  });

  afterEach(() => {
    jest.useRealTimers();
    (Platform as { isMobile: boolean }).isMobile = originalIsMobile;
    document.body.innerHTML = '';
  });

  it('dispatches refreshEditorDecorationsEffect without selection and requests measure', () => {
    const { view, dispatch, requestMeasure } = createFakeEditorView();
    const { app } = createMockApp([view]);
    const refresher = new EditorDecorationRefresher();

    refresher.refreshVisibleEditors(app);

    expect(dispatch).toHaveBeenCalledTimes(1);
    const spec = dispatch.mock.calls[0][0];
    expect(spec.selection).toBeUndefined();
    expect(spec.effects.is(refreshEditorDecorationsEffect)).toBe(true);
    expect(requestMeasure).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(0);
    expect(requestMeasure).toHaveBeenCalledTimes(2);
    refresher.dispose();
  });

  it('returns false from hasRefreshEditorDecorationsEffect when transactions are missing', () => {
    const update = {
      docChanged: true,
      selectionSet: false,
    } as unknown as ViewUpdate;
    expect(hasRefreshEditorDecorationsEffect(update)).toBe(false);
  });

  it('defers refreshes while composing and cancels pending follow-up measure timers', () => {
    const { view, dom, dispatch, requestMeasure } = createFakeEditorView({
      composing: false,
    });
    const refresher = new EditorDecorationRefresher();

    // First refresh schedules a follow-up requestMeasure timer at t=0.
    expect(refresher.refreshEditorView(view)).toBe(true);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(requestMeasure).toHaveBeenCalledTimes(1);

    // Composition starts before the follow-up timer fires.
    view.composing = true;
    dispatch.mockClear();
    requestMeasure.mockClear();

    // Multiple refresh calls during one composition coalesce.
    expect(refresher.refreshEditorView(view)).toBe(true);
    expect(refresher.refreshEditorView(view)).toBe(true);
    jest.advanceTimersByTime(10);

    expect(dispatch).not.toHaveBeenCalled();
    expect(requestMeasure).not.toHaveBeenCalled();

    // Ending composition runs exactly one deferred refresh on the next tick.
    view.composing = false;
    dom.dispatchEvent(new Event('compositionend'));
    expect(dispatch).not.toHaveBeenCalled();

    jest.advanceTimersByTime(0);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch.mock.calls[0][0].selection).toBeUndefined();
    expect(requestMeasure).toHaveBeenCalledTimes(1);

    // Follow-up compositionend does nothing because listener was once:true.
    dispatch.mockClear();
    dom.dispatchEvent(new Event('compositionend'));
    jest.advanceTimersByTime(10);
    expect(dispatch).not.toHaveBeenCalled();

    refresher.dispose();
  });

  it('re-defers if composing becomes true again before the post-compositionend tick runs', () => {
    const { view, dom, dispatch } = createFakeEditorView({ composing: true });
    const refresher = new EditorDecorationRefresher();

    refresher.refreshEditorView(view);
    dom.dispatchEvent(new Event('compositionend'));
    // A second composition begins synchronously before setTimeout(0) executes.
    jest.advanceTimersByTime(0);

    expect(dispatch).not.toHaveBeenCalled();

    view.composing = false;
    dom.dispatchEvent(new Event('compositionend'));
    jest.advanceTimersByTime(0);
    expect(dispatch).toHaveBeenCalledTimes(1);

    refresher.dispose();
  });

  it('skips deferred refresh if contentDOM is disconnected before compositionend completes', () => {
    const { view, dom, dispatch, requestMeasure } = createFakeEditorView({
      composing: true,
    });
    const refresher = new EditorDecorationRefresher();

    refresher.refreshEditorView(view);
    dom.remove();
    view.composing = false;
    dom.dispatchEvent(new Event('compositionend'));
    jest.advanceTimersByTime(10);

    expect(dispatch).not.toHaveBeenCalled();
    expect(requestMeasure).not.toHaveBeenCalled();
    refresher.dispose();
  });

  it('removes listeners and cancels all timers on dispose()', () => {
    (Platform as { isMobile: boolean }).isMobile = true;
    const { view, dom, dispatch, requestMeasure } = createFakeEditorView({
      composing: true,
    });
    const { app, trigger } = createMockApp([]);
    const refresher = new EditorDecorationRefresher();

    refresher.refreshEditorView(view);
    refresher.refreshVisibleEditors(app); // schedules mobile fallback timer
    refresher.dispose();

    view.composing = false;
    dom.dispatchEvent(new Event('compositionend'));
    jest.advanceTimersByTime(100);

    expect(dispatch).not.toHaveBeenCalled();
    expect(requestMeasure).not.toHaveBeenCalled();
    expect(trigger).not.toHaveBeenCalled();
  });

  it('does not trigger mobile layout-change fallback when the only editor is composing', () => {
    (Platform as { isMobile: boolean }).isMobile = true;
    const { view } = createFakeEditorView({ composing: true });
    const { app, trigger } = createMockApp([view]);
    const refresher = new EditorDecorationRefresher();

    refresher.refreshVisibleEditors(app);
    jest.advanceTimersByTime(100);

    expect(trigger).not.toHaveBeenCalled();
    refresher.dispose();
  });

  it('triggers mobile layout-change fallback when no editors could be refreshed', () => {
    (Platform as { isMobile: boolean }).isMobile = true;
    const { app, trigger } = createMockApp([]);
    const refresher = new EditorDecorationRefresher();

    refresher.refreshVisibleEditors(app);
    jest.advanceTimersByTime(50);

    expect(trigger).toHaveBeenCalledWith('layout-change');
    refresher.dispose();
  });

  describe('real CodeMirror 6 extension integration', () => {
    it('rebuilds TaskKeywordPluginView and keywordIconsExtension on refresh effect with selectionSet false', () => {
      const settings = createBaseSettings({ formatTaskKeywords: true });
      const keywordManager = createTestKeywordManager();
      const parser = TaskParser.create(keywordManager, {} as App);
      let iconsEnabled = false;
      let selectionSetSeen = false;
      let refreshEffectSeen = false;

      const parent = document.createElement('div');
      parent.classList.add('is-live-preview');
      document.body.appendChild(parent);

      const state = EditorState.create({
        doc: '- TODO Write tests',
        extensions: [
          taskKeywordPlugin(settings, () => parser),
          keywordIconsExtension(() =>
            iconsEnabled
              ? {
                  keywords: keywordManager.getAllKeywords(),
                  groupOf: (k) => keywordManager.getGroup(k),
                }
              : null,
          ),
          EditorView.updateListener.of((update) => {
            if (hasRefreshEditorDecorationsEffect(update)) {
              refreshEffectSeen = true;
              selectionSetSeen = update.selectionSet;
            }
          }),
        ],
      });

      const view = new EditorView({ state, parent });
      expect(view.dom.querySelector('.tsq-ico')).toBeNull();
      expect(
        view.dom.querySelector('.todoseq-keyword-formatted'),
      ).not.toBeNull();

      iconsEnabled = true;
      settings.formatTaskKeywords = false;
      const refresher = new EditorDecorationRefresher();
      refresher.refreshEditorView(view);

      expect(refreshEffectSeen).toBe(true);
      expect(selectionSetSeen).toBe(false);
      expect(view.dom.querySelector('.tsq-ico')).not.toBeNull();
      expect(view.dom.querySelector('.todoseq-keyword-formatted')).toBeNull();

      refresher.dispose();
      view.destroy();
    });
  });
});
