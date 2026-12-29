/**
 * @jest-environment jsdom
 */

import { EditorState, EditorSelection, StateField } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { TaskParser } from '../src/parser/task-parser';
import { compactTimestampsExtension } from '../src/logseq-style/compact-timestamps-editor';
import {
  computeMetadataEnterPrefix,
  handleTaskMetadataEnter,
  taskMetadataEnterExtension,
} from '../src/view/editor-extensions/task-metadata-enter';
import {
  createBaseSettings,
  createTestKeywordManager,
} from './helpers/test-helper';
import { installObsidianDomMocks } from './helpers/obsidian-dom-mock';

const mockLivePreviewField = StateField.define<boolean>({
  create: () => true,
  update: (value) => value,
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

describe('computeMetadataEnterPrefix', () => {
  it('derives sibling list or plain prefix from the owning task line', () => {
    expect(computeMetadataEnterPrefix('- DOING Top level')).toBe('- ');
    expect(computeMetadataEnterPrefix('  - DOING Nested two spaces')).toBe(
      '  - ',
    );
    expect(computeMetadataEnterPrefix('\t- DOING Tab indented')).toBe('\t- ');
    expect(computeMetadataEnterPrefix('  * DOING Asterisk bullet')).toBe(
      '  * ',
    );
    expect(computeMetadataEnterPrefix('  - [ ] TODO Checkbox task')).toBe(
      '  - ',
    );
    expect(computeMetadataEnterPrefix('  1. DOING Numbered task')).toBe(
      '  2. ',
    );
    expect(computeMetadataEnterPrefix('  9) DOING Paren numbered')).toBe(
      '  10) ',
    );
    expect(computeMetadataEnterPrefix('> - DOING Quoted bullet')).toBe('> - ');
    expect(computeMetadataEnterPrefix('> DOING Quoted plain')).toBe('> ');
    expect(computeMetadataEnterPrefix('DOING Plain keyword')).toBe('');
    expect(computeMetadataEnterPrefix('# DOING Heading task')).toBe('');
  });
});

describe('handleTaskMetadataEnter', () => {
  let parser: TaskParser;

  beforeEach(() => {
    activeDocument.body.innerHTML = '';
    const settings = createBaseSettings();
    parser = TaskParser.create(createTestKeywordManager(settings), null as any);
  });

  function createView(
    doc: string,
    cursor: number,
    withCompactTimestamps = false,
  ): EditorView {
    const extensions = [taskMetadataEnterExtension(() => parser)];
    if (withCompactTimestamps) {
      extensions.push(
        mockLivePreviewField.init(() => true),
        compactTimestampsExtension(() => ({
          keywords: ['TODO', 'DOING', 'DONE'],
          format: 'YYMMDD-HH:mm',
        })),
      );
    }
    const state = EditorState.create({
      doc,
      selection: EditorSelection.cursor(cursor),
      extensions,
    });
    return new EditorView({ state, parent: activeDocument.body });
  }

  it('inserts a sibling bullet line instead of inheriting 4-space STARTED indentation', () => {
    const doc = [
      '- Parent',
      '  - DOING Nested task',
      '    STARTED: [2026-12-29 Tue 16:00]',
    ].join('\n');
    const view = createView(doc, doc.length, true);

    expect(handleTaskMetadataEnter(view, () => parser)).toBe(true);
    expect(view.state.doc.toString()).toBe(`${doc}\n  - `);
    expect(view.state.selection.main.head).toBe(doc.length + '\n  - '.length);
    view.destroy();
  });

  it('handles tab-indented bullet tasks with CLOSED metadata', () => {
    const doc = [
      '- Parent',
      '\t- DONE Nested task',
      '\t  CLOSED: [2026-12-29 Tue 16:10]',
    ].join('\n');
    const view = createView(doc, doc.length);

    expect(handleTaskMetadataEnter(view, () => parser)).toBe(true);
    expect(view.state.doc.toString()).toBe(`${doc}\n\t- `);
    view.destroy();
  });

  it('increments numbered list marker on SCHEDULED metadata line', () => {
    const doc = ['  1. TODO First item', '    SCHEDULED: <2026-12-29>'].join(
      '\n',
    );
    const view = createView(doc, doc.length);

    expect(handleTaskMetadataEnter(view, () => parser)).toBe(true);
    expect(view.state.doc.toString()).toBe(`${doc}\n  2. `);
    view.destroy();
  });

  it('drops to column 0 for plain keyword tasks', () => {
    const doc = ['DOING Plain task', '  STARTED: [2026-12-29 Tue 16:00]'].join(
      '\n',
    );
    const view = createView(doc, doc.length);

    expect(handleTaskMetadataEnter(view, () => parser)).toBe(true);
    expect(view.state.doc.toString()).toBe(`${doc}\n`);
    view.destroy();
  });

  it('returns false when cursor is in the middle of a metadata line', () => {
    const doc = ['- TODO Task', '  DESCRIPTION: foo bar'].join('\n');
    const view = createView(doc, doc.length - 3);

    expect(handleTaskMetadataEnter(view, () => parser)).toBe(false);
    expect(view.state.doc.toString()).toBe(doc);
    view.destroy();
  });

  it('returns false on non-metadata lines or orphaned metadata lines after a blank line', () => {
    const orphaned = ['- TODO Task', '', '  SCHEDULED: <2026-12-29>'].join(
      '\n',
    );
    const view1 = createView(orphaned, orphaned.length);
    expect(handleTaskMetadataEnter(view1, () => parser)).toBe(false);
    view1.destroy();

    const plain = '- Normal bullet line';
    const view2 = createView(plain, plain.length);
    expect(handleTaskMetadataEnter(view2, () => parser)).toBe(false);
    view2.destroy();
  });
});
