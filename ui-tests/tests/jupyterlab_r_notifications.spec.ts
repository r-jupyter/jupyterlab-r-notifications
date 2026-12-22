import { expect, test } from '@jupyterlab/galata';

/**
 * Don't load JupyterLab webpage before running the tests.
 * This is required to ensure we capture all log messages.
 */
test.use({ autoGoto: false });

test('should emit an activation console message', async ({ page }) => {
  const logs: string[] = [];

  page.on('console', message => {
    logs.push(message.text());
  });

  await page.goto();

  expect(
    logs.filter(
      s =>
        s ===
        'JupyterLab extension @r-jupyter/jupyterlab-notifications is activated!'
    )
  ).toHaveLength(1);
});

test.describe('actions', () => {
  test.use({ autoGoto: true });

  // A Python kernel plays R's part: it opens the comm of a notification
  // with actions, and keeps the answers that the frontend sends on comms of
  // its own.
  const open = [
    'from comm import create_comm, get_comm_manager',
    'answers = []',
    'get_comm_manager().register_target("r-jupyter.notifications.answer",',
    '    lambda comm, msg: answers.append(msg["content"]["data"]))',
    'c = create_comm(target_name="r-jupyter.notifications", data={',
    '    "version": 1, "id": "t-1", "message": "Which one?", "type": "warning",',
    '    "actions": [{"id": "1", "label": "First"}, {"id": "2", "label": "Second"}]})'
  ].join('\n');

  test('answers the kernel with the action clicked', async ({ page }) => {
    await page.notebook.createNew('actions.ipynb', {
      kernel: 'python3'
    });
    await page.notebook.setCell(0, 'code', open);
    await page.notebook.runCell(0);

    const toast = page
      .locator('.Toastify__toast')
      .filter({ hasText: 'Which one?' });
    await expect(toast).toBeVisible();
    await toast.getByRole('button', { name: 'Second' }).click();
    await expect(toast).toHaveCount(0);

    // Running the first cell added an empty one after it.
    await page.notebook.setCell(1, 'code', 'print(answers)');
    await page.notebook.runCell(1);
    await expect(
      page.locator('.jp-Notebook .jp-Cell').nth(1).locator('.jp-OutputArea')
    ).toHaveText(
      "[{'version': 1, 'notification': 't-1', 'method': 'action', 'action': '2'}]"
    );
  });

  test('removes the actions of a kernel that restarts', async ({ page }) => {
    await page.notebook.createNew('restart.ipynb', {
      kernel: 'python3'
    });
    await page.notebook.setCell(0, 'code', open);
    await page.notebook.runCell(0);

    const toast = page
      .locator('.Toastify__toast')
      .filter({ hasText: 'Which one?' });
    await expect(toast).toBeVisible();

    // Cells aren't run after the restart: in JupyterLab 4.7, the
    // connection of a restarted kernel sometimes stays "starting" in these
    // tests.
    await page
      .locator('#jp-main-statusbar')
      .getByText('Idle')
      .waitFor({ timeout: 60000 });
    await page.evaluate(() => {
      void (window as any).jupyterapp.commands.execute('kernelmenu:restart');
    });
    await page
      .locator('.jp-Dialog .jp-mod-accept')
      .click({ timeout: 10000 })
      .catch(() => {
        // No dialog to confirm.
      });
    await expect(toast).toHaveCount(0, { timeout: 30000 });
  });
});

test.describe('progress', () => {
  test.use({ autoGoto: true });

  // A Python kernel plays R's part again.
  const open = [
    'from comm import create_comm',
    'c = create_comm(target_name="r-jupyter.notifications", data={',
    '    "version": 1, "id": "p-1", "message": "Fitting",',
    '    "type": "in-progress", "progress": 0.25})'
  ].join('\n');

  test('is a bar on the toast, gone with the kernel', async ({ page }) => {
    await page.notebook.createNew('progress.ipynb', { kernel: 'python3' });
    await page.notebook.setCell(0, 'code', open);
    await page.notebook.runCell(0);

    const toast = page
      .locator('.Toastify__toast')
      .filter({ hasText: 'Fitting (25%)' });
    await expect(toast).toBeVisible();
    // scaleX(0.25), as a matrix.
    await expect
      .poll(() =>
        toast.evaluate(node => getComputedStyle(node, '::after').transform)
      )
      .toBe('matrix(0.25, 0, 0, 1, 0, 0)');

    // The kernel dies without a word: nothing would end the notification.
    await page.notebook.setCell(
      1,
      'code',
      'import os, signal; os.kill(os.getpid(), signal.SIGKILL)'
    );
    await page.notebook.selectCells(1);
    await page.keyboard.press('Control+Enter');
    await expect(toast).toHaveCount(0, { timeout: 20000 });
  });
});
