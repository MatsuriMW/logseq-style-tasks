# Logseq Style Tasks

**Keyword tasks for Logseq-style journals in Obsidian, with fast keyboard cycling, status sections, compact timestamps, and subtle sound and motion.**

Logseq Style Tasks is a fork of [TODOseq](https://github.com/scross01/obsidian-todoseq) by Stephen Cross. Everything TODOseq does is still here: plain `TODO` / `DOING` / `DONE` keywords instead of checkboxes, a vault-wide Task List, natural language dates, embedded task lists, and dashboards. On top of that, it brings keyboard-first daily journaling habits from Logseq into Obsidian.

> This is not the official TODOseq plugin. If you don't need the additions below, use [TODOseq](https://obsidian.md/plugins?id=todoseq).

![A journal in the editor: each keyword gets a small icon, priorities show as A / B badges, and the children of `todos:` count as tasks without a keyword.](https://raw.githubusercontent.com/MatsuriMW/logseq-style-tasks/main/docs/screenshot.png)

## Quick start: Keyword cycle groups & hotkeys

The fastest way to work with many states (like `TODO`, `LATER`, `DOING`, `NOW`, `WAITING`, `DONE`) is **Keyword cycle groups** — each group gets its own command and hotkey in Obsidian:

1. Open **Settings → Logseq Style Tasks → Keyword cycle groups**.
2. Click **Add group**, give it a name (e.g. `Daily workflow`), and enter your keywords separated by spaces or commas:
   - `TODO LATER DOING NOW WAITING DONE`
   - Or split into focused hotkeys like `TODO4AI DOING DONE` and `MAYBE YES NO`.
3. Click the keyboard icon next to the group (or go to **Settings → Hotkeys**) and bind a hotkey to **`Logseq Style Tasks: Cycle keywords: Daily workflow`**.
4. Put your cursor on any task line and press your hotkey: it moves to the next keyword in the group and wraps around; on any line outside the group it applies the first keyword.

Ready-made single-key commands also work out of the box once you bind hotkeys in **Settings → Hotkeys**:

- **`Cycle all task states`** — walks through every configured non-archived keyword (inactive → active → waiting → completed).
- **`Cycle priority`** — cycles `none → [#A] → [#B] → [#C] → none` with one key.
- **`Tag cycle groups`** — define custom `#tag` groups (e.g. `#p1 #p2 #p3` or `#urgent #focus`) in **Settings → Logseq Style Tasks → Tag cycle groups** to cycle `none → #tag1 → #tag2 → … → none` with one key, preserving any trailing `^todoseq-...` block anchor.

**Contents**

- [Quick start: Keyword cycle groups & hotkeys](#quick-start-keyword-cycle-groups--hotkeys)
- [Why this fork exists](#why-this-fork-exists)
- [What it adds](#what-it-adds)
- [Installing](#installing)
- [Documentation](#documentation)
- [Maintenance](#maintenance)
- [Privacy](#privacy)
- [Feedback and updates](#feedback-and-updates)
- [Credits](#credits)
- [License](#license)

## Why this fork exists

I moved a journal vault from Logseq to Obsidian and use TODOseq every day. Over time I added the features I missed from Logseq and wanted for daily use: `todos:` blocks, priority shorthand, per-group hotkeys for keywords and tags, status sections in the Task List sidebar, compact inline timestamps, and subtle sound and motion when tasks change state. Stephen Cross [agreed](https://github.com/scross01/obsidian-todoseq/issues/87) to a fork under its own name and id. Fixes that suit everyone are sent upstream instead, like the nested-task indentation fix ([scross01/obsidian-todoseq#89](https://github.com/scross01/obsidian-todoseq/pull/89)).

## What it adds

Additions can be configured or turned off in **Settings → Logseq Style Tasks**.

### Keyboard workflows & cycling

- **Keyword cycle groups.** Define any number of ordered keyword groups; each registers its own command (`Cycle keywords: <name>`) and hotkey.
- **Cycle all task states.** Zero-config command that steps through all enabled non-archived keywords in group order (`inactive → active → waiting → completed`).
- **Cycle priority.** Single-key command cycling `none → [#A] → [#B] → [#C] → none` across the current item or selection.
- **Tag cycle groups.** Define custom ordered `#tag` groups (ASCII or CJK, e.g. `#p1 #p2 #p3`) that cycle `none → #tag1 → #tag2 → … → none` without touching trailing block anchors.
- **Priority shorthand.** Type `todoa write` or `todo a 写稿` and it becomes `TODO [#A] write` when the cursor leaves the line. A time after `DOING` stays in front: `doing b 14:05 report` → `DOING 14:05 [#B] report`.
- **Toggle important / urgent.** Two commands that treat priorities as an Eisenhower matrix: `A` = important and urgent, `B` = urgent, `C` = important, neither = no priority.
- **Toggle on a plain item adds `TODO`.** Toggling task state on a plain list item turns it into a task; on an empty line it starts `- TODO `.
- **Uppercase keywords.** Keywords you list (for example `TODO4AI`) are uppercased when typed in lower case.

### Task List sidebar

- **Status count strip + collapsible sticky status sections.** Below the sort row, a compact horizontal strip shows `All` and live counts for every active keyword (`DOING`, `NOW`, `TODO`, `LATER`, `WAITING`, `DONE`, …).
  - On **`All`**, tasks are grouped under collapsible sticky headers (`position: sticky`) with a slim vertical status bar, caret, keyword label, and count. Collapsing a long section while scrolled inside it snaps back cleanly to that header, and collapsed sections persist across reloads.
  - Click any status pill to switch into an exclusive single-status scrolling view (no nested scrollbars, redundant header hidden, scroll position reset to top). Click it again or click **`All`** to return.
  - Moving a task out of an exclusive status briefly pulses the destination pill so you see where it went.
  - Toggle between grouped sections and a flat list via the toolbar button or **Settings → Logseq Style Tasks → Logseq style → Group task list by status**, and use the collapse/expand-all button next to the sort dropdown.
- **Sort order (ascending / descending).** Toggle direction right next to the sort dropdown, pick a default in **Settings → Logseq Style Tasks → Task list → Default sort order**, save it in Saved Searches, or pass `sort-order: desc` in embedded `todoseq` code blocks. In descending file-path mode, tasks inside the same note stay top-to-bottom; undated, unprioritized, and null-urgency tasks stay at the end.

### Editor & Reading view

- **`todos:` blocks.** Direct children of a `- todos:` list item are tasks even without a keyword. The keyword is written into the line the first time you change its state.

  ```markdown
  - todos:
    - write the report ← read as TODO
    - DOING review the PR ← keeps its own keyword
  ```

- **Compact started & closed timestamps (optional).** Turn on **Compact started and closed timestamps** in **Settings → Logseq Style Tasks → Logseq style** to display standard `STARTED:` and `CLOSED:` lines inline as a quiet monospace code chip (default `YYMMDD-HH:mm`, e.g. `` `261228-11:30 → 12:05` ``). Your Markdown files stay 100% standard so search, sorting, Auto-Archive, and upstream TODOseq compatibility keep working; Source mode and any task block under the cursor automatically expand the raw lines. Hover for full original lines, or click the chip to jump straight to editing.
- **Animated keyword icons.** A small Lucide icon in front of each keyword in the editor. Each plays a short animation once right after the line changes state and then rests — nothing loops. Respects reduced motion.
- **Task sounds.** A short, quiet synthesized cue when a task changes state (via hotkey, click, Task List, or typing). Forward steps rise, `DONE` settles softly, pauses and cancellations fall. No audio files; silent while Obsidian is in the background.
- **A calmer palette (yields to Agent Deck).** Lower-saturation keyword colors across the editor, Reading view, and Task List (`data-task-keyword`), including decision keywords (`YES` / `NO` / `MAYBE`), AI task keywords (`TODO4AI` / `TODOFORAI` / `TODO2AI` / `TODOTOAI`), and agent session states (`TOREVIEW`, `NEEDOK`, `ERRORED`, `HITLIMIT`, `QUEUED`, `DELEGATED`). Every fallback rule is zero-specificity so Agent Deck and user CSS snippets always win regardless of load order.
- **Completed tasks unstruck by default.** Completed and archived tasks stay readable without a line-through across the editor, Reading view, Task List, and embedded task lists. Turn on **Strikethrough completed tasks** if you want line-through back; Agent Deck `🤖` records stay unstruck either way.
- **Click a keyword to open its note (optional).** Opens `Keyword queries/DOING.md` (created from a template on first click, defaulting to an embedded task list for that state).
- **Fractions are progress.** A standalone `2/3` on a task line is treated as progress rather than February 3rd by smart date recognition.
- **IME-safe editor refreshes.** Decoration refreshes use a dedicated CodeMirror `StateEffect` deferred while composing (`editorView.composing`), and structural vault snapshots are deduplicated so Chinese and other IME input on indented lines and numbered lists is never interrupted.
- **Keyword tooltip** can be turned off in settings.

## Installing

Not in the community plugin directory yet. Until then:

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/MatsuriMW/logseq-style-tasks/releases/latest).
2. Put them in `<your vault>/.obsidian/plugins/logseq-style-tasks/`.
3. Enable **Logseq Style Tasks** in **Settings → Community plugins**.

Or install with [BRAT](https://github.com/TfTHacker/obsidian42-brat) using `MatsuriMW/logseq-style-tasks`.

### Coming from TODOseq

Don't run both at once: they read the same keywords and the same `todoseq` code blocks. Disable TODOseq first. To keep your settings, copy `.obsidian/plugins/todoseq/data.json` to `.obsidian/plugins/logseq-style-tasks/data.json` before enabling this plugin. Hotkeys are stored per plugin id, so set them again in **Settings → Hotkeys**. Your notes don't change: embedded lists still use the `todoseq` code block.

## Documentation

For everything inherited from TODOseq (keywords, Task List, search, dates, embedded lists, dashboards) see the [TODOseq documentation](https://scross01.github.io/obsidian-todoseq/).

## Maintenance

This fork follows upstream. When TODOseq releases a new version (for example 0.25.x), it is merged in. The fork has its own version numbers starting at 1.0.0; each release note says which TODOseq version it is based on. 1.3.0 is based on TODOseq 0.25.0. If a feature from here is adopted by TODOseq, it is removed from the fork.

Bugs in the additions above: [report here](https://github.com/MatsuriMW/logseq-style-tasks/issues). Bugs that also happen in TODOseq: please report them [upstream](https://github.com/scross01/obsidian-todoseq/issues).

## Privacy

No network requests. Everything runs locally in your vault.

## Feedback and updates

To follow new features, send feedback or keep up with progress, follow me on Twitter: [@Matsurimywaifu](https://x.com/Matsurimywaifu).

## Credits

- [TODOseq](https://github.com/scross01/obsidian-todoseq) by Stephen Cross, MIT. This plugin is built on it.
- Icons from [Lucide](https://lucide.dev), ISC. Animations follow [lucide-animated](https://github.com/pqoqubbw/icons), MIT.

## License

[MIT](LICENSE)
