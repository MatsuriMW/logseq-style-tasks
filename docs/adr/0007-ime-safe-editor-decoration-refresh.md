# 0007: IME-safe editor decoration refresh and structural snapshot deduplication

Date: 2026-12-28

Status: accepted

## Context

Users reported that typing with a Chinese IME on indented lines or numbered
list items (`- `, `\t- `, `1. `, `\t1. `, `\t2. `) abruptly committed raw
pinyin (such as `di`, `shen'm`, or `yin'wei`) mid-composition, feeling like an
automatic Enter press — including in notes without any tasks.

Reproducing in an isolated Obsidian 1.16.2 vault with only `logseq-style-tasks`
loaded exposed a three-part chain inherited from upstream TODOseq:

1. `TodoTracker.refreshVisibleEditorDecorations()` dispatched a dummy selection
   transaction (`editorView.dispatch({ selection: editorView.state.selection })`)
   to force decoration plugins to rebuild. In CodeMirror 6, any transaction
   with `selection` sets `update.selectionSet`, prompting `updateSelection()`
   to call `Selection.collapse()` and tear down active IME compositions on
   lines that have prefix spans before the text node (`.cm-indent` for indented
   lines, `.cm-formatting-list-ol` for numbered list items).
2. `VaultScanner.publishStructure()` unconditionally incremented
   `structureRevision` on every autosave of any note containing a task keyword,
   even when the file's structural entries were unchanged (for example, editing
   ordinary prose).
3. `TaskDependencyManager.ensureFresh()` rebuilt on every `structureRevision`
   bump even on the empty dependency-graph fast path (where structural settings
   are disabled and structural entries are never read), and `publishSnapshot()`
   unconditionally invoked `onSnapshot()`, triggering a 25ms-delayed refresh
   across all visible editors — spilling over even into an open note with zero
   tasks.

## Decision

1. **Shared Layer 0 refresh signal (`src/utils/editor-refresh-effect.ts`)** —
   export `refreshEditorDecorationsEffect = StateEffect.define<null>()` and
   `hasRefreshEditorDecorationsEffect(update)`. Placing the signal in `utils/`
   lets both `src/view/` (`TaskKeywordPluginView`) and `src/logseq-style/`
   (`keywordIconsExtension`) subscribe without violating the
   `module-boundaries` layer direction.
2. **IME-aware refresher owned by `UIManager`
   (`src/view/editor-extensions/editor-decoration-refresh.ts`)** — introduce
   `EditorDecorationRefresher` to dispatch `refreshEditorDecorationsEffect`
   (never `selection`), coalesce refreshes and defer them past
   `compositionend` whenever `editorView.composing` is true (cancelling any
   pending follow-up `requestMeasure()` timer), and dispose all listeners and
   timers on unload. `TodoTracker.refreshVisibleEditorDecorations()` delegates
   directly to `UIManager`.
3. **Structural entry and snapshot deduplication** —
   - Add `structuralEntriesEqual()` in `src/utils/task-structure-entries.ts`
     and skip updating `structureRevision` in `VaultScanner.publishStructure()`
     when entries are value-equal.
   - Track `usesStructure` and `lastStructuralSettings` in
     `TaskDependencyManager` so the empty dependency-graph fast path ignores
     `structureRevision` changes while settings toggles rebuild immediately
     even without `clearCache()`.
   - Add `dependencySnapshotsEqual()` so `publishSnapshot()` suppresses no-op
     `onSnapshot()` notifications when the task `revision` is unchanged and
     derived blocked/blocking/issues/reasons match.
4. **Static lint ratchet (`eslint.config.js`)** — add a `no-restricted-syntax`
   rule banning `dispatch({ selection: ...selection })` in `src/**/*.ts`.

## Consequences

- Active IME compositions stay intact across all indentation depths and
  numbered list items (both in notes containing tasks and across notes).
- Toggling `formatTaskKeywords` or `keywordIcons`, table cell styling, explicit
  `BLOCKER:` updates, and opt-in hierarchy/checkbox dependency gates continue
  to refresh open editors immediately.
- Ordinary prose edits in notes with tasks no longer trigger redundant
  `structureRevision` bumps, dependency rebuilds, or editor refreshes.
- Automated unit tests (`tests/editor-decoration-refresh.test.ts`,
  `tests/task-structure-entries.test.ts`,
  `tests/vault-scanner-comprehensive.test.ts`,
  `tests/task-dependency-manager.test.ts`, `tests/ui-manager.test.ts`) and the
  ESLint rule prevent regressions across future upstream merges.
