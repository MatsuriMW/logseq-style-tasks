/**
 * @jest-environment jsdom
 */

import type { App } from 'obsidian';
import { LogseqStyle } from '../src/logseq-style';
import {
  AGENT_DECK_ACTIVE_CLASS,
  LogseqPresentationController,
  NO_COMPLETED_STRIKETHROUGH_CLASS,
} from '../src/logseq-style/presentation';
import { DefaultLogseqStyleSettings } from '../src/logseq-style/settings';
import {
  buildKeywordAlternation,
  createKeywordRegexCache,
  escapeRegex,
  stripTaskPrefixAndMeta,
} from '../src/logseq-style/syntax';

function makeMockPlugin(
  overrides: {
    settings?: Partial<typeof DefaultLogseqStyleSettings>;
    agentDeck?: boolean;
  } = {},
) {
  const listeners = new Map<string, Array<(...args: unknown[]) => void>>();
  let layoutReadyCb: (() => void) | null = null;
  const commands = new Map<string, unknown>();

  const plugin = {
    settings: {
      ...DefaultLogseqStyleSettings,
      ...overrides.settings,
    },
    app: {
      plugins: overrides.agentDeck
        ? { plugins: { 'agent-deck': {} } }
        : { plugins: {} },
      workspace: {
        on: jest.fn((name: string, cb: (...args: unknown[]) => void) => {
          const list = listeners.get(name) ?? [];
          list.push(cb);
          listeners.set(name, list);
          return { name, cb };
        }),
        onLayoutReady: jest.fn((cb: () => void) => {
          layoutReadyCb = cb;
        }),
        iterateAllLeaves: jest.fn(),
      },
      vault: {
        on: jest.fn(() => ({})),
        cachedRead: jest.fn().mockResolvedValue(''),
      },
    } as unknown as App,
    keywordManager: {
      getAllKeywords: jest.fn(() => ['TODO', 'DOING', 'DONE', 'TODO4AI']),
      getGroup: jest.fn(() => null),
    },
    registerEvent: jest.fn(),
    registerEditorExtension: jest.fn(),
    addCommand: jest.fn((cmd: { id: string }) => {
      commands.set(cmd.id, cmd);
    }),
    removeCommand: jest.fn((id: string) => {
      commands.delete(id);
    }),
    refreshVisibleEditorDecorations: jest.fn(),
    refreshReaderViewFormatter: jest.fn(),
    scanVault: jest.fn().mockResolvedValue(undefined),
  };

  return {
    plugin: plugin as unknown as Parameters<
      typeof LogseqPresentationController extends new (p: infer P) => unknown
        ? (p: P) => void
        : never
    >[0],
    raw: plugin,
    commands,
    emit(event: string, ...args: unknown[]) {
      for (const cb of listeners.get(event) ?? []) {
        cb(...args);
      }
    },
    triggerLayoutReady() {
      layoutReadyCb?.();
    },
  };
}

describe('logseq-style syntax helpers', () => {
  it('escapes regex metacharacters', () => {
    expect(escapeRegex('a+b(c)?[d].^$*\\|')).toBe(
      'a\\+b\\(c\\)\\?\\[d\\]\\.\\^\\$\\*\\\\\\|',
    );
  });

  it('builds longest-first escaped keyword alternation', () => {
    expect(buildKeywordAlternation([])).toBe('');
    expect(buildKeywordAlternation(['WAIT', 'WAITING', 'C++'])).toBe(
      'WAITING|WAIT|C\\+\\+',
    );
  });

  it('memoizes regex compilation until the keyword list changes', () => {
    const builder = jest.fn((alt: string) => new RegExp(`^(${alt})\\b`));
    const getRegex = createKeywordRegexCache(builder);

    const first = getRegex(['TODO', 'DOING']);
    const second = getRegex(['TODO', 'DOING']);
    const third = getRegex(['TODO', 'DONE']);

    expect(first).toBe(second);
    expect(third).not.toBe(first);
    expect(builder).toHaveBeenCalledTimes(2);
  });

  it('strips task prefixes, timestamps, and priorities from the body', () => {
    expect(
      stripTaskPrefixAndMeta('> - [x] **07:37** [#A] 10:00-11:00 write'),
    ).toBe('write');
    expect(stripTaskPrefixAndMeta('## TODO [#B] plan sprint')).toBe(
      'TODO [#B] plan sprint',
    );
  });
});

describe('LogseqPresentationController', () => {
  afterEach(() => {
    document.body.classList.remove(
      NO_COMPLETED_STRIKETHROUGH_CLASS,
      AGENT_DECK_ACTIVE_CLASS,
    );
  });

  it('adds no-strikethrough class by default and removes it when enabled', () => {
    const { plugin, raw } = makeMockPlugin();
    const controller = new LogseqPresentationController(plugin);

    controller.register();
    expect(
      document.body.classList.contains(NO_COMPLETED_STRIKETHROUGH_CLASS),
    ).toBe(true);
    expect(document.body.classList.contains(AGENT_DECK_ACTIVE_CLASS)).toBe(
      false,
    );

    raw.settings.completedTaskStrikethrough = true;
    controller.sync();
    expect(
      document.body.classList.contains(NO_COMPLETED_STRIKETHROUGH_CLASS),
    ).toBe(false);

    controller.destroy();
  });

  it('tracks Agent Deck across layout ready, css-change, and pop-out windows', () => {
    const { plugin, raw, emit, triggerLayoutReady } = makeMockPlugin({
      agentDeck: false,
    });
    const controller = new LogseqPresentationController(plugin);
    controller.register();

    expect(document.body.classList.contains(AGENT_DECK_ACTIVE_CLASS)).toBe(
      false,
    );

    // Simulate Agent Deck loading later during startup
    (raw.app as { plugins?: { plugins: Record<string, unknown> } }).plugins = {
      plugins: { 'agent-deck': {} },
    };
    triggerLayoutReady();
    expect(document.body.classList.contains(AGENT_DECK_ACTIVE_CLASS)).toBe(
      true,
    );

    // Simulate pop-out window
    const popoutDoc = document.implementation.createHTMLDocument('popout');
    emit('window-open', {}, { document: popoutDoc });
    expect(
      popoutDoc.body.classList.contains(NO_COMPLETED_STRIKETHROUGH_CLASS),
    ).toBe(true);
    expect(popoutDoc.body.classList.contains(AGENT_DECK_ACTIVE_CLASS)).toBe(
      true,
    );

    // Simulate Agent Deck disabling
    (raw.app as { plugins?: { plugins: Record<string, unknown> } }).plugins = {
      plugins: {},
    };
    emit('css-change');
    expect(document.body.classList.contains(AGENT_DECK_ACTIVE_CLASS)).toBe(
      false,
    );
    expect(popoutDoc.body.classList.contains(AGENT_DECK_ACTIVE_CLASS)).toBe(
      false,
    );

    controller.destroy();
    expect(
      document.body.classList.contains(NO_COMPLETED_STRIKETHROUGH_CLASS),
    ).toBe(false);
    expect(
      popoutDoc.body.classList.contains(NO_COMPLETED_STRIKETHROUGH_CLASS),
    ).toBe(false);
  });
});

describe('LogseqStyle lifecycle and reactive settings', () => {
  afterEach(() => {
    document.body.classList.remove(
      NO_COMPLETED_STRIKETHROUGH_CLASS,
      AGENT_DECK_ACTIVE_CLASS,
    );
  });

  it('refreshes affected surfaces on settings change and cleans up on destroy', () => {
    const { plugin, raw, commands } = makeMockPlugin({
      settings: {
        cycleGroups: [{ id: 'g1', name: 'Decision', keywords: ['YES', 'NO'] }],
      },
    });
    const style = new LogseqStyle(plugin);
    style.register();

    expect(commands.has('cycle-group-g1')).toBe(true);
    expect(
      document.body.classList.contains(NO_COMPLETED_STRIKETHROUGH_CLASS),
    ).toBe(true);
    expect(raw.refreshVisibleEditorDecorations).not.toHaveBeenCalled();

    raw.settings.completedTaskStrikethrough = true;
    style.applySettings();
    expect(
      document.body.classList.contains(NO_COMPLETED_STRIKETHROUGH_CLASS),
    ).toBe(false);

    raw.settings.keywordIcons = false;
    style.applySettings();
    expect(raw.refreshVisibleEditorDecorations).toHaveBeenCalledTimes(1);
    expect(raw.refreshReaderViewFormatter).not.toHaveBeenCalled();

    raw.settings.keywordTooltip = false;
    style.applySettings();
    expect(raw.refreshVisibleEditorDecorations).toHaveBeenCalledTimes(2);
    expect(raw.refreshReaderViewFormatter).toHaveBeenCalledTimes(1);

    raw.settings.todosParentBlock = false;
    style.applySettings();
    expect(raw.scanVault).toHaveBeenCalledTimes(1);

    raw.settings.taskSounds = false;
    style.applySettings();

    style.destroy();
    expect(commands.has('cycle-group-g1')).toBe(false);
    expect(
      document.body.classList.contains(NO_COMPLETED_STRIKETHROUGH_CLASS),
    ).toBe(false);
  });
});
