import { test, expect } from '@playwright/test';
import { Page } from 'playwright';
import { getPage } from './helpers/session';
import { resetVaultState } from './helpers/test-reset';
import { PLUGIN_ID } from './helpers/harness';
import { readEditorContent } from './helpers/editor-utils';

let page: Page;

test.beforeAll(async () => {
  page = await getPage();
});

async function openNoteInLivePreview(
  targetPage: Page,
  filename: string,
  content: string,
): Promise<void> {
  await targetPage.evaluate(
    async ({ path, body }) => {
      const app = (window as any).app;
      const existing = app.vault.getAbstractFileByPath(path);
      if (existing) {
        await app.vault.modify(existing, body);
      } else {
        await app.vault.create(path, body);
      }
      const file = app.vault.getAbstractFileByPath(path);
      const leaf = app.workspace.getLeaf(false);
      await leaf.setViewState({
        type: 'markdown',
        state: { file: file.path, mode: 'source', source: false },
        active: true,
      });
    },
    { path: filename, body: content },
  );
  await targetPage.waitForSelector('.workspace-leaf.mod-active .cm-editor', {
    timeout: 10_000,
  });
  await targetPage.waitForTimeout(400);
}

test.describe('Task metadata Enter and compact timestamps', () => {
  test.beforeEach(async () => {
    await resetVaultState(page);
  });

  test('folds STARTED timestamp on plain keyword task in Live Preview', async () => {
    await page.evaluate((pluginId) => {
      const plugin = (window as any).app?.plugins?.plugins?.[pluginId];
      if (!plugin) throw new Error('Plugin not loaded');
      plugin.settings.compactTimestamps = true;
      plugin.settings.compactTimestampFormat = 'YYMMDD-HH:mm';
      plugin.logseqStyle?.applySettings?.();
    }, PLUGIN_ID);

    const content = [
      'DOING Plain task',
      'STARTED: [2026-12-29 Tue 16:00]',
      '',
      'Other line',
    ].join('\n');
    await openNoteInLivePreview(page, 'compact-plain-task.md', content);

    await page.evaluate(() => {
      const app = (window as any).app;
      const editor = app.workspace.activeLeaf?.view?.editor;
      editor?.focus();
      editor?.setCursor({ line: 3, ch: 0 });
    });
    await page.waitForTimeout(300);

    const chip = page.locator('.workspace-leaf.mod-active code.tsq-compact-ts');
    await expect(chip).toBeVisible({ timeout: 5_000 });
    await expect(chip).toHaveText('261229-16:00 →');
  });

  test('pressing Enter at end of nested task STARTED line continues as sibling bullet without indented code block', async () => {
    const content = [
      '- Parent',
      '  - DOING Nested task',
      '    STARTED: [2026-12-29 Tue 16:00]',
    ].join('\n');
    await openNoteInLivePreview(page, 'metadata-enter-nested.md', content);

    await page.evaluate(() => {
      const app = (window as any).app;
      const editor = app.workspace.activeLeaf?.view?.editor;
      if (!editor) throw new Error('No active editor');
      editor.focus();
      const lineText = editor.getLine(2);
      editor.setCursor({ line: 2, ch: lineText.length });
    });
    await page.waitForTimeout(200);

    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);

    expect(await readEditorContent(page)).toBe(`${content}\n  - `);
  });

  test('pressing Enter at end of nested task line with STARTED skips metadata and folds compact timestamp', async () => {
    await page.evaluate((pluginId) => {
      const plugin = (window as any).app?.plugins?.plugins?.[pluginId];
      if (!plugin) throw new Error('Plugin not loaded');
      plugin.settings.compactTimestamps = true;
      plugin.settings.compactTimestampFormat = 'YYMMDD-HH:mm';
      plugin.logseqStyle?.applySettings?.();
    }, PLUGIN_ID);

    const content = [
      '- Parent',
      '  - DOING Nested task',
      '    STARTED: [2026-12-29 Tue 16:00]',
    ].join('\n');
    await openNoteInLivePreview(page, 'task-line-enter-nested.md', content);

    await page.evaluate(() => {
      const app = (window as any).app;
      const editor = app.workspace.activeLeaf?.view?.editor;
      if (!editor) throw new Error('No active editor');
      editor.focus();
      const lineText = editor.getLine(1);
      editor.setCursor({ line: 1, ch: lineText.length });
    });
    await page.waitForTimeout(200);

    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);

    expect(await readEditorContent(page)).toBe(`${content}\n  - `);
    const chip = page.locator('.workspace-leaf.mod-active code.tsq-compact-ts');
    await expect(chip).toBeVisible({ timeout: 5_000 });
    await expect(chip).toHaveText('261229-16:00 →');
  });

  test('folds CLOSED timestamp on bullet task with bold inline time prefix', async () => {
    await page.evaluate((pluginId) => {
      const plugin = (window as any).app?.plugins?.plugins?.[pluginId];
      if (!plugin) throw new Error('Plugin not loaded');
      plugin.settings.compactTimestamps = true;
      plugin.settings.compactTimestampFormat = 'YYMMDD-HH:mm';
      plugin.logseqStyle?.applySettings?.();
    }, PLUGIN_ID);

    const content = [
      '- **10:30** DONE Timed task',
      '  CLOSED: [2026-12-29 Tue 10:45]',
      '',
      'Other line',
    ].join('\n');
    await openNoteInLivePreview(page, 'compact-bold-time-task.md', content);

    await page.evaluate(() => {
      const app = (window as any).app;
      const editor = app.workspace.activeLeaf?.view?.editor;
      editor?.focus();
      editor?.setCursor({ line: 3, ch: 0 });
    });
    await page.waitForTimeout(300);

    const chip = page.locator('.workspace-leaf.mod-active code.tsq-compact-ts');
    await expect(chip).toBeVisible({ timeout: 5_000 });
    await expect(chip).toHaveText('✓ 261229-10:45');
  });
});
