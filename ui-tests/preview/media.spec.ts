import { expect, test } from '@jupyterlab/galata';
import type { IJupyterLabPageFixture } from '@jupyterlab/galata';
import * as fs from 'fs';
import * as path from 'path';

import {
  ASK,
  QUESTION,
  cellIndex,
  cell,
  openNotebook,
  run,
  start,
  toast
} from './notebook';

/**
 * Screenshots of examples/notifications.ipynb, in JupyterLab's light and
 * dark themes: `pixi run media`, not run by `pixi run preview-test`. They
 * are the README's, in docs/, and the figures of jupyter.notifications'
 * articles, with MEDIA_DIR set to its vignettes/articles/figures. Take them
 * again when the notebook, or how notifications look, changes.
 *
 * As jupyter.pkgdown::jupyterlab_screenshot() asks: at twice the pixel
 * density, the notebook only, with no cell active and the mouse away.
 */

const MEDIA_DIR = path.resolve(
  process.env.MEDIA_DIR ?? path.resolve(__dirname, '..', '..', 'docs')
);

const THEMES = {
  light: 'JupyterLab Light',
  dark: 'JupyterLab Dark'
};

test.use({
  autoGoto: false,
  viewport: { width: 1000, height: 620 },
  deviceScaleFactor: 2
});

/** No active cell: its highlight and toolbar hidden. */
const MEDIA_STYLE = `
  .jp-Notebook .jp-Cell .jp-Collapser {
    background: transparent !important;
  }
  .jp-Notebook .jp-Cell.jp-mod-selected,
  .jp-Notebook .jp-Cell.jp-mod-active {
    background: transparent !important;
  }
  .jp-cell-toolbar { display: none !important; }
`;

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

/** Switches JupyterLab's theme, and waits for it. */
async function setTheme(page: IJupyterLabPageFixture, theme: string) {
  await page.evaluate(
    name =>
      (window as any).jupyterapp.commands.execute('apputils:change-theme', {
        theme: name
      }),
    theme
  );
  // Playwright takes the body for hidden: it has no size of its own.
  await page.waitForSelector(`body[data-jp-theme-name="${theme}"]`, {
    state: 'attached'
  });
  await page.waitForTimeout(500);
}

for (const [mode, theme] of Object.entries(THEMES)) {
  test(`@media the example notebook, ${mode}`, async ({ page, tmpPath }) => {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });

    /** The notebook, with the toasts at its bottom right. */
    const screenshot = async (name: string) => {
      await page.mouse.move(0, 0);
      // Toasts slide in.
      await page.waitForTimeout(800);
      const box = await page
        .locator('.jp-NotebookPanel:not(.lm-mod-hidden)')
        .boundingBox();
      if (box === null) {
        throw new Error('No notebook to take');
      }
      const viewport = page.viewportSize()!;
      await page.screenshot({
        path: path.join(MEDIA_DIR, `${name}-${mode}.png`),
        // To the right edge of the window, where the toasts are.
        clip: { ...box, width: viewport.width - box.x }
      });
    };

    await openNotebook(page, tmpPath);
    // The theme is a user setting: each test sets its own.
    await setTheme(page, theme);
    await page.addStyleTag({ content: MEDIA_STYLE });
    // More room for the notebook.
    await page.evaluate(() =>
      (window as any).jupyterapp.commands.execute(
        'application:toggle-left-area'
      )
    );
    await run(page, 'library(jupyter.notifications)');
    await clearToasts(page);

    // The types, and an emoji.
    await scrollTo(page, '## Types');
    await run(page, 'notify_info(');
    await run(page, 'notify("All tests pass"');
    await expect(toast(page, 'Deployed')).toBeVisible();
    await screenshot('types');
    await clearToasts(page);

    // Progress, while the cell runs.
    await scrollTo(page, '## Progress');
    const progress = await start(page, 'n <- notify_progress(');
    await expect(toast(page, 'Fitting models')).toBeVisible();
    await page.waitForTimeout(2500);
    await screenshot('progress');
    await expect(progress.locator('.jp-InputPrompt')).toHaveText(/^\[\d+\]:$/, {
      timeout: 60000
    });
    await run(page, 'n$dismiss()');
    await clearToasts(page);

    // A notification that asks, and what the click did in R.
    await scrollTo(page, '## Asking the user to choose');
    await run(page, ASK);
    await expect(toast(page, QUESTION)).toBeVisible();
    await screenshot('actions');
    await toast(page, QUESTION).getByRole('button', { name: 'Full' }).click();
    await expect(toast(page, QUESTION)).toHaveCount(0);
    await expect(
      (await run(page, 'getOption("analysis.data")')).locator(
        '.jp-OutputArea-output'
      )
    ).toContainText('"full"');
    await screenshot('actions-chosen');
  });
}
