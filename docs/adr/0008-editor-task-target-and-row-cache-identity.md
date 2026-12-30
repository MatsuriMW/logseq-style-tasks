# 0008: Single editor task-target resolver and WeakMap identity for cached Task List rows

Date: 2026-12-30

Status: accepted

## Context

Real-world feedback in `1.3.1` and `1.3.2` surfaced two recurring classes of
subtle editor and sidebar bugs:

1. **Fragmented task/metadata boundary checks in the editor**: `Add scheduled
date`, `Add deadline date`, `Open scheduled/deadline date picker`, and Enter
   handling each evolved separate ad-hoc line checks. As a result, commands
   silently failed on metadata lines, `- todos:` children, bare keyword lines
   (`- TODO`), and custom-keyword footnotes, while pressing Enter at the end of
   a task line with an attached `STARTED:` line or at the end of a metadata line
   split timestamps apart or inherited 4+ spaces into Markdown indented code
   blocks.
2. **Stale closure identity on reused Task List rows**: `TaskItemRenderer`
   caches and reuses `<li>` row elements across `updateTaskElementContent()` and
   `updateSettings()`. Earlier event listeners captured the initial `Task`
   object in a closure. When `TaskStateManager.adjustLineIndices` shifted tasks
   in place after earlier edits, clicking a context-menu action dispatched the
   stale row reference and logged `Task not found in state manager`.

## Decision

1. **Layer 0 single resolver (`src/utils/editor-task-target.ts`)** — consolidate
   all cursor-to-task matching (`standard`, `heading`, `footnote`,
   `bare-keyword`, `todos-child`) and contiguous metadata-block boundary checks
   (`findOwnedDrawerEnd`, `findTaskMetadataBlockEnd`, `isTaskMetadataLine`,
   `resolveEditorTaskTarget`) in Layer 0 with no runtime imports from
   `src/parser/`.
   - Layer 2 `src/services/editor-date-commands.ts` handles scheduled/deadline
     insertion, navigation, and date-picker target resolution exclusively
     through this helper.
   - Layer 3 `src/view/editor-extensions/task-block-enter.ts` handles Enter at
     the end of task lines with attached metadata or owned metadata lines
     through `findTaskMetadataBlockEnd`, yields immediately while
     `view.composing` is true (IME safety), and leaves `:PROPERTIES:` drawer
     interiors to Obsidian's default Enter handler.
2. **Fresh task lookup via `WeakMap<HTMLLIElement, Task>`** — in
   `src/view/task-list/task-item-renderer.ts`, track each rendered `<li>`'s
   current `Task` snapshot in a module-level `WeakMap` updated whenever a row is
   created or refreshed, so reused event listeners never dispatch stale task
   closures while allowing garbage collection when rows detach.

## Consequences

- Adding or adjusting a task syntax or metadata line rule updates one Layer 0
  module and immediately stays consistent across date commands, date pickers,
  and Enter continuation without duplicating regexes or raising
  `module-boundaries` exceptions.
- Pressing Enter after a state change keeps `STARTED:`/`CLOSED:` attached to
  the task line so compact inline timestamps fold immediately when the cursor
  moves to the next sibling line.
- Cached Task List rows always invoke actions against the latest task snapshot
  after earlier line-index shifts in the same note.
