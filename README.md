# Logseq Style Tasks

中文 | [English](#english)

## What's New in 1.3.x

1.3.x 提供了以下 5 项高频工作流与设置，按下面步骤即可直接使用：

### 1. 一键切换 `TODO`、`LATER` 及所有任务状态

- **直接轮换全部状态**：前往 **设置 → 快捷键**，为 **`Logseq Style Tasks: Cycle all task states`** 绑定快捷键。
- **自定义要轮换的状态组合**：前往 **设置 → Logseq Style Tasks → Keyword cycle groups → Add group**，按顺序填入关键词（例如 `TODO LATER DOING NOW WAITING DONE`），再点击该分组右侧的键盘图标绑定快捷键。

### 2. 一键切换优先级或自定义 `#标签`

- **内置优先级（`[#A]` / `[#B]` / `[#C]`）**：前往 **设置 → 快捷键**，为 **`Logseq Style Tasks: Cycle priority`** 绑定快捷键。
- **自定义标签优先级或分类**：前往 **设置 → Logseq Style Tasks → Tag cycle groups → Add tag group**，按顺序填入标签（例如 `#p1 #p2 #p3`），再点击右侧键盘图标绑定快捷键。

### 3. 在右侧任务面板按状态分区查看（`TODO`、`LATER`、`DOING`、`NOW` 等）

- 打开右侧 **Task List** 面板，顶部状态栏会实时显示 **`All`** 以及每个活跃状态的任务数量。
- 点击任意状态（如 **`TODO`**、**`LATER`**、**`DOING`**、**`NOW`**）即可只看该状态的任务；再次点击或点 **`All`** 返回全部视图。
- 在 **`All`** 视图下，点击任意状态分组标题可折叠或展开该区块，也可以通过顶部工具栏图标在分组视图和平铺列表之间切换。

### 4. 同行紧凑显示任务起止时间，并自定义格式（如 `` `261228-11:30` ``）

1. 前往 **设置 → Logseq Style Tasks → Task state transitions**，开启 **Track started date**（任务进入 `DOING` / `NOW` 时记录 `STARTED:`）和/或 **Track closed date**（任务完成 `DONE` 时记录 `CLOSED:`）。
2. 前往 **设置 → Logseq Style Tasks → Logseq style**，开启 **Compact started and closed timestamps**，并在 **Compact timestamp format** 中填写你喜欢的格式（默认 `YYMMDD-HH:mm`，会在任务行尾显示为例如 `` `261228-11:30 → 12:05` ``）。
3. **生效范围与说明**：仅折叠 `STARTED:` / `CLOSED:`（不折叠 `SCHEDULED:` / `DEADLINE:`）；在 **Live Preview（实时预览）模式** 下且光标离开该任务块时折叠（光标停在任务内会自动展开方便编辑），在阅读视图中同样生效，同时支持列表、标题、脚注、行内加粗时间戳（如 `- **10:30** DONE`）以及无 `- ` 的纯关键词任务；设置状态后直接在该**任务行尾**或元数据行（`STARTED:` / `CLOSED:` / `SCHEDULED:` / `DEADLINE:` / `DESCRIPTION:`）行尾按回车，会自动跳过紧邻的元数据块并回到父任务同级继续输入，既不会生成 Markdown 缩进代码块，也会立即触发紧凑时间戳折叠。

### 5. 日期快捷键与未来任务面板显示

- **弹出日历选指定日期**：前往 **设置 → 快捷键**，为 **`Logseq Style Tasks: Open scheduled date picker`** / **`Open deadline date picker`** 绑定快捷键，适合给任务指定如未来某天开始或截止。
- **快捷插入当天日期**：**`Add scheduled date`** / **`Add deadline date`** 会直接在任务下方插入当天日期并选中（支持在日期/元数据行连按两个快捷键、`- todos:` 子项、裸关键词行与脚注任务）。
- **未来日期任务在右侧任务面板的显示**：未来开始（如 scheduled 在几天后）的任务仍归属在各自的 **`TODO` / `LATER`** 等状态分组里，卡片上会显示日期标签。若希望到点再显示，可点击右侧面板右上角齿轮 → **Future tasks**，切换 **`Show`** / **`Show upcoming`** / **`Sort to end`** / **`Hide`**（选 **`Hide`** 时在开始日前隐藏、当天自动出现），也可直接使用内置 **`Today`** 筛选视图。

## 简介

**在 Obsidian 中使用 Logseq 风格的关键词任务流——快捷键切换状态与优先级、按状态分区的任务面板、同行紧凑时间戳。**

本项目基于 Stephen Cross 开发的 [TODOseq](https://github.com/scross01/obsidian-todoseq)。TODOseq 原有的全部能力（`TODO` / `DOING` / `DONE` 关键词、全库任务面板、自然语言日期、嵌入式任务列表、仪表盘）均可正常使用，并在此基础上补充了受 Logseq 启发的日常日记工作流。

> 本插件不是官方 TODOseq。如果你不需要这里新增的功能，建议直接使用官方 [TODOseq](https://obsidian.md/plugins?id=todoseq)。

![Logseq Style Tasks in Obsidian](https://raw.githubusercontent.com/MatsuriMW/logseq-style-tasks/main/docs/screenshot.png)

## 核心特性

在 TODOseq 之上新增的功能均可在 **设置 → Logseq Style Tasks** 中调整或关闭：

- **纯文本关键词任务** — 无需复选框，直接在笔记里用 `TODO`、`LATER`、`DOING`、`NOW`、`DONE` 或自定义关键词记录任务，也可把普通列表项写在 `todos:` 下自动识别为任务。
- **键盘优先操作** — 快捷键轮换状态、优先级与自定义标签，输入时支持优先级速记和艾森豪威尔四象限快捷切换。
- **按状态组织的任务面板** — 在右侧栏按状态筛选或分组浏览、一键切换正序/倒序，同时完整保留 TODOseq 的搜索、日期、重复任务、嵌入列表与仪表盘。
- **克制的视觉与声音反馈** — 可选同行紧凑时间戳、低饱和状态配色、状态变更时的轻提示图标与音效，已完成任务默认不加删除线以保持易读。

## 安装方式

目前尚未上架 Obsidian 官方插件市场，可通过以下任一方式安装：

1. 前往 [最新发布页](https://github.com/MatsuriMW/logseq-style-tasks/releases/latest) 下载 `main.js`、`manifest.json` 和 `styles.css`。
2. 将这三个文件放到 `<你的库目录>/.obsidian/plugins/logseq-style-tasks/`。
3. 在 **设置 → 第三方插件** 中启用 **Logseq Style Tasks**。

也可以使用 [BRAT](https://github.com/TfTHacker/obsidian42-brat)，添加仓库 `MatsuriMW/logseq-style-tasks` 进行安装。

### 从 TODOseq 迁移

请先停用 TODOseq 再启用本插件，避免两个插件同时扫描同一个库。如需保留原有配置，请在启用前将 `.obsidian/plugins/todoseq/data.json` 复制到 `.obsidian/plugins/logseq-style-tasks/data.json`，然后在 **设置 → 快捷键** 中重新绑定快捷键。原有笔记与 `todoseq` 代码块无需任何修改。

## 文档

- **本分支新增功能与设置说明**：查看 [Editor](docs/editor.md)、[Task List](docs/task-list.md) 与 [Settings](docs/settings.md)。
- **TODOseq 核心功能**（关键词、搜索、日期、嵌入列表、仪表盘）：查看 [TODOseq 官方文档](https://scross01.github.io/obsidian-todoseq/)。

## 关于本分支与维护

本分支诞生于从 Logseq 迁移至 Obsidian 的日常日记需求，并已获得 [Stephen Cross 的认可](https://github.com/scross01/obsidian-todoseq/issues/87)。我们会持续跟进上游 TODOseq 的版本更新（`1.3.2` 基于 TODOseq `0.25.0`），通用修复会提交回上游；若上游吸收了某项特性，本分支会相应移除重复实现。

- 本插件新增功能的问题：[在此提交 Issue](https://github.com/MatsuriMW/logseq-style-tasks/issues)
- 原版 TODOseq 也存在的问题：[请向上游反馈](https://github.com/scross01/obsidian-todoseq/issues)
- 动态与反馈：[@Matsurimywaifu](https://x.com/Matsurimywaifu)

## 隐私

零网络请求，所有处理均在本地库内完成。

## 致谢与许可

- 基于 Stephen Cross 的 [TODOseq](https://github.com/scross01/obsidian-todoseq)（MIT）。
- 图标来自 [Lucide](https://lucide.dev)（ISC）；动效参考 [lucide-animated](https://github.com/pqoqubbw/icons)（MIT）。
- 采用 [MIT](LICENSE) 协议开源。

---

## English

[返回中文](#logseq-style-tasks)

### What's New in 1.3.x

Here is how to use the five workflows and settings in the 1.3.x releases:

#### 1. Switch `TODO`, `LATER`, and all task states with one hotkey

- **Cycle every state out of the box:** Go to **Settings → Hotkeys** and bind **`Logseq Style Tasks: Cycle all task states`**.
- **Cycle your own subset of states:** Go to **Settings → Logseq Style Tasks → Keyword cycle groups → Add group**, enter your keywords in order (e.g. `TODO LATER DOING NOW WAITING DONE`), and click the keyboard icon next to the group to bind a hotkey.

#### 2. Switch priorities or custom `#tags` with one hotkey

- **Built-in priorities (`[#A]` / `[#B]` / `[#C]`):** Go to **Settings → Hotkeys** and bind **`Logseq Style Tasks: Cycle priority`**.
- **Custom tag priorities or labels:** Go to **Settings → Logseq Style Tasks → Tag cycle groups → Add tag group**, enter your tags in order (e.g. `#p1 #p2 #p3`), and click the keyboard icon next to the group to bind a hotkey.

#### 3. Browse tasks by status in the right sidebar (`TODO`, `LATER`, `DOING`, `NOW`, …)

- Open the **Task List** sidebar. The status bar at the top shows **`All`** and every active status with its live task count.
- Click any status (such as **`TODO`**, **`LATER`**, **`DOING`**, or **`NOW`**) to focus on just those tasks; click it again or click **`All`** to return.
- Under **`All`**, click any status header to collapse or expand that section, or use the toolbar icon to switch between grouped and flat views.

#### 4. Show compact start & end times inline (e.g. `` `261228-11:30` ``)

1. Go to **Settings → Logseq Style Tasks → Task state transitions** and enable **Track started date** (stamps `STARTED:` on entering `DOING` / `NOW`) and/or **Track closed date** (stamps `CLOSED:` on `DONE`).
2. Go to **Settings → Logseq Style Tasks → Logseq style**, enable **Compact started and closed timestamps**, and set **Compact timestamp format** to any format you like (default `YYMMDD-HH:mm`, shown inline as e.g. `` `261228-11:30 → 12:05` ``).
3. **Scope & editing:** Folds `STARTED:` / `CLOSED:` only (not `SCHEDULED:` / `DEADLINE:`). Applies in Reading view and in **Live Preview** once your cursor leaves the task block (it expands automatically while you edit inside the block), across bullet, heading, footnote, bold inline timestamp (e.g. `- **10:30** DONE`), and plain keyword tasks without a list marker. Pressing **Enter** at the end of a task line with attached metadata or at the end of a metadata line (`STARTED:`, `CLOSED:`, `SCHEDULED:`, `DEADLINE:`, or `DESCRIPTION:`) skips past the contiguous metadata block and continues cleanly at the parent task's level—preventing Markdown indented code blocks and allowing compact timestamps to fold immediately.

#### 5. Date hotkeys & future tasks in the Task List

- **Pick a specific date:** In **Settings → Hotkeys**, bind **`Logseq Style Tasks: Open scheduled date picker`** / **`Open deadline date picker`** to open the calendar picker for future dates.
- **Insert today's date quickly:** **`Add scheduled date`** / **`Add deadline date`** insert today's date line and select the date text (works back-to-back from metadata lines, inside `- todos:` blocks, on bare keyword lines, and on footnote tasks).
- **Where future tasks appear:** A task scheduled for a future date stays under its status section (such as **`TODO`** or **`LATER`**) with a date badge. Click the Task List gear icon → **Future tasks** to switch between **`Show`**, **`Show upcoming`**, **`Sort to end`**, and **`Hide`** (when set to **`Hide`**, future tasks stay hidden until their date arrives), or use the built-in **`Today`** saved search.

### Overview

**Logseq-style keyword tasks for Obsidian — keyboard-first state and priority cycling, a status-organized Task List, and compact inline timestamps.**

Built on [TODOseq](https://github.com/scross01/obsidian-todoseq) by Stephen Cross. Everything TODOseq offers (`TODO` / `DOING` / `DONE` keywords, vault-wide Task List, natural language dates, embedded lists, dashboards) works as expected, with Logseq-inspired daily journaling workflows added on top.

> Not the official TODOseq plugin. If you don't need the additions here, use [TODOseq](https://obsidian.md/plugins?id=todoseq).

### Highlights

Everything added on top of TODOseq can be configured or turned off in **Settings → Logseq Style Tasks**:

- **Plain-text keyword tasks** — track `TODO`, `LATER`, `DOING`, `NOW`, `DONE`, and custom keywords directly in your notes without checkboxes, or list untagged items under `todos:`.
- **Keyboard-first workflow** — cycle states, priorities, and custom tags with hotkeys, plus quick shorthand and Eisenhower-style priority toggles while typing.
- **Status-organized Task List** — browse tasks by status in the sidebar, reverse sort order, and keep full TODOseq search, dates, recurrence, embedded lists, and dashboards.
- **Calm visual & audio feedback** — optional compact inline timestamps, gentle colors, subtle icons and sounds on state changes, and readable completed tasks without strikethrough by default.

### Installing

Not in the Obsidian community plugin directory yet. Until then:

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/MatsuriMW/logseq-style-tasks/releases/latest).
2. Place them in `<your vault>/.obsidian/plugins/logseq-style-tasks/`.
3. Enable **Logseq Style Tasks** in **Settings → Community plugins**.

Or install via [BRAT](https://github.com/TfTHacker/obsidian42-brat) using `MatsuriMW/logseq-style-tasks`.

#### Coming from TODOseq

Disable TODOseq before enabling this plugin so both don't scan the same vault at once. To keep your settings, copy `.obsidian/plugins/todoseq/data.json` to `.obsidian/plugins/logseq-style-tasks/data.json` before enabling, then re-bind your hotkeys in **Settings → Hotkeys**. Your notes and `todoseq` code blocks need no changes.

### Documentation

- **Fork features & settings:** see [Editor](docs/editor.md), [Task List](docs/task-list.md), and [Settings](docs/settings.md).
- **Core TODOseq features** (keywords, search, dates, embedded lists, dashboards): see the [TODOseq documentation](https://scross01.github.io/obsidian-todoseq/).

### About this fork & maintenance

Created for daily Logseq-to-Obsidian journaling with [Stephen Cross's blessing](https://github.com/scross01/obsidian-todoseq/issues/87). This fork tracks upstream TODOseq releases (`1.3.2` is based on TODOseq `0.25.0`), sends general fixes upstream, and drops fork features if upstream adopts them.

- Issues with Logseq Style Tasks additions: [report here](https://github.com/MatsuriMW/logseq-style-tasks/issues)
- Issues that also occur in TODOseq: [report upstream](https://github.com/scross01/obsidian-todoseq/issues)
- Updates & feedback: [@Matsurimywaifu](https://x.com/Matsurimywaifu)

### Privacy

No network requests. Everything runs locally in your vault.

### Credits & License

- Built on [TODOseq](https://github.com/scross01/obsidian-todoseq) by Stephen Cross (MIT).
- Icons from [Lucide](https://lucide.dev) (ISC); animations inspired by [lucide-animated](https://github.com/pqoqubbw/icons) (MIT).
- Licensed under [MIT](LICENSE).
