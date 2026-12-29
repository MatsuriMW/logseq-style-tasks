/**
 * @jest-environment jsdom
 */

import type { App } from 'obsidian';
import {
  AGENT_DECK_RECORD_CLASS,
  isAgentDeckLoaded,
  isAgentDeckRecord,
  markAgentDeckRecords,
} from '../src/logseq-style/agent-deck-interop';
import { installObsidianDomMocks } from './helpers/obsidian-dom-mock';

function buildCompletedList(text: string): HTMLDivElement {
  const container = document.createElement('div');
  const ul = document.createElement('ul');
  const li = document.createElement('li');
  const kw = document.createElement('span');
  kw.className = 'todoseq-keyword-formatted todoseq-completed-keyword';
  kw.textContent = 'DONE';
  const body = document.createElement('span');
  body.className = 'todoseq-completed-task-text';
  body.textContent = text;
  li.append(kw, body);
  ul.appendChild(li);
  container.appendChild(ul);
  return container;
}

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
    const container = buildCompletedList(' 🤖 10:00-10:12 project -> summary');

    markAgentDeckRecords(container);

    const item = container.querySelector('li')!;
    expect(item.classList.contains(AGENT_DECK_RECORD_CLASS)).toBe(true);
  });

  it('leaves hand-written completed tasks untouched', () => {
    const container = buildCompletedList(' 手写任务');

    markAgentDeckRecords(container);

    expect(
      container
        .querySelector('li')!
        .classList.contains(AGENT_DECK_RECORD_CLASS),
    ).toBe(false);
  });

  it('marks a table cell without leaking onto neighbouring rows', () => {
    const container = document.createElement('div');
    const table = document.createElement('table');
    const tbody = document.createElement('tbody');
    for (const text of [' 🤖 10:00-10:12 summary', ' 手写任务']) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      const kw = document.createElement('span');
      kw.className = 'todoseq-keyword-formatted todoseq-completed-keyword';
      kw.textContent = 'DONE';
      const body = document.createElement('span');
      body.className = 'todoseq-completed-task-text';
      body.textContent = text;
      td.append(kw, body);
      tr.appendChild(td);
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    container.appendChild(table);

    markAgentDeckRecords(container);

    const cells = container.querySelectorAll('td');
    expect(cells[0].classList.contains(AGENT_DECK_RECORD_CLASS)).toBe(true);
    expect(cells[1].classList.contains(AGENT_DECK_RECORD_CLASS)).toBe(false);
  });

  it('does nothing when no completed spans are rendered', () => {
    const container = document.createElement('div');
    const ul = document.createElement('ul');
    const li = document.createElement('li');
    li.textContent = 'TODO 未完成的任务';
    ul.appendChild(li);
    container.appendChild(ul);

    expect(() => markAgentDeckRecords(container)).not.toThrow();
    expect(
      container
        .querySelector('li')!
        .classList.contains(AGENT_DECK_RECORD_CLASS),
    ).toBe(false);
  });

  it('detects whether Agent Deck is loaded or enabled in Obsidian', () => {
    expect(
      isAgentDeckLoaded({
        plugins: { plugins: { 'agent-deck': {} } },
      } as unknown as App),
    ).toBe(true);
    expect(
      isAgentDeckLoaded({
        plugins: { enabledPlugins: new Set(['agent-deck']) },
      } as unknown as App),
    ).toBe(true);
    expect(
      isAgentDeckLoaded({
        plugins: { plugins: {}, enabledPlugins: new Set(['other-plugin']) },
      } as unknown as App),
    ).toBe(false);
    expect(isAgentDeckLoaded({} as unknown as App)).toBe(false);
  });
});
