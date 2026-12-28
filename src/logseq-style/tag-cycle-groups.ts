import { Editor, MarkdownFileInfo, MarkdownView } from 'obsidian';
import type TodoTracker from '../main';
import {
  appendBlockAnchor,
  splitTrailingBlockAnchor,
} from '../utils/block-anchor';
import { escapeRegex } from './syntax';
import type { TagCycleGroup } from './settings';

/**
 * Tag cycle groups: each group is an ordered list of `#tags` with its own
 * command, so it can get its own hotkey in Settings → Hotkeys. Running the
 * command cycles a line through: none → #tag1 → #tag2 → … → none.
 */

export const tagCycleGroupCommandId = (group: TagCycleGroup): string =>
  `tag-cycle-group-${group.id}`;

export function newTagCycleGroupId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

/**
 * Normalize tags: strip leading `#`, drop blanks or items containing whitespace,
 * prefix a single `#`, and deduplicate case-insensitively keeping first casing.
 */
export function cleanTags(raw: readonly string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const trimmed = item.trim().replace(/^#+/, '');
    if (!trimmed || /\s/.test(trimmed)) continue;
    const tag = `#${trimmed}`;
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(tag);
    }
  }
  return out;
}

const TRAILING_TAG_BOUNDARY = '(?=$|\\s|[,.;:!?，。；：！？)）\\]】])';

/**
 * Cycle a line through `tags` (none -> tags[0] -> tags[1] -> ... -> none)
 * while preserving any trailing `^todoseq-...` block anchor.
 */
export function cycleTagInLine(
  line: string,
  rawTags: readonly string[],
): { line: string; applied: string } {
  const tags = cleanTags(rawTags);
  if (tags.length === 0) return { line, applied: '' };

  const { text: body, anchor } = splitTrailingBlockAnchor(line);
  const finish = (nextBody: string): string =>
    anchor ? appendBlockAnchor(nextBody, anchor) : nextBody;

  let matchedIndex = -1;
  let matchStart = -1;
  let matchEnd = -1;

  for (let i = 0; i < tags.length; i++) {
    const re = new RegExp(
      `(^|\\s)(${escapeRegex(tags[i])})${TRAILING_TAG_BOUNDARY}`,
      'i',
    );
    const match = re.exec(body);
    if (!match) continue;
    const prefixLen = match[1].length;
    const start = match.index + prefixLen;
    if (matchedIndex === -1 || start < matchStart) {
      matchedIndex = i;
      matchStart = start;
      matchEnd = start + match[2].length;
    }
  }

  if (matchedIndex === -1) {
    const trimmedBody = body.replace(/[ \t]+$/, '');
    const sep = trimmedBody.length > 0 ? ' ' : '';
    return {
      line: finish(`${trimmedBody}${sep}${tags[0]}`),
      applied: tags[0],
    };
  }

  if (matchedIndex + 1 < tags.length) {
    const nextTag = tags[matchedIndex + 1];
    const nextBody = body.slice(0, matchStart) + nextTag + body.slice(matchEnd);
    return {
      line: finish(nextBody),
      applied: nextTag,
    };
  }

  // Last tag in the cycle: remove it cleanly and collapse the vacated space.
  const before = body.slice(0, matchStart);
  const after = body.slice(matchEnd);
  let collapsed: string;
  if (before.endsWith(' ') && after.startsWith(' ')) {
    collapsed = before + after.slice(1);
  } else if (after === '') {
    collapsed = before.replace(/[ \t]+$/, '');
  } else if (before === '') {
    collapsed = after.replace(/^[ \t]+/, '');
  } else {
    collapsed = before + after;
  }
  return {
    line: finish(collapsed),
    applied: '',
  };
}

export class TagCycleGroupCommands {
  private registered = new Set<string>();

  constructor(private plugin: TodoTracker) {}

  sync(): void {
    const groups = this.plugin.settings.tagCycleGroups.filter(
      (g) => cleanTags(g.tags).length > 0,
    );
    const wanted = new Set(groups.map(tagCycleGroupCommandId));
    for (const id of this.registered) {
      if (!wanted.has(id)) {
        this.plugin.removeCommand(id);
        this.registered.delete(id);
      }
    }
    for (const group of groups) {
      const id = tagCycleGroupCommandId(group);
      this.plugin.addCommand({
        id,
        name: `Cycle tags: ${group.name || cleanTags(group.tags).join(' → ')}`,
        icon: 'tag',
        editorCheckCallback: (
          checking: boolean,
          editor: Editor,
          ctx: MarkdownView | MarkdownFileInfo,
        ) =>
          ctx instanceof MarkdownView
            ? this.run(group.id, checking, editor)
            : false,
      });
      this.registered.add(id);
    }
  }

  destroy(): void {
    for (const id of this.registered) {
      this.plugin.removeCommand?.(id);
    }
    this.registered.clear();
  }

  private run(groupId: string, checking: boolean, editor: Editor): boolean {
    const group = this.plugin.settings.tagCycleGroups.find(
      (g) => g.id === groupId,
    );
    if (!group || cleanTags(group.tags).length === 0) return false;
    if (checking) return true;

    const lines = new Set<number>();
    for (const sel of editor.listSelections()) {
      const start = Math.min(sel.anchor.line, sel.head.line);
      const end = Math.max(sel.anchor.line, sel.head.line);
      for (let n = start; n <= end; n++) {
        lines.add(n);
      }
    }

    const changes = [];
    for (const lineNumber of lines) {
      const oldLine = editor.getLine(lineNumber);
      const result = cycleTagInLine(oldLine, group.tags);
      if (result.line === oldLine) continue;
      changes.push({
        from: { line: lineNumber, ch: 0 },
        to: { line: lineNumber, ch: oldLine.length },
        text: result.line,
      });
    }

    if (changes.length > 0) {
      editor.transaction({ changes });
    }
    return true;
  }
}
