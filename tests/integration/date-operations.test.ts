import { test, expect } from '@playwright/test';
import { getPage } from './helpers/session';
import { resetVaultState } from './helpers/test-reset';
import {
  openTodoseqPanel,
  waitForTaskListVisible,
  runCommandById,
} from './helpers/assertions';
import {
  openFileInEditor,
  readEditorContent,
  readVaultFile,
} from './helpers/editor-utils';
import { Page } from 'playwright';

function localTodayString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

async function createAndOpenNote(
  page: Page,
  filename: string,
  content: string,
): Promise<void> {
  await page.evaluate(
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
        state: { file: file.path, mode: 'source' },
        active: true,
      });
    },
    { path: filename, body: content },
  );
  await page.waitForSelector('.workspace-leaf.mod-active .cm-editor', {
    timeout: 10_000,
  });
  await page.waitForTimeout(400);
}

async function setEditorCursor(
  page: Page,
  line: number,
  ch: number,
): Promise<void> {
  await page.evaluate(
    ({ l, c }) => {
      const app = (window as any).app;
      const editor = app.workspace.activeLeaf?.view?.editor;
      if (!editor) throw new Error('No active editor');
      editor.focus();
      editor.setCursor({ line: l, ch: c });
    },
    { l: line, c: ch },
  );
  await page.waitForTimeout(150);
}

async function getEditorSelection(page: Page): Promise<string> {
  return page.evaluate(() => {
    const app = (window as any).app;
    return app.workspace.activeLeaf?.view?.editor?.getSelection?.() ?? '';
  });
}

async function flushActiveEditor(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const app = (window as any).app;
    const view = app.workspace.activeLeaf?.view;
    await view?.save?.();
  });
  await page.waitForFunction(
    async () => {
      const app = (window as any).app;
      const view = app.workspace.activeLeaf?.view;
      if (!view?.file || !view?.editor) return true;
      const disk = await app.vault.read(view.file);
      return disk === view.editor.getValue();
    },
    undefined,
    { timeout: 5_000 },
  );
}

let page: Page;

test.beforeAll(async () => {
  page = await getPage();
});

test.describe('Date operations', () => {
  test.beforeEach(async () => {
    await resetVaultState(page);
  });

  test('set scheduled date to Today via context menu', async () => {
    // Open task list, find task, open context menu, click Today scheduled
    await openTodoseqPanel(page);
    await waitForTaskListVisible(page);

    const taskItem = page.locator('.todoseq-task-item', {
      hasText: 'Buy groceries',
    });
    await expect(taskItem).toBeVisible({ timeout: 10_000 });
    await taskItem.click({ button: 'right' });

    const contextMenu = page.locator('.todoseq-task-context-menu');
    await expect(contextMenu).toBeVisible({ timeout: 5_000 });

    // Click "Today" scheduled date button
    const todayBtn = contextMenu.locator(
      '.todoseq-context-menu-icon-btn[aria-label^="Today"]',
    );
    await expect(todayBtn).toBeVisible();
    await todayBtn.click();

    // Wait for the file write to complete.
    await page.waitForTimeout(1000);

    // Verify file content now has a SCHEDULED line for today.
    const content = await readVaultFile(page, 'inbox');
    expect(content).toContain('Buy groceries');
    expect(content).toMatch(/SCHEDULED: <\d{4}-\d{2}-\d{2}/);
  });

  test('remove scheduled date via context menu No date', async () => {
    // First set a scheduled date on a task via the editor command.
    await openFileInEditor(page, 'inbox');

    let content = await readEditorContent(page);
    expect(content).toContain('Review PR #123');

    // Place cursor on "Review PR #123" and add scheduled date via command
    const taskText = page
      .locator('.workspace-leaf.mod-active .cm-editor')
      .getByText('Review PR #123');
    await taskText.click();
    await runCommandById(page, 'todoseq:add-scheduled-date');
    await page.waitForTimeout(1000);

    content = await readEditorContent(page);
    expect(content).toMatch(/SCHEDULED: <\d{4}-\d{2}-\d{2}/);
    await flushActiveEditor(page);

    // Now open the task list and remove the date via context menu.
    await openTodoseqPanel(page);
    await waitForTaskListVisible(page);

    const taskItem = page.locator('.todoseq-task-item', {
      hasText: 'Review PR #123',
    });
    await expect(taskItem).toBeVisible({ timeout: 10_000 });
    await expect(taskItem).toContainText('Scheduled:', { timeout: 5_000 });
    await taskItem.click({ button: 'right' });

    const contextMenu = page.locator('.todoseq-task-context-menu');
    await expect(contextMenu).toBeVisible({ timeout: 5_000 });

    const noDateBtn = contextMenu.locator(
      '.todoseq-context-menu-icon-btn[aria-label^="No date"]',
    );
    await expect(noDateBtn).toBeVisible();
    await noDateBtn.click();
    await page.waitForTimeout(1000);

    // Re-open the file and verify SCHEDULED line is gone
    await openFileInEditor(page, 'inbox');
    await expect
      .poll(() => readEditorContent(page), { timeout: 5_000 })
      .not.toMatch(/SCHEDULED: <\d{4}-\d{2}-\d{2}/);
  });

  test('chains add-scheduled-date and add-deadline-date on a standard task', async () => {
    const today = localTodayString();
    await createAndOpenNote(page, 'date-chain.md', '- TODO Ship release');
    await setEditorCursor(page, 0, 5);

    await runCommandById(page, 'todoseq:add-scheduled-date');
    await page.waitForTimeout(400);

    expect(await readEditorContent(page)).toBe(
      `- TODO Ship release\n  SCHEDULED: <${today}>`,
    );
    expect(await getEditorSelection(page)).toBe(today);

    // Cursor is now on the SCHEDULED line; immediately add DEADLINE.
    await runCommandById(page, 'todoseq:add-deadline-date');
    await page.waitForTimeout(400);

    expect(await readEditorContent(page)).toBe(
      `- TODO Ship release\n  SCHEDULED: <${today}>\n  DEADLINE: <${today}>`,
    );
    expect(await getEditorSelection(page)).toBe(today);
  });

  test('adds scheduled and deadline dates to a todos: child task', async () => {
    const today = localTodayString();
    await createAndOpenNote(
      page,
      'date-todos-child.md',
      '- todos:\n  - Plan sprint',
    );
    await setEditorCursor(page, 1, 6);

    await runCommandById(page, 'todoseq:add-scheduled-date');
    await page.waitForTimeout(400);
    await runCommandById(page, 'todoseq:add-deadline-date');
    await page.waitForTimeout(400);

    expect(await readEditorContent(page)).toBe(
      `- todos:\n  - Plan sprint\n    SCHEDULED: <${today}>\n    DEADLINE: <${today}>`,
    );

    await flushActiveEditor(page);
    await runCommandById(page, 'todoseq:rescan-vault');
    await page.waitForTimeout(600);
    await openTodoseqPanel(page);
    await waitForTaskListVisible(page);

    const taskItem = page.locator('.todoseq-task-item', {
      hasText: 'Plan sprint',
    });
    await expect(taskItem).toBeVisible({ timeout: 10_000 });
    await expect(taskItem).toContainText('Scheduled:');
    await expect(taskItem).toContainText('Deadline:');
  });

  test('supports bare keyword line and bare heading task', async () => {
    const today = localTodayString();
    await createAndOpenNote(page, 'date-bare.md', '- TODO\n\n# TODO');

    await setEditorCursor(page, 0, 6);
    await runCommandById(page, 'todoseq:add-scheduled-date');
    await page.waitForTimeout(400);

    expect(await readEditorContent(page)).toBe(
      `- TODO \n  SCHEDULED: <${today}>\n\n# TODO`,
    );

    await setEditorCursor(page, 3, 6);
    await runCommandById(page, 'todoseq:add-scheduled-date');
    await page.waitForTimeout(400);

    expect(await readEditorContent(page)).toBe(
      `- TODO \n  SCHEDULED: <${today}>\n\n# TODO\nSCHEDULED: <${today}>`,
    );
  });

  test('opens deadline date picker when cursor is on SCHEDULED line', async () => {
    const today = localTodayString();
    await createAndOpenNote(
      page,
      'date-picker-metadata.md',
      `- TODO Review design\n  SCHEDULED: <${today}>`,
    );
    await setEditorCursor(page, 1, 6);

    await runCommandById(page, 'todoseq:open-deadline-date-picker');

    const picker = page.locator('.todoseq-date-picker');
    await expect(picker).toBeVisible({ timeout: 5_000 });
  });
});
