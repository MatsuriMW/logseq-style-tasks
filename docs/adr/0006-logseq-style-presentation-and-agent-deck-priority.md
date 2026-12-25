# 0006: Logseq Style presentation controller and Agent Deck priority

Date: 2026-12-26

Status: accepted

## Context

After merging upstream TODOseq `0.25.0`, three visual and architectural issues
surfaced in vaults that run both `logseq-style-tasks` and `agent-deck`:

1. Upstream raised completed, archived, table, and footnote keyword rules to
   specificity `(0,3,0)` with `var(--text-accent, var(--interactive-accent))`,
   beating `.todoseq-keyword-formatted[data-task-keyword]` `(0,2,0)` and
   erasing status hues on `DONE`, `CANCELLED`, `FAILED`, `YES`, and `NO`.
2. In Obsidian, `logseq-style-tasks` loads after `agent-deck`. Its
   unconditional `--tsq-kw: var(--interactive-accent)` reset and outdated
   `TOREVIEW` red-to-yellow gradient overrode Agent Deck's `TODO4AI` indigo and
   `TOREVIEW` misty-cyan colors.
3. Completed-task strikethrough came from three separate layers: upstream
   TODOseq rules, Agent Deck's `styles.css`, and Obsidian's native checked
   checkbox styling (`- [x] DONE ...`). Removing `line-through` from upstream
   CSS alone neither survives upstream merges nor overrides Agent Deck.

In addition, fork Agent Deck interop lived outside `src/logseq-style/`,
keyword regex/metadata stripping was duplicated across four fork modules, and
`LogseqStyle` had no `destroy()` teardown hook registered on unload.

## Decision

- Introduce `LogseqPresentationController` (`src/logseq-style/presentation.ts`)
  to keep two `document.body` classes synchronized across the main window and
  Obsidian pop-out windows (re-checking on `onLayoutReady`, `css-change`, and
  `window-open`):
  - `tsq-no-completed-strikethrough` (on by default when
    `completedTaskStrikethrough` is `false`).
  - `tsq-agent-deck-active` (on whenever `agent-deck` is loaded or enabled).
- Structure the fork rules at the end of `styles.css` into four layers while
  leaving upstream rules intact for clean future merges:
  1. Completed/archived strikethrough suppression under
     `body.tsq-no-completed-strikethrough`, plus unconditional
     `.todoseq-agent-record` protection for Agent Deck `🤖` records.
  2. `--tsq-kw` color consumer rules placed after upstream's `(0,3,0)` rules
     (omitting `text-shadow` so Agent Deck gradient text stays crisp).
  3. Zero-specificity `:where(body:not(.tsq-agent-deck-active) ...)` fallback
     palette with no catch-all `--tsq-kw` reset, so Agent Deck and user CSS
     snippets always win regardless of load order.
  4. Keyword icon layout (including dual `tsq-ico-bot` SVGs) and one-shot
     animations.
- Consolidate Agent Deck detection and `🤖` record tagging into
  `src/logseq-style/agent-deck-interop.ts`, deleting
  `src/utils/agent-deck-records.ts`.
- Extract shared regex escaping, longest-first alternation caching, and
  task-line prefix/metadata stripping into `src/logseq-style/syntax.ts`.
- Give `LogseqStyle` reactive `applySettings()` refreshes and a `destroy()`
  teardown drained by `PluginLifecycleManager.registerDisposals()`.

## Consequences

- Completed and archived tasks stay unstruck by default across all surfaces,
  including when Agent Deck is installed, while **Strikethrough completed
  tasks** restores strikethrough on demand (leaving `🤖` records unstruck).
- Status colors work on completed/archived keywords and Task List rows, and
  Agent Deck's palette always takes priority regardless of plugin load order.
- Automated contract tests guard the CSS layering and controller behavior
  (`tests/logseq-style-styles.test.ts` and
  `tests/logseq-style-presentation.test.ts`).
