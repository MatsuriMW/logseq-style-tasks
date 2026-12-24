/**
 * @jest-environment jsdom
 */

import {
  AGENT_DECK_RECORD_CLASS,
  isAgentDeckRecord,
  markAgentDeckRecords,
} from '../src/utils/agent-deck-records';
import { installObsidianDomMocks } from './helpers/obsidian-dom-mock';

describe('agent deck records', () => {
  beforeAll(() => {
    installObsidianDomMocks();
  });

  it('detects the marker Agent Deck writes into its records', () => {
    expect(isAgentDeckRecord('- DONE 🤖 10:00-10:12 project -> summary')).toBe(
      true,
    );
    expect(isAgentDeckRecord('- DONE 手写任务')).toBe(false);
    expect(isAgentDeckRecord('')).toBe(false);
    expect(isAgentDeckRecord(null)).toBe(false);
    expect(isAgentDeckRecord(undefined)).toBe(false);
  });

  it('marks a completed reading-view list item that belongs to Agent Deck', () => {
    const container = document.createElement('div');
    container.innerHTML =
      '<ul><li><span class="todoseq-keyword-formatted todoseq-completed-keyword">DONE</span>' +
      '<span class="todoseq-completed-task-text"> 🤖 10:00-10:12 project -> summary</span></li></ul>';

    markAgentDeckRecords(container);

    const item = container.querySelector('li')!;
    expect(item.classList.contains(AGENT_DECK_RECORD_CLASS)).toBe(true);
  });

  it('leaves hand-written completed tasks untouched', () => {
    const container = document.createElement('div');
    container.innerHTML =
      '<ul><li><span class="todoseq-keyword-formatted todoseq-completed-keyword">DONE</span>' +
      '<span class="todoseq-completed-task-text"> 手写任务</span></li></ul>';

    markAgentDeckRecords(container);

    expect(
      container
        .querySelector('li')!
        .classList.contains(AGENT_DECK_RECORD_CLASS),
    ).toBe(false);
  });

  it('marks a table cell without leaking onto neighbouring rows', () => {
    const container = document.createElement('div');
    container.innerHTML =
      '<table><tbody>' +
      '<tr><td><span class="todoseq-keyword-formatted todoseq-completed-keyword">DONE</span>' +
      '<span class="todoseq-completed-task-text"> 🤖 10:00-10:12 summary</span></td></tr>' +
      '<tr><td><span class="todoseq-keyword-formatted todoseq-completed-keyword">DONE</span>' +
      '<span class="todoseq-completed-task-text"> 手写任务</span></td></tr>' +
      '</tbody></table>';

    markAgentDeckRecords(container);

    const cells = container.querySelectorAll('td');
    expect(cells[0].classList.contains(AGENT_DECK_RECORD_CLASS)).toBe(true);
    expect(cells[1].classList.contains(AGENT_DECK_RECORD_CLASS)).toBe(false);
  });

  it('does nothing when no completed spans are rendered', () => {
    const container = document.createElement('div');
    container.innerHTML = '<ul><li>TODO 未完成的任务</li></ul>';

    expect(() => markAgentDeckRecords(container)).not.toThrow();
    expect(
      container
        .querySelector('li')!
        .classList.contains(AGENT_DECK_RECORD_CLASS),
    ).toBe(false);
  });
});
