import fs from 'node:fs';
import path from 'node:path';
import {
  splitCssRules,
  stripCssComments,
} from '../scripts/screenshots/css-slices';

const STYLES_PATH = path.resolve(__dirname, '..', 'styles.css');
const RAW_CSS = fs.readFileSync(STYLES_PATH, 'utf8');
const CLEAN_CSS = stripCssComments(RAW_CSS);
const RULES = splitCssRules(CLEAN_CSS);

const ALL_STATUS_KEYWORDS = [
  'TODO',
  'LATER',
  'TODO4AI',
  'TODOFORAI',
  'TODO2AI',
  'TODOTOAI',
  'DOING',
  'NOW',
  'IN-PROGRESS',
  'DONE',
  'PAUSED',
  'WAITING',
  'WAIT',
  'SUSPENDED',
  'CANCELLED',
  'CANCELED',
  'FAILED',
  'YES',
  'NO',
  'MAYBE',
  'TOREVIEW',
  'NEEDOK',
  'ERRORED',
  'HITLIMIT',
  'QUEUED',
  'DELEGATED',
] as const;

describe('Logseq Style Tasks stylesheet architecture', () => {
  it('suppresses completed/archived strikethrough under body.tsq-no-completed-strikethrough', () => {
    const suppressionRule = RULES.find(
      (r) =>
        r.selector.includes('body.tsq-no-completed-strikethrough') &&
        r.text.includes('text-decoration: none'),
    );
    expect(suppressionRule).toBeDefined();
    for (const token of [
      '.todoseq-completed-task-text',
      '.todoseq-completed-keyword:not(:hover)',
      '.todoseq-keyword-formatted.todoseq-completed-keyword:not(:hover)',
      '.todoseq-archived-task-text',
      '.todoseq-archived-keyword:not(:hover)',
      '.todoseq-keyword-formatted.todoseq-archived-keyword:not(:hover)',
      '.HyperMD-task-line.todoseq-completed-task-line',
      'li.task-list-item.is-checked.todoseq-completed-task-line',
      '.todoseq-panel',
      '.todoseq-task-text.completed',
      '.todo-task-keyword:not(:hover)',
      '.todoseq-embedded-task-completed',
      '.todoseq-embedded-task-text',
      '.todoseq-embedded-task-state',
    ]) {
      expect(suppressionRule!.selector).toContain(token);
    }

    const hoverRule = RULES.find(
      (r) =>
        r.selector.includes('body.tsq-no-completed-strikethrough') &&
        r.selector.includes(':hover') &&
        r.text.includes('text-decoration: underline'),
    );
    expect(hoverRule).toBeDefined();
    expect(hoverRule!.selector).toContain('.todoseq-completed-keyword');
    expect(hoverRule!.selector).toContain('.todoseq-archived-keyword');
    expect(hoverRule!.selector).toContain('.todo-task-keyword:hover');
  });

  it('keeps Agent Deck 🤖 records unstruck even when strikethrough is enabled', () => {
    const agentRecordRule = RULES.find(
      (r) =>
        r.selector.includes('.todoseq-agent-record') &&
        r.text.includes('text-decoration: none'),
    );
    expect(agentRecordRule).toBeDefined();
    expect(agentRecordRule!.selector).not.toContain(
      'tsq-no-completed-strikethrough',
    );
  });

  it('resolves --tsq-kw after upstream completed/archived keyword rules without setting text-shadow', () => {
    const upstreamCompletedIdx = CLEAN_CSS.indexOf(
      '.todoseq-keyword-formatted.todoseq-completed-keyword {',
    );
    const consumerIdx = CLEAN_CSS.indexOf(
      'color: var(--tsq-kw, var(--interactive-accent));',
    );
    expect(upstreamCompletedIdx).toBeGreaterThan(-1);
    expect(consumerIdx).toBeGreaterThan(upstreamCompletedIdx);

    const consumerRule = RULES.find((r) =>
      r.text.includes('color: var(--tsq-kw, var(--interactive-accent))'),
    );
    expect(consumerRule).toBeDefined();
    expect(consumerRule!.text).not.toContain('text-shadow');
  });

  it('never resets --tsq-kw unconditionally to --interactive-accent', () => {
    const badResets = RULES.filter((r) =>
      /--tsq-kw:\s*var\(--interactive-accent\)/.test(r.text),
    );
    expect(badResets).toEqual([]);
  });

  it('wraps every fallback keyword/icon palette rule in :where(...) gated on body:not(.tsq-agent-deck-active)', () => {
    const paletteRules = RULES.filter(
      (r) =>
        /--tsq-(kw|kw-to|ico):/.test(r.text) &&
        !r.selector.includes('.todoseq-panel'),
    );
    expect(paletteRules.length).toBeGreaterThan(20);
    for (const rule of paletteRules) {
      expect(rule.selector).toContain(':where(');
      expect(rule.selector).toContain('body:not(.tsq-agent-deck-active)');
    }
  });

  it('defines fallback --tsq-kw and --tsq-ico rules for every status keyword', () => {
    const kwRules = RULES.filter((r) => r.text.includes('--tsq-kw:'));
    const icoRules = RULES.filter((r) => r.text.includes('--tsq-ico:'));

    for (const kw of ALL_STATUS_KEYWORDS) {
      expect(
        kwRules.some((r) => r.selector.includes(`[data-task-keyword='${kw}']`)),
      ).toBe(true);
      expect(
        icoRules.some((r) => r.selector.includes(`[data-kw='${kw}']`)),
      ).toBe(true);
    }
  });

  it('styles TOREVIEW as solid misty cyan (#6fa9b8) instead of a gradient', () => {
    const toReviewKw = RULES.find(
      (r) =>
        r.selector.includes("[data-task-keyword='TOREVIEW']") &&
        !r.selector.includes('.todoseq-panel'),
    );
    expect(toReviewKw).toBeDefined();
    expect(toReviewKw!.text).toContain('#6fa9b8');
    expect(toReviewKw!.text).not.toContain('linear-gradient');

    const toReviewIco = RULES.find((r) =>
      r.selector.includes("[data-kw='TOREVIEW']"),
    );
    expect(toReviewIco).toBeDefined();
    expect(toReviewIco!.text).toContain('#6fa9b8');
  });

  it('defines dual-icon layout and animation rules for bot icons', () => {
    expect(RULES.some((r) => r.selector.includes('.tsq-ico.tsq-ico-bot'))).toBe(
      true,
    );
    expect(
      RULES.some((r) => r.selector.includes('.tsq-ico-bot.is-fire .seg')),
    ).toBe(true);
  });
});
