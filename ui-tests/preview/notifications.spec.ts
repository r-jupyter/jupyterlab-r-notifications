import { expect, test } from '@jupyterlab/galata';
import type { IJupyterLabPageFixture } from '@jupyterlab/galata';

import { ASK, QUESTION, idle, openNotebook, run, toast } from './notebook';

/**
 * examples/notifications.ipynb on the xeus-r kernel, with hera and
 * jupyter.notifications: what R's notifications look like in JupyterLab,
 * from end to end.
 */

test.use({ autoGoto: false });

/** Runs the cell that asks, and clicks one of its buttons. */
async function choose(page: IJupyterLabPageFixture, label: string) {
  await run(page, ASK);
  const asking = toast(page, QUESTION);
  await expect(asking).toBeVisible();
  await asking.getByRole('button', { name: label }).click();
  await expect(asking).toHaveCount(0);
}

/** The option the clicked action set, as R prints it. */
async function chosen(page: IJupyterLabPageFixture) {
  return (await run(page, 'getOption("analysis.data")')).locator(
    '.jp-OutputArea-output'
  );
}

test('the example notebook', async ({ page, tmpPath }) => {
  await openNotebook(page, tmpPath);

  // Notifications leave nothing in the notebook.
  const hello = await run(page, 'library(jupyter.notifications)');
  await expect(toast(page, 'Hello, JupyterLab!')).toBeVisible();
  await expect(hello.locator('.jp-OutputArea-output')).toHaveCount(0);

  await run(page, 'notify_info(');
  for (const text of [
    'Starting computation',
    'Computation complete',
    'Missing observations',
    'Computation failed'
  ]) {
    await expect(toast(page, text)).toBeVisible();
  }
  await run(page, 'notify("All tests pass"');
  await expect(toast(page, 'All tests pass')).toBeVisible();

  // While the cell runs.
  await run(page, 'for (i in 1:3)');
  await expect(toast(page, 'Step 3 of 3')).toBeVisible();

  // Progress, updated, then dismissed by R.
  await run(page, 'n <- notify_progress(');
  await expect(toast(page, 'Models fitted')).toBeVisible();
  await run(page, 'n$dismiss()');
  await expect(toast(page, 'Models fitted')).toHaveCount(0);

  // A click runs R's function, in the kernel.
  await choose(page, 'Full');
  await expect(await chosen(page)).toContainText('"full"');

  // Again, with a client that doesn't show notifications connected to the
  // kernel: it closes the notification's comm, for every client, as soon as
  // R opens it. The answer goes on a comm of the extension's own.
  await page.evaluate(async () => {
    const app = (window as any).jupyterapp;
    const kernel = app.shell.currentWidget.sessionContext.session.kernel;
    // A second connection handles comms only when asked: it then closes
    // those of targets it doesn't know, as a client without the extension.
    const other = app.serviceManager.kernels.connectTo({
      model: kernel.model,
      handleComms: true
    });
    (window as any).otherClient = other;
    await new Promise<void>(resolve => {
      if (other.connectionStatus === 'connected') {
        resolve();
      }
      other.connectionStatusChanged.connect((_: unknown, status: string) => {
        if (status === 'connected') {
          resolve();
        }
      });
    });
  });
  await choose(page, 'Sample');
  await expect(await chosen(page)).toContainText('"sample"');
  await page.evaluate(() => (window as any).otherClient.dispose());

  // A restart forgets the actions: their notification goes away. Cells
  // aren't run after the restart: in JupyterLab 4.7, the connection of a
  // restarted kernel sometimes stays "starting" in these tests.
  await run(page, ASK);
  await expect(toast(page, QUESTION)).toBeVisible();
  await idle(page);
  await page.evaluate(() => {
    void (window as any).jupyterapp.commands.execute('kernelmenu:restart');
  });
  await page
    .locator('.jp-Dialog .jp-mod-accept')
    .click({ timeout: 10000 })
    .catch(() => {
      // No dialog to confirm.
    });
  await expect(toast(page, QUESTION)).toHaveCount(0, { timeout: 30000 });
});
