import { expect, test } from '@jupyterlab/galata';
import type { IJupyterLabPageFixture } from '@jupyterlab/galata';
import * as fs from 'fs';
import * as path from 'path';

import {
  ASK,
  QUESTION,
  cell,
  cellIndex,
  openNotebook,
  run,
  start,
  toast
} from './notebook';

/**
 * The README's screenshots, in docs/, from examples/notifications.ipynb:
 * `pixi run media`, not run by `pixi run preview-test`. Take them again when
 * the notebook, or how notifications look, changes.
 */

const DOCS = path.resolve(__dirname, '..', '..', 'docs');

test.use({ autoGoto: false, viewport: { width: 1280, height: 760 } });

/** Closes the toasts shown, so that a picture shows only its own. */
async function clearToasts(page: IJupyterLabPageFixture) {
  // Without an id, JupyterLab dismisses every notification.
  await page.evaluate(() =>
    (window as any).jupyterapp.commands.execute('apputils:dismiss-notification')
  );
  await expect(page.locator('.Toastify__toast')).toHaveCount(0, {
    timeout: 10000
  });
}

/** Shows the cell that starts with this text at the top of the notebook. */
async function scrollTo(page: IJupyterLabPageFixture, text: string) {
  const index = await cellIndex(page, text);
  await page.notebook.selectCells(index);
  await cell(page, index).evaluate(node =>
    node.scrollIntoView({ block: 'start' })
  );
  await page.waitForTimeout(300);
}

async function screenshot(page: IJupyterLabPageFixture, name: string) {
  // Toasts slide in.
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(DOCS, name) });
}

test('@media the example notebook', async ({ page, tmpPath }) => {
  fs.mkdirSync(DOCS, { recursive: true });
  await openNotebook(page, tmpPath);
  // More room for the notebook.
  await page.evaluate(() =>
    (window as any).jupyterapp.commands.execute('application:toggle-left-area')
  );
  await run(page, 'library(jupyter.notifications)');
  await clearToasts(page);

  // The types, and an emoji.
  await scrollTo(page, '## Types');
  await run(page, 'notify_info(');
  await run(page, 'notify("All tests pass"');
  await expect(toast(page, 'Deployed')).toBeVisible();
  await screenshot(page, 'types.png');
  await clearToasts(page);

  // Progress, while the cell runs.
  await scrollTo(page, '## Progress');
  const progress = await start(page, 'n <- notify_progress(');
  await expect(toast(page, 'Fitting models')).toBeVisible();
  await page.waitForTimeout(2500);
  await screenshot(page, 'progress.png');
  await expect(progress.locator('.jp-InputPrompt')).toHaveText(/^\[\d+\]:$/, {
    timeout: 60000
  });
  await run(page, 'n$dismiss()');
  await clearToasts(page);

  // A notification that asks.
  await scrollTo(page, '## Asking the user to choose');
  await run(page, ASK);
  await expect(toast(page, QUESTION)).toBeVisible();
  await screenshot(page, 'actions.png');
  await toast(page, QUESTION).getByRole('button', { name: 'Full' }).click();
  await expect(
    (await run(page, 'getOption("analysis.data")')).locator(
      '.jp-OutputArea-output'
    )
  ).toContainText('"full"');
  await screenshot(page, 'actions-chosen.png');
});
