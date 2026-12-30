import { test, expect } from '@playwright/test';
import { Page } from 'playwright';
import { getPage } from './helpers/session';
import { resetVaultState } from './helpers/test-reset';
import { PLUGIN_ID } from './helpers/harness';
import { openTodoseqPanel, runCommandById } from './helpers/assertions';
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
  await targetPage.waitForTimeout(350);
}

test.describe('Logseq Style Tasks workflows', () => {
  test.beforeEach(async () => {
    await resetVaultState(page);
  });

  test('renders status count strip, filters single status, and collapses sticky status sections', async () => {
    await openNoteInLivePreview(
      page,
      'status-sections-demo.md',
      ['- TODO Alpha task', '- DOING Beta task', '- DONE Gamma task'].join(
        '\n',
      ),
    );
    await page.evaluate(async (pluginId) => {
      const plugin = (window as any).app?.plugins?.plugins?.[pluginId];
      if (!plugin) throw new Error('Plugin not loaded');
      plugin.settings.taskListGroupByStatus = true;
      plugin.logseqStyle?.applySettings?.();
      await plugin.vaultScanner?.scanVault?.();
    }, PLUGIN_ID);

    await openTodoseqPanel(page);
    await page.waitForSelector('.tsq-status-strip button[data-status="ALL"]', {
      timeout: 10_000,
    });

    const todoPill = page.locator(
      '.tsq-status-strip button[data-status="TODO"]',
    );
    const doingPill = page.locator(
      '.tsq-status-strip button[data-status="DOING"]',
    );
    await expect(todoPill).toBeVisible();
    await expect(doingPill).toBeVisible();

    // Focus single status via pill click
    await todoPill.click();
    await page.waitForTimeout(250);
    await expect(todoPill).toHaveAttribute('aria-selected', 'true');
    const visibleTodo = await page.locator('.todoseq-task-item').count();
    expect(visibleTodo).toBeGreaterThanOrEqual(1);
    const allTexts = await page
      .locator('.todoseq-task-item .todoseq-task-keyword, .todoseq-task-item')
      .allTextContents();
    expect(allTexts.every((text) => text.includes('TODO'))).toBe(true);

    // Return to All view and toggle collapsing the DOING section
    await page.locator('.tsq-status-strip button[data-status="ALL"]').click();
    await page.waitForTimeout(250);

    const doingHeader = page.locator(
      '.tsq-status-section[data-task-keyword="DOING"] .tsq-status-section-header',
    );
    await expect(doingHeader).toHaveAttribute('aria-expanded', 'true');
    await doingHeader.click();
    await page.waitForTimeout(200);
    await expect(doingHeader).toHaveAttribute('aria-expanded', 'false');
    await doingHeader.click();
    await page.waitForTimeout(200);
    await expect(doingHeader).toHaveAttribute('aria-expanded', 'true');
  });

  test('cycles priority and custom tag group while preserving trailing block anchor', async () => {
    await page.evaluate((pluginId) => {
      const plugin = (window as any).app?.plugins?.plugins?.[pluginId];
      if (!plugin) throw new Error('Plugin not loaded');
      plugin.settings.tagCycleGroups = [
        { id: 'prio-tags', name: 'Priority tags', tags: ['#p1', '#p2'] },
      ];
      plugin.logseqStyle?.applySettings?.();
    }, PLUGIN_ID);

    await openNoteInLivePreview(
      page,
      'cycle-commands-demo.md',
      '- TODO Ship release ^todoseq-anchor1',
    );
    await page.evaluate(() => {
      const editor = (window as any).app.workspace.activeLeaf?.view?.editor;
      editor?.focus();
      editor?.setCursor({ line: 0, ch: 2 });
    });
    await page.waitForTimeout(150);

    await runCommandById(page, `${PLUGIN_ID}:cycle-priority`);
    await page.waitForTimeout(150);
    expect(await readEditorContent(page)).toBe(
      '- TODO [#A] Ship release ^todoseq-anchor1',
    );

    await runCommandById(page, `${PLUGIN_ID}:tag-cycle-group-prio-tags`);
    await page.waitForTimeout(150);
    expect(await readEditorContent(page)).toBe(
      '- TODO [#A] Ship release #p1 ^todoseq-anchor1',
    );

    await runCommandById(page, `${PLUGIN_ID}:tag-cycle-group-prio-tags`);
    await page.waitForTimeout(150);
    expect(await readEditorContent(page)).toBe(
      '- TODO [#A] Ship release #p2 ^todoseq-anchor1',
    );

    await runCommandById(page, `${PLUGIN_ID}:tag-cycle-group-prio-tags`);
    await page.waitForTimeout(150);
    expect(await readEditorContent(page)).toBe(
      '- TODO [#A] Ship release ^todoseq-anchor1',
    );
  });

  test('cycles all task states via cycle-all-task-states command', async () => {
    await openNoteInLivePreview(
      page,
      'cycle-all-states-demo.md',
      '- TODO Check workflow',
    );
    await page.evaluate(() => {
      const editor = (window as any).app.workspace.activeLeaf?.view?.editor;
      editor?.focus();
      editor?.setCursor({ line: 0, ch: 2 });
    });
    await page.waitForTimeout(150);

    const before = await readEditorContent(page);
    await runCommandById(page, `${PLUGIN_ID}:cycle-all-task-states`);
    await page.waitForTimeout(200);
    const after = await readEditorContent(page);
    expect(after).not.toBe(before);
    expect(after).toContain('Check workflow');
  });
});
