/**
 * @jest-environment jsdom
 */

import {
  EditorState,
  EditorSelection,
  StateEffect,
  StateField,
} from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { installObsidianDomMocks } from './helpers/obsidian-dom-mock';
import {
  formatCompactTimestamp,
  formatCompactTimestampPair,
  parseMetadataTimestampLine,
} from '../src/logseq-style/compact-timestamps';
import { compactTimestampsExtension } from '../src/logseq-style/compact-timestamps-editor';
import { applyCompactTimestampsInReader } from '../src/logseq-style/compact-timestamps-reader';
import { refreshEditorDecorationsEffect } from '../src/utils/editor-refresh-effect';

const setLivePreviewEffect = StateEffect.define<boolean>();
const mockLivePreviewField = StateField.define<boolean>({
  create: () => true,
  update(value, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setLivePreviewEffect)) return effect.value;
    }
    return value;
  },
});

jest.mock('obsidian', () => ({
  editorLivePreviewField: {
    get id() {
      return mockLivePreviewField.id;
    },
  },
  setTooltip: jest.fn((el: HTMLElement, text: string) => {
    el.setAttribute('data-tooltip', text);
  }),
}));

beforeAll(() => {
  installObsidianDomMocks();
});

describe('compact-timestamps pure parser & formatter', () => {
  it('parses STARTED and CLOSED lines across bracket styles and quotes', () => {
    const started = parseMetadataTimestampLine(
      '  STARTED: [2026-12-28 Mon 11:30]',
    );
    expect(started).toEqual({
      kind: 'started',
      year: 2026,
      month: 12,
      day: 28,
      hours: 11,
      minutes: 30,
      raw: 'STARTED: [2026-12-28 Mon 11:30]',
    });

    const closedDateOnly = parseMetadataTimestampLine(
      '> CLOSED: <2026-12-29> ^todoseq-1',
    );
    expect(closedDateOnly).toEqual({
      kind: 'closed',
      year: 2026,
      month: 12,
      day: 29,
      hours: null,
      minutes: null,
      raw: 'CLOSED: <2026-12-29>',
    });

    expect(
      parseMetadataTimestampLine('SCHEDULED: <2026-12-28 Mon>'),
    ).toBeNull();
    expect(parseMetadataTimestampLine('CLOSED: [2026-02-31 10:00]')).toBeNull();
  });

  it('formats timestamps with custom patterns and strips time tokens when date-only', () => {
    const withTime = parseMetadataTimestampLine(
      'STARTED: [2026-12-28 Mon 09:05]',
    )!;
    expect(formatCompactTimestamp(withTime, 'YYMMDD-HH:mm')).toBe(
      '261228-09:05',
    );
    expect(formatCompactTimestamp(withTime, 'YYYY/M/D ddd H:mm')).toBe(
      '2026/12/28 Mon 9:05',
    );

    const dateOnly = parseMetadataTimestampLine('CLOSED: [2026-12-28]')!;
    expect(formatCompactTimestamp(dateOnly, 'YYMMDD-HH:mm')).toBe('261228');
  });

  it('formats started-only, closed-only, same-day, and cross-day pairs', () => {
    const s1 = parseMetadataTimestampLine('STARTED: [2026-12-28 Mon 11:30]')!;
    const cSame = parseMetadataTimestampLine('CLOSED: [2026-12-28 Mon 12:05]')!;
    const cNext = parseMetadataTimestampLine('CLOSED: [2026-12-29 Tue 09:15]')!;

    expect(formatCompactTimestampPair(s1, null, 'YYMMDD-HH:mm')?.text).toBe(
      '261228-11:30 →',
    );
    expect(formatCompactTimestampPair(null, cSame, 'YYMMDD-HH:mm')?.text).toBe(
      '✓ 261228-12:05',
    );
    expect(formatCompactTimestampPair(s1, cSame, 'YYMMDD-HH:mm')).toEqual({
      text: '261228-11:30 → 12:05',
      tooltip:
        'STARTED: [2026-12-28 Mon 11:30]\nCLOSED: [2026-12-28 Mon 12:05]',
    });
    expect(formatCompactTimestampPair(s1, cNext, 'YYMMDD-HH:mm')?.text).toBe(
      '261228-11:30 → 261229-09:15',
    );
  });
});

describe('compactTimestampsExtension (Live Preview)', () => {
  function createEditor(
    doc: string,
    livePreview: boolean,
    anchor: number,
    format = 'YYMMDD-HH:mm',
    enabled = true,
  ): EditorView {
    const state = EditorState.create({
      doc,
      selection: EditorSelection.cursor(anchor),
      extensions: [
        mockLivePreviewField.init(() => livePreview),
        compactTimestampsExtension(() =>
          enabled ? { keywords: ['TODO', 'DOING', 'DONE'], format } : null,
        ),
      ],
    });
    return new EditorView({ state, parent: activeDocument.body });
  }

  afterEach(() => {
    activeDocument.body.innerHTML = '';
  });

  it('folds STARTED/CLOSED inline in Live Preview and expands when cursor enters the task block', () => {
    const doc = [
      '- DONE Ship feature',
      '  STARTED: [2026-12-28 Mon 11:30]',
      '  CLOSED: [2026-12-28 Mon 12:05]',
      'Plain note line',
    ].join('\n');

    // Cursor on unrelated bottom line -> folded chip visible
    const view = createEditor(doc, true, doc.length);
    const chip = view.dom.querySelector('code.tsq-compact-ts');
    expect(chip).not.toBeNull();
    expect(chip?.textContent).toBe('261228-11:30 → 12:05');

    // Move cursor into the task block -> expands raw lines
    view.dispatch({ selection: { anchor: 2 } });
    expect(view.dom.querySelector('code.tsq-compact-ts')).toBeNull();
    view.destroy();
  });

  it('keeps Source mode untouched', () => {
    const doc = [
      '- DONE Ship feature',
      '  STARTED: [2026-12-28 Mon 11:30]',
      '  CLOSED: [2026-12-28 Mon 12:05]',
      'Plain note line',
    ].join('\n');
    const view = createEditor(doc, false, doc.length);
    expect(view.dom.querySelector('code.tsq-compact-ts')).toBeNull();
    view.destroy();
  });

  it('preserves intermediate SCHEDULED line when STARTED and CLOSED surround it', () => {
    const doc = [
      '- DONE Ship feature',
      '  STARTED: [2026-12-28 Mon 11:30]',
      '  SCHEDULED: <2026-12-28 Mon>',
      '  CLOSED: [2026-12-28 Mon 12:05]',
      'After',
    ].join('\n');
    const view = createEditor(doc, true, doc.length);
    const chip = view.dom.querySelector('code.tsq-compact-ts');
    expect(chip?.textContent).toBe('261228-11:30 → 12:05');
    expect(view.dom.textContent).toContain('SCHEDULED: <2026-12-28 Mon>');
    view.destroy();
  });

  it('refreshes decorations on refreshEditorDecorationsEffect when config toggles', () => {
    let enabled = true;
    const doc = [
      '- DONE Task',
      '  CLOSED: [2026-12-28 Mon 12:05]',
      'Tail',
    ].join('\n');
    const state = EditorState.create({
      doc,
      selection: EditorSelection.cursor(doc.length),
      extensions: [
        mockLivePreviewField.init(() => true),
        compactTimestampsExtension(() =>
          enabled ? { keywords: ['DONE'], format: 'YYMMDD-HH:mm' } : null,
        ),
      ],
    });
    const view = new EditorView({ state, parent: activeDocument.body });
    expect(view.dom.querySelector('code.tsq-compact-ts')).not.toBeNull();

    enabled = false;
    view.dispatch({ effects: refreshEditorDecorationsEffect.of(null) });
    expect(view.dom.querySelector('code.tsq-compact-ts')).toBeNull();
    view.destroy();
  });

  it('rebuilds immediately when toggling between Live Preview and Source mode', () => {
    const doc = [
      '- DONE Task',
      '  CLOSED: [2026-12-28 Mon 12:05]',
      'Tail',
    ].join('\n');
    const view = createEditor(doc, true, doc.length);
    expect(view.dom.querySelector('code.tsq-compact-ts')).not.toBeNull();

    // Switch to Source mode without changing doc or selection.
    view.dispatch({ effects: setLivePreviewEffect.of(false) });
    expect(view.dom.querySelector('code.tsq-compact-ts')).toBeNull();

    // Switch back to Live Preview without changing doc or selection.
    view.dispatch({ effects: setLivePreviewEffect.of(true) });
    expect(view.dom.querySelector('code.tsq-compact-ts')).not.toBeNull();
    view.destroy();
  });

  it('folds STARTED/CLOSED on plain and quoted keyword tasks without list or heading markers', () => {
    const doc = [
      'DOING Plain task',
      'STARTED: [2026-12-28 Mon 11:30]',
      '',
      '> DONE Quoted plain task',
      '> CLOSED: [2026-12-28 Mon 12:05]',
      '',
      'Regular prose line',
      'STARTED: [2026-12-28 Mon 09:00]',
      'Tail',
    ].join('\n');
    const view = createEditor(doc, true, doc.length);
    const chips = Array.from(view.dom.querySelectorAll('code.tsq-compact-ts'));
    expect(chips.map((el) => el.textContent)).toEqual([
      '261228-11:30 →',
      '✓ 261228-12:05',
    ]);
    view.destroy();
  });

  it('folds STARTED/CLOSED on bold inline timestamp tasks and footnote tasks', () => {
    const doc = [
      '- **10:30** DONE Bullet with bold time',
      '  CLOSED: [2026-12-28 Mon 10:45]',
      '',
      '**09：15** DOING Plain with fullwidth bold time',
      'STARTED: [2026-12-28 Mon 09:15]',
      '',
      '[^1]: DONE Footnote task',
      'CLOSED: [2026-12-28 Mon 11:00]',
      'Tail',
    ].join('\n');
    const view = createEditor(doc, true, doc.length);
    const chips = Array.from(view.dom.querySelectorAll('code.tsq-compact-ts'));
    expect(chips.map((el) => el.textContent)).toEqual([
      '✓ 261228-10:45',
      '261228-09:15 →',
      '✓ 261228-11:00',
    ]);
    view.destroy();
  });
});

describe('applyCompactTimestampsInReader', () => {
  it('hides STARTED/CLOSED spans and inserts compact inline chip before sublists and SCHEDULED', () => {
    const host = activeDocument.createElement('li');
    const kw = activeDocument.createElement('span');
    kw.className = 'todoseq-keyword-formatted';
    kw.textContent = 'DONE';
    host.appendChild(kw);
    host.appendChild(activeDocument.createTextNode(' Task title'));

    const br1 = activeDocument.createElement('br');
    const started = activeDocument.createElement('span');
    started.className = 'todoseq-started-line';
    started.textContent = 'STARTED: [2026-12-28 Mon 11:30]';

    const br2 = activeDocument.createElement('br');
    const scheduled = activeDocument.createElement('span');
    scheduled.className = 'todoseq-scheduled-line';
    scheduled.textContent = 'SCHEDULED: <2026-12-28 Mon>';

    const br3 = activeDocument.createElement('br');
    const closed = activeDocument.createElement('span');
    closed.className = 'todoseq-closed-line';
    closed.textContent = 'CLOSED: [2026-12-28 Mon 12:05]';

    const sub = activeDocument.createElement('ul');
    host.append(br1, started, br2, scheduled, br3, closed, sub);

    applyCompactTimestampsInReader(host, 'YYMMDD-HH:mm');

    const chip = host.querySelector('code.tsq-compact-ts');
    expect(chip).not.toBeNull();
    expect(chip?.textContent).toBe('261228-11:30 → 12:05');
    expect(started.classList.contains('tsq-compact-ts-hidden')).toBe(true);
    expect(closed.classList.contains('tsq-compact-ts-hidden')).toBe(true);
    expect(br1.classList.contains('tsq-compact-ts-hidden')).toBe(true);
    expect(br3.classList.contains('tsq-compact-ts-hidden')).toBe(true);
    expect(scheduled.classList.contains('tsq-compact-ts-hidden')).toBe(false);
    expect(br2.classList.contains('tsq-compact-ts-hidden')).toBe(false);
  });
});
