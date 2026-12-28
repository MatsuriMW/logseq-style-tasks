/**
 * Settings added by the Logseq Style Tasks fork. Kept in one place so the
 * upstream TODOseq settings file only needs to extend this interface.
 */

export interface CycleGroup {
  id: string; // stable id, used in the command id so hotkeys survive renames
  name: string;
  keywords: string[]; // cycled in order, wrapping from the last to the first
}

export interface TagCycleGroup {
  id: string; // stable id, used in the command id so hotkeys survive renames
  name: string;
  tags: string[]; // cycled as: none -> tag1 -> tag2 -> ... -> none
}

export interface LogseqStyleSettings {
  todosParentBlock: boolean; // children of a "- todos:" item count as TODO
  plainItemToggleAddsKeyword: boolean; // toggle on a plain list item adds the default keyword
  priorityShorthand: boolean; // "todoa" / "todo a" becomes "TODO [#A]" when the cursor leaves the line
  uppercaseKeywords: string[]; // keywords uppercased when typed in lower or mixed case
  progressFractions: boolean; // a standalone "2/3" is progress, not a date
  keywordIcons: boolean; // animated icon in front of each keyword in the editor
  completedTaskStrikethrough: boolean; // show strikethrough on completed and archived tasks
  taskListGroupByStatus: boolean; // group Task List rows into collapsible sticky status sections
  taskListCollapsedStatuses: string[]; // collapsed status section keys in the Task List
  compactTimestamps: boolean; // fold STARTED:/CLOSED: inline as compact code chips in Live Preview and Reading view
  compactTimestampFormat: string; // display token format, e.g. YYMMDD-HH:mm
  keywordTooltip: boolean; // "Task keyword: …" tooltip on keywords
  taskSounds: boolean; // short synthesized sound when a task changes state
  keywordClickAction: 'toggle' | 'note'; // what a click on a keyword in the editor does
  keywordNoteFolder: string; // folder for per-keyword notes
  keywordNoteTemplate: string; // body of a new keyword note, {{keyword}} is replaced
  cycleGroups: CycleGroup[];
  tagCycleGroups: TagCycleGroup[];
}

export const DEFAULT_KEYWORD_NOTE_TEMPLATE = [
  '```todoseq',
  'search: state:{{keyword}}',
  'title: {{keyword}}',
  '```',
  '',
].join('\n');

export const DefaultLogseqStyleSettings: LogseqStyleSettings = {
  todosParentBlock: true,
  plainItemToggleAddsKeyword: true,
  priorityShorthand: true,
  uppercaseKeywords: [],
  progressFractions: true,
  keywordIcons: true,
  completedTaskStrikethrough: false,
  taskListGroupByStatus: true,
  taskListCollapsedStatuses: [],
  compactTimestamps: false,
  compactTimestampFormat: 'YYMMDD-HH:mm',
  keywordTooltip: true,
  taskSounds: true,
  keywordClickAction: 'toggle',
  keywordNoteFolder: 'Keyword queries',
  keywordNoteTemplate: DEFAULT_KEYWORD_NOTE_TEMPLATE,
  cycleGroups: [],
  tagCycleGroups: [],
};
