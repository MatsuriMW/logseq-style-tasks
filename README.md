# Logseq Style Tasks

**Logseq-style keyword tasks for Obsidian — keyboard-first state and priority cycling, a status-organized Task List, and compact inline timestamps.**

Built on [TODOseq](https://github.com/scross01/obsidian-todoseq) by Stephen Cross. Everything TODOseq offers (`TODO` / `DOING` / `DONE` keywords, vault-wide Task List, natural language dates, embedded lists, dashboards) works as expected, with Logseq-inspired daily journaling workflows added on top.

> Not the official TODOseq plugin. If you don't need the additions here, use [TODOseq](https://obsidian.md/plugins?id=todoseq).

![Logseq Style Tasks in Obsidian](https://raw.githubusercontent.com/MatsuriMW/logseq-style-tasks/main/docs/screenshot.png)

## What's New in 1.3.0

Here is how to use the four new workflows in this release:

### 1. Switch `TODO`, `LATER`, and all task states with one hotkey

- **Cycle every state out of the box:** Go to **Settings → Hotkeys** and bind **`Logseq Style Tasks: Cycle all task states`**.
- **Cycle your own subset of states:** Go to **Settings → Logseq Style Tasks → Keyword cycle groups → Add group**, enter your keywords in order (e.g. `TODO LATER DOING NOW WAITING DONE`), and click the keyboard icon next to the group to bind a hotkey.

### 2. Switch priorities or custom `#tags` with one hotkey

- **Built-in priorities (`[#A]` / `[#B]` / `[#C]`):** Go to **Settings → Hotkeys** and bind **`Logseq Style Tasks: Cycle priority`**.
- **Custom tag priorities or labels:** Go to **Settings → Logseq Style Tasks → Tag cycle groups → Add tag group**, enter your tags in order (e.g. `#p1 #p2 #p3`), and click the keyboard icon next to the group to bind a hotkey.

### 3. Browse tasks by status in the right sidebar (`TODO`, `LATER`, `DOING`, `NOW`, …)

- Open the **Task List** sidebar. The status bar at the top shows **`All`** and every active status with its live task count.
- Click any status (such as **`TODO`**, **`LATER`**, **`DOING`**, or **`NOW`**) to focus on just those tasks; click it again or click **`All`** to return.
- Under **`All`**, click any status header to collapse or expand that section, or use the toolbar icon to switch between grouped and flat views.

### 4. Show compact start & end times inline (e.g. `` `261228-11:30` ``)

1. Go to **Settings → Logseq Style Tasks → Task state transitions** and enable **Track started date** and/or **Track closed date**.
2. Go to **Settings → Logseq Style Tasks → Logseq style**, enable **Compact started and closed timestamps**, and set **Compact timestamp format** to any format you like (default `YYMMDD-HH:mm`, shown inline as e.g. `` `261228-11:30 → 12:05` ``).
3. Your Markdown files stay standard; move your cursor onto a task or click the timestamp to edit the underlying dates.

## Highlights

Everything added on top of TODOseq can be configured or turned off in **Settings → Logseq Style Tasks**:

- **Plain-text keyword tasks** — track `TODO`, `LATER`, `DOING`, `NOW`, `DONE`, and custom keywords directly in your notes without checkboxes, or list untagged items under `todos:`.
- **Keyboard-first workflow** — cycle states, priorities, and custom tags with hotkeys, plus quick shorthand and Eisenhower-style priority toggles while typing.
- **Status-organized Task List** — browse tasks by status in the sidebar, reverse sort order, and keep full TODOseq search, dates, recurrence, embedded lists, and dashboards.
- **Calm visual & audio feedback** — optional compact inline timestamps, gentle colors, subtle icons and sounds on state changes, and readable completed tasks without strikethrough by default.

## Installing

Not in the Obsidian community plugin directory yet. Until then:

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/MatsuriMW/logseq-style-tasks/releases/latest).
2. Place them in `<your vault>/.obsidian/plugins/logseq-style-tasks/`.
3. Enable **Logseq Style Tasks** in **Settings → Community plugins**.

Or install via [BRAT](https://github.com/TfTHacker/obsidian42-brat) using `MatsuriMW/logseq-style-tasks`.

### Coming from TODOseq

Disable TODOseq before enabling this plugin so both don't scan the same vault at once. To keep your settings, copy `.obsidian/plugins/todoseq/data.json` to `.obsidian/plugins/logseq-style-tasks/data.json` before enabling, then re-bind your hotkeys in **Settings → Hotkeys**. Your notes and `todoseq` code blocks need no changes.

## Documentation

- **Fork features & settings:** see [Editor](docs/editor.md), [Task List](docs/task-list.md), and [Settings](docs/settings.md).
- **Core TODOseq features** (keywords, search, dates, embedded lists, dashboards): see the [TODOseq documentation](https://scross01.github.io/obsidian-todoseq/).

## About this fork & maintenance

Created for daily Logseq-to-Obsidian journaling with [Stephen Cross's blessing](https://github.com/scross01/obsidian-todoseq/issues/87). This fork tracks upstream TODOseq releases (`1.3.0` is based on TODOseq `0.25.0`), sends general fixes upstream, and drops fork features if upstream adopts them.

- Issues with Logseq Style Tasks additions: [report here](https://github.com/MatsuriMW/logseq-style-tasks/issues)
- Issues that also occur in TODOseq: [report upstream](https://github.com/scross01/obsidian-todoseq/issues)
- Updates & feedback: [@Matsurimywaifu](https://x.com/Matsurimywaifu)

## Privacy

No network requests. Everything runs locally in your vault.

## Credits & License

- Built on [TODOseq](https://github.com/scross01/obsidian-todoseq) by Stephen Cross (MIT).
- Icons from [Lucide](https://lucide.dev) (ISC); animations inspired by [lucide-animated](https://github.com/pqoqubbw/icons) (MIT).
- Licensed under [MIT](LICENSE).
