# AGENTS.md

Obsidian plugin `logseq-style-tasks` — fork of TODOseq (`scross01/obsidian-todoseq`). Upstream repo is `upstream`; always push to `origin` (`MatsuriMW/logseq-style-tasks`), never `upstream`. See `CLAUDE.md` for main-vault install, upstream sync, and the Mac `package-lock.json` (`@emnapi`) rule.

## Non-Negotiable Invariants

- **File writes via `TaskWriter`**: Never write task content directly through Obsidian editor/vault APIs except inline editor-command edits in `EditorController`, block-anchor relocation (`task-block-anchor.ts`), and reference repair (`task-reference-service.ts`).
- **Obsidian APIs & mobile**: Use Obsidian vault/editor APIs, not Node `fs`; keep changes compatible with desktop and mobile.
- **No hardcoded keywords**: Always resolve task keywords through `KeywordManager`.
- **IME-safe editor refresh**: Use `EditorDecorationRefresher` (`src/view/editor-extensions/editor-decoration-refresh.ts`, via `UIManager.refreshVisibleEditorDecorations()`) / `refreshEditorDecorationsEffect` (`src/utils/editor-refresh-effect.ts`), which defer while `editorView.composing`.
- **Cross-window `instanceof`**: Obsidian 1.16 matches `instanceof` across windows only for `Node`/`UIEvent` derivatives; for `File`, `Blob`, `DOMRect`, and `URL`, use the owning window constructor (`doc.defaultView!.File`) or duck-typing.
- **Notifications**: Use `Notice` only for user-initiated outcomes, blocking failures, or one-time summaries with an action — never for typing, scanning, background validation, progress, or repeated refresh failures (use inline UI/tooltip/quiet surface and `console.debug`). Persistent state belongs in UI, not toasts.
- **Tests & dates**: Add/update unit tests first where practical without heavy mocking. Use local date methods (`getFullYear()`, `getMonth()`, `getDate()`) in tests, never `Date.now()` or UTC dates (`jest.config.json` sets `timezone: "UTC"`).
- **Docs & CHANGELOG**: `CHANGELOG.md` entries are 1–2 concise user-facing sentences (no internals). Every user-visible behavior change updates `docs/` in the same PR.

> Mechanically enforced (not restated here): `no-console` (allows `warn`/`error`/`debug`), `no-unsafe-assignment` (warn), `no-nodejs-modules` (warn), `obsidianmd/ui/sentence-case`, `.instanceOf()` ban, cross-window `File`/`Blob`/`DOMRect`/`URL` `instanceof` ban, and `{ selection: view.state.selection }` dispatch ban → `eslint.config.js`. `strict`/`noImplicitAny` → `tsconfig.json`. Demo seed rules → `tests/screenshot-seed-lint.test.ts` (`scripts/screenshots/seed-lint.ts`).

## Architecture Map

See `ARCHITECTURE.md` for full design; fork-specific features live in `src/logseq-style/` (keep upstream hooks minimal).

- `TaskStateManager`: single source of truth; views subscribe to updates.
- `PluginLifecycleManager` → `ParserRegistry` → `VaultScanner` (events via `VaultScannerEvents` Map).
- `TodoseqCodeBlockProcessor`: embedded lists markdown processor (separate from main lifecycle).
- `TaskUpdateCoordinator`: single state-update entry point with optimistic UI.
- `RecurrenceCoordinator` (50ms delayed updates) / `RecurrenceManager`.
- `TransitionParser` / `TaskStateTransitionManager`: declarative state transitions and cycling.
- `editor-task-target.ts` (Layer 0) → `EditorDateCommands` (Layer 2) / `taskBlockEnterExtension` (Layer 3): single cursor-to-task and contiguous metadata-block resolver for date commands, date pickers, and IME-safe block-aware Enter.
- `TaskContextMenu`, `SmartDateProcessor` / `NaturalDateParser`, `CodeCommentTaskParser`.
- Key utilities: `yieldToEventLoop()` during vault scans, `taskComparator` (path then line), `refreshReaderViewFormatter()` (`previewMode.rerender(true)`), `RegexCache`.

## Commit & Asset Red Lines

- Never stage/commit: `plans/`, `.freebuff/`, `.obsidian/plugins/*/data.json`. Do not `git push` unless asked.
- `git ls-files` is authoritative — tracked markdown (including all of `examples/`) is normal repo content.
- **Demo seeds** (`tests/screenshot-seed-lint.test.ts`): TODOseq syntax only (`SCHEDULED:`/`DEADLINE:`/`CLOSED:`/`STARTED:` lines below task, `[#A]`/`[#B]`/`[#C]`, `- [ ]`/`- [x]`, no inline `<date>` or completion emoji), focused scenes, no H1, dates relative to today.
- **`docs/assets/` screenshots**: Never regenerate as a side effect or commit regenerated images without human visual review of each image against its docs section. `npm run docs:screenshots -- --check` is manual/informational (no CI job runs it); note stale rows in PR summary instead of regenerating. State changed image files and reasons in the commit message.

## Commands

```bash
npm run verify:fast         # version check, diff check, changed prettier, 0-warn lint, build, UTC tests, coverage floor
npm run verify:full         # verify:fast + core real-Obsidian Playwright E2E suite
npm run format              # prettier --write . (run before lint; prefer verify:fast for changed files)
npm run lint                # eslint .
npm run build               # tsc --noEmit --skipLibCheck && esbuild production
npm test                    # jest unit suite (pinned to TZ=UTC via scripts/run-jest.mjs)
npm test -- --testNamePattern="pattern"
npm run perf:node           # report-only -> output/perf/
npm run perf:obsidian       # report-only; see scripts/perf/README.md
npm run test:integration    # builds then Playwright E2E; skip build: test:integration:fast
npx playwright test --config=tests/integration/playwright.config.ts -g "test name"
```

- Unit test env defaults to `node`; jsdom tests use `@jest-environment jsdom` and `installObsidianDomMocks()` (`tests/helpers/obsidian-dom-mock.ts`). `tests/test-setup.ts` mocks console and Node `window` timers.

## Integration Tests & Runtime Gotchas

- Config: `tests/integration/playwright.config.ts`. On Linux set `OBSIDIAN_COMMAND` (e.g. flatpak/snap wrapper) or `OBSIDIAN_PATH`; wrap headless CI in `xvfb-run -a`.
- Isolation: ephemeral `fixtures/obsidian-user-data/`, trust dialog auto-accepted in `obsidian-launcher.ts`, plugin enabled via `community-plugins.json`. Shared CDP instance on `127.0.0.1:9334` (`globalSetup`/`session.ts`); `obsidian-restart` runs isolated. `test-reset.ts` closes modals, restores `data.json`, rescans.
- Logs: main-process stdout/stderr and exit record go to `test-results/obsidian-process.log` (truncated per launch). Killed renderers write nothing there.
- **No keyboard shortcuts**: never use `page.keyboard.press('Meta+...')` or `.type()`; invoke commands via `app.commands.executeCommandById(...)`.
- **Selectors & state**: settings tabs use `.vertical-tab-nav-item` / `.vertical-tab-nav-item-title` (1.12+); editor live-preview checkboxes are native `input[type="checkbox"]` inside `div` (no `.task-list-item`); enter reading mode via toggle button or `editor:toggle-preview`; read live editor buffer with `app.workspace.activeLeaf.view.editor.getValue()`; lock `appearance.json` to `{"theme":"obsidian"}`; resize via Electron `getCurrentWindow().setSize(1400, 900)`; scope selectors to `.workspace-leaf.mod-active` or `.first()`; clear lingering `.todoseq-dropdown.show` / modals.
- **Runtime version**: check live asar via `lsof -p $(pgrep -f "/Obsidian") | grep .asar`. Harness stages newest `~/Library/Application Support/obsidian/obsidian-<version>.asar` (override dir: `OBSIDIAN_RUNTIME_DIR`; override `minAppVersion` check: `OBSIDIAN_ALLOW_UNSUPPORTED_RUNTIME=1`). Trust `document.title`/asar, not stale `navigator.userAgent`.
