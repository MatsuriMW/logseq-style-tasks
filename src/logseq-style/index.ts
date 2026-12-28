import { Editor } from 'obsidian';
import type TodoTracker from '../main';
import { CycleGroupCommands } from './cycle-groups';
import { keywordIconsExtension } from './keyword-icons';
import { LogseqPresentationController } from './presentation';
import { priorityShorthandExtension, togglePriorityAxis } from './priority';
import { setProgressFractions } from './progress-fraction';
import { TaskSounds } from './sounds';
import { setTodosParentBlock } from './todos-parent';

interface AppliedSnapshot {
  keywordIcons: boolean;
  keywordTooltip: boolean;
  todosParentBlock: boolean;
  taskSounds: boolean;
  taskListGroupByStatus: boolean;
}

/**
 * Entry point for the features added by the Logseq Style Tasks fork, so the
 * upstream lifecycle only needs three calls: register on load, apply on save,
 * destroy on unload.
 */
export class LogseqStyle {
  private cycleGroups: CycleGroupCommands;
  private sounds: TaskSounds;
  private presentation: LogseqPresentationController;
  private lastApplied: AppliedSnapshot | null = null;

  constructor(private plugin: TodoTracker) {
    this.cycleGroups = new CycleGroupCommands(plugin);
    this.sounds = new TaskSounds(plugin);
    this.presentation = new LogseqPresentationController(plugin);
  }

  register(): void {
    const plugin = this.plugin;
    this.presentation.register();
    this.applySettings();

    plugin.registerEditorExtension([
      priorityShorthandExtension(() =>
        plugin.settings.priorityShorthand
          ? {
              keywords: plugin.keywordManager.getAllKeywords(),
              uppercase: plugin.settings.uppercaseKeywords,
            }
          : null,
      ),
      keywordIconsExtension(() =>
        plugin.settings.keywordIcons
          ? {
              keywords: plugin.keywordManager.getAllKeywords(),
              groupOf: (k) => plugin.keywordManager.getGroup(k),
            }
          : null,
      ),
    ]);
    this.sounds.register();

    const toggle = (editor: Editor, axis: 0 | 1) =>
      togglePriorityAxis(
        editor,
        axis,
        plugin.keywordManager.getAllKeywords(),
        plugin.settings.uppercaseKeywords,
      );
    plugin.addCommand({
      id: 'toggle-important',
      name: 'Toggle important priority',
      icon: 'star',
      editorCallback: (editor) => toggle(editor, 0),
    });
    plugin.addCommand({
      id: 'toggle-urgent',
      name: 'Toggle urgent priority',
      icon: 'alarm-clock',
      editorCallback: (editor) => toggle(editor, 1),
    });
  }

  /** Called after settings change */
  applySettings(): void {
    const prev = this.lastApplied;
    const s = this.plugin.settings;

    setProgressFractions(s.progressFractions);
    setTodosParentBlock(s.todosParentBlock);
    this.cycleGroups.sync();
    this.presentation.sync();

    if (!s.taskSounds) {
      this.sounds.clearCache();
    }

    this.lastApplied = {
      keywordIcons: s.keywordIcons,
      keywordTooltip: s.keywordTooltip,
      todosParentBlock: s.todosParentBlock,
      taskSounds: s.taskSounds,
      taskListGroupByStatus: s.taskListGroupByStatus,
    };

    if (prev !== null) {
      if (
        prev.keywordIcons !== s.keywordIcons ||
        prev.keywordTooltip !== s.keywordTooltip
      ) {
        this.plugin.refreshVisibleEditorDecorations?.();
      }
      if (prev.keywordTooltip !== s.keywordTooltip) {
        this.plugin.refreshReaderViewFormatter?.();
      }
      if (prev.todosParentBlock !== s.todosParentBlock) {
        void this.plugin.scanVault?.();
      }
      if (prev.taskListGroupByStatus !== s.taskListGroupByStatus) {
        this.plugin.updateTaskListViewSettings?.();
      }
    }
  }

  destroy(): void {
    this.presentation.destroy();
    this.sounds.destroy();
    this.cycleGroups.destroy();
    this.lastApplied = null;
  }
}
