/**
 * @jest-environment jsdom
 */

import { EditorState, EditorSelection, StateField } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { TaskParser } from '../src/parser/task-parser';
import { compactTimestampsExtension } from '../src/logseq-style/compact-timestamps-editor';
import { setTodosParentBlock } from '../src/logseq-style/todos-parent';
import {
  computeTaskEnterContinuationPrefix,
  handleTaskBlockEnter,
  taskBlockEnterExtension,
} from '../src/view/editor-extensions/task-block-enter';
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

describe('computeTaskEnterContinuationPrefix', () => {
  it('derives sibling list or plain prefix from the owning task line', () => {
    expect(computeTaskEnterContinuationPrefix('- DOING Top level')).toBe('- ');
    expect(
      computeTaskEnterContinuationPrefix('  - DOING Nested two spaces'),
    ).toBe('  - ');
    expect(computeTaskEnterContinuationPrefix('\t- DOING Tab indented')).toBe(
      '\t- ',
    );
    expect(
      computeTaskEnterContinuationPrefix('  * DOING Asterisk bullet'),
    ).toBe('  * ');
    expect(
      computeTaskEnterContinuationPrefix('  - [ ] TODO Checkbox task'),
    ).toBe('  - ');
    expect(computeTaskEnterContinuationPrefix('  1. DOING Numbered task')).toBe(
      '  2. ',
    );
    expect(
      computeTaskEnterContinuationPrefix('  9) DOING Paren numbered'),
    ).toBe('  10) ');
    expect(computeTaskEnterContinuationPrefix('> - DOING Quoted bullet')).toBe(
      '> - ',
    );
    expect(computeTaskEnterContinuationPrefix('> DOING Quoted plain')).toBe(
      '> ',
    );
    expect(computeTaskEnterContinuationPrefix('DOING Plain keyword')).toBe('');
    expect(computeTaskEnterContinuationPrefix('# DOING Heading task')).toBe('');
  });
});

describe('handleTaskBlockEnter', () => {
  let parser: TaskParser;

  beforeEach(() => {
    activeDocument.body.innerHTML = '';
    setTodosParentBlock(true);
    const settings = createBaseSettings();
    parser = TaskParser.create(createTestKeywordManager(settings), null as any);
  });

  function createView(
    doc: string,
    cursor: number,
    withCompactTimestamps = false,
  ): EditorView {
    const extensions = [taskBlockEnterExtension(() => parser)];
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

    expect(handleTaskBlockEnter(view, () => parser)).toBe(true);
    expect(view.state.doc.toString()).toBe(`${doc}\n  - `);
    expect(view.state.selection.main.head).toBe(doc.length + '\n  - '.length);
    view.destroy();
  });

  it('jumps past STARTED/CLOSED metadata when pressing Enter at the end of a task line', () => {
    const doc = [
      '- Parent',
      '  - DOING Nested task',
      '    STARTED: [2026-12-29 Tue 16:00]',
    ].join('\n');
    const taskLineEnd = doc.indexOf('\n    STARTED:');
    const view = createView(doc, taskLineEnd, true);

    // Cursor inside task block expands raw lines before Enter.
    expect(view.dom.querySelector('code.tsq-compact-ts')).toBeNull();

    expect(handleTaskBlockEnter(view, () => parser)).toBe(true);
    expect(view.state.doc.toString()).toBe(`${doc}\n  - `);
    expect(view.state.selection.main.head).toBe(doc.length + '\n  - '.length);

    // Cursor moved below the task block so compact timestamp chip folds immediately.
    const chip = view.dom.querySelector('code.tsq-compact-ts');
    expect(chip).not.toBeNull();
    expect(chip?.textContent).toBe('261229-16:00 →');
    view.destroy();
  });

  it('jumps past multiple contiguous metadata lines from task line or STARTED line', () => {
    const doc = [
      '- DONE Ship feature',
      '  STARTED: [2026-12-29 Tue 16:00]',
      '  CLOSED: [2026-12-29 Tue 16:20]',
    ].join('\n');

    const taskEnd = doc.indexOf('\n  STARTED:');
    const view1 = createView(doc, taskEnd);
    expect(handleTaskBlockEnter(view1, () => parser)).toBe(true);
    expect(view1.state.doc.toString()).toBe(`${doc}\n- `);
    view1.destroy();

    const startedEnd = doc.indexOf('\n  CLOSED:');
    const view2 = createView(doc, startedEnd);
    expect(handleTaskBlockEnter(view2, () => parser)).toBe(true);
    expect(view2.state.doc.toString()).toBe(`${doc}\n- `);
    view2.destroy();
  });

  it('supports plain keyword tasks and todos: children with metadata', () => {
    const plainDoc = [
      'DOING Plain task',
      'STARTED: [2026-12-29 Tue 16:00]',
    ].join('\n');
    const view1 = createView(plainDoc, 'DOING Plain task'.length);
    expect(handleTaskBlockEnter(view1, () => parser)).toBe(true);
    expect(view1.state.doc.toString()).toBe(`${plainDoc}\n`);
    view1.destroy();

    const todosDoc = [
      '- todos:',
      '  - Pack bag',
      '    SCHEDULED: <2026-12-30 Wed>',
    ].join('\n');
    const childEnd = '- todos:\n  - Pack bag'.length;
    const view2 = createView(todosDoc, childEnd);
    expect(handleTaskBlockEnter(view2, () => parser)).toBe(true);
    expect(view2.state.doc.toString()).toBe(`${todosDoc}\n  - `);
    view2.destroy();
  });

  it('handles tab-indented bullet tasks with CLOSED metadata', () => {
    const doc = [
      '- Parent',
      '\t- DONE Nested task',
      '\t  CLOSED: [2026-12-29 Tue 16:10]',
    ].join('\n');
    const view = createView(doc, doc.length);

    expect(handleTaskBlockEnter(view, () => parser)).toBe(true);
    expect(view.state.doc.toString()).toBe(`${doc}\n\t- `);
    view.destroy();
  });

  it('increments numbered list marker on SCHEDULED metadata line', () => {
    const doc = ['  1. TODO First item', '    SCHEDULED: <2026-12-29>'].join(
      '\n',
    );
    const view = createView(doc, doc.length);

    expect(handleTaskBlockEnter(view, () => parser)).toBe(true);
    expect(view.state.doc.toString()).toBe(`${doc}\n  2. `);
    view.destroy();
  });

  it('drops to column 0 for plain keyword tasks on metadata line', () => {
    const doc = ['DOING Plain task', '  STARTED: [2026-12-29 Tue 16:00]'].join(
      '\n',
    );
    const view = createView(doc, doc.length);

    expect(handleTaskBlockEnter(view, () => parser)).toBe(true);
    expect(view.state.doc.toString()).toBe(`${doc}\n`);
    view.destroy();
  });

  it('returns false on tasks without metadata, inside PROPERTIES drawer, middle of line, or during IME composition', () => {
    const noMeta = '- TODO Just a task';
    const viewNoMeta = createView(noMeta, noMeta.length);
    expect(handleTaskBlockEnter(viewNoMeta, () => parser)).toBe(false);
    viewNoMeta.destroy();

    const drawerDoc = [
      '- TODO With drawer',
      '  :PROPERTIES:',
      '  ID: task-1',
      '  :END:',
    ].join('\n');
    const idEnd = drawerDoc.indexOf('\n  :END:');
    const viewDrawer = createView(drawerDoc, idEnd);
    expect(handleTaskBlockEnter(viewDrawer, () => parser)).toBe(false);
    viewDrawer.destroy();

    const midLine = ['- TODO Task', '  DESCRIPTION: foo bar'].join('\n');
    const viewMid = createView(midLine, midLine.length - 3);
    expect(handleTaskBlockEnter(viewMid, () => parser)).toBe(false);
    viewMid.destroy();

    const withMeta = ['- DOING Task', '  STARTED: [2026-12-29 Tue 16:00]'].join(
      '\n',
    );
    const viewIme = createView(withMeta, withMeta.length);
    Object.defineProperty(viewIme, 'composing', { get: () => true });
    expect(handleTaskBlockEnter(viewIme, () => parser)).toBe(false);
    viewIme.destroy();
  });

  it('returns false on non-metadata lines or orphaned metadata lines after a blank line', () => {
    const orphaned = ['- TODO Task', '', '  SCHEDULED: <2026-12-29>'].join(
      '\n',
    );
    const view1 = createView(orphaned, orphaned.length);
    expect(handleTaskBlockEnter(view1, () => parser)).toBe(false);
    view1.destroy();

    const plain = '- Normal bullet line';
    const view2 = createView(plain, plain.length);
    expect(handleTaskBlockEnter(view2, () => parser)).toBe(false);
    view2.destroy();
  });
});
