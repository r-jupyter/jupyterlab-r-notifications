# jupyterlab-r-notifications

[![Github Actions Status](https://github.com/r-jupyter/jupyterlab-r-notifications/workflows/Build/badge.svg)](https://github.com/r-jupyter/jupyterlab-r-notifications/actions/workflows/build.yml)

> [!NOTE]
> Not released yet. It needs the next release of the
> [xeus-r](https://github.com/jupyter-xeus/xeus-r) kernel, 1.0.0, which is
> not out yet either.

A JupyterLab extension that shows notifications from R, with JupyterLab's own
notifications: toasts, and the notification centre in the status bar.

```r
jupyter.notifications::notify("Hello, JupyterLab!")
```

```r
n <- jupyter.notifications::notify_progress("Fitting models")
n$update(progress = 0.5)
n$update("Models fitted", type = "success")
n$dismiss()
```

```r
jupyter.notifications::notify_warning(
  "Which filter() would you like to use?",
  actions = list(
    "Prefer dplyr" = function() conflicted::conflicts_prefer(dplyr::filter),
    "Prefer stats" = function() conflicted::conflicts_prefer(stats::filter)
  )
)
```

The R package [jupyter.notifications](https://github.com/r-jupyter/jupyter.notifications)
sends them. They leave nothing in the notebook, and they show while the cell is
still running.

## How it works

R opens a comm to the target `r-jupyter.notifications` for each notification.
The protocol is documented with the R package, in
[PROTOCOL.md](https://github.com/r-jupyter/jupyter.notifications/blob/main/PROTOCOL.md):
the extension implements it, and other frontends can too.

- **No notification UI of its own:** the extension calls JupyterLab's
  `Notification` API. Notifications show as a toast for 5 seconds, errors
  and progress until they are dismissed or updated, and stay in the
  notification centre.
- **Progress:** a bar along the bottom of the toast, which JupyterLab
  doesn't draw itself. The message shows it too, as in
  `Fitting models (50%)`, for the notification centre and screen readers.
- **Emoji:** a notification's emoji shows before its message, larger, as
  in `notify("All tests pass", emoji = "🎉")`. JupyterLab has no place
  for an icon of one's own: the extension enlarges the first letter of the
  notification's toast, which it selects by the id JupyterLab gives the
  toast. If JupyterLab stops giving it, the emoji shows at the size of the
  text.
- **Actions:** a notification with actions shows a button for each, and
  stays until the user clicks one or dismisses it. The extension tells R
  which button was clicked, or that the notification was dismissed, on a
  comm of its own: R runs the code, the extension never does. When the
  kernel restarts or shuts down, the extension removes its notifications
  with actions.
- **Once per page:** each notification shows once, also with a notebook and a
  console on the same kernel. In a page, JupyterLab lets one connection per
  kernel receive comms.
- **Without the extension:** JupyterLab closes the comm, and the notification
  is not shown. R code runs the same.
- **Kernels can tell it is there:** with
  [jupyterlab-frontend-capabilities](https://github.com/r-jupyter/jupyterlab-frontend-capabilities),
  the extension tells kernels that the frontend shows notifications. When the
  frontends say what they support, and none shows them, jupyter.notifications
  prints the notification in the cell's output instead.
- **It knows nothing of R:** any kernel that speaks the protocol can send
  notifications.

## Try it: the preview

[examples/notifications.ipynb](examples/notifications.ipynb) is a tour of
notifications from R. The preview runs it on your computer, with what is
on this branch: the xeus-r kernel, built from source, the R packages hera
and jupyter.notifications, and this extension, all installed inside this
folder. It works on macOS (Apple silicon or Intel) and Linux (x86-64).

To try every r-jupyter package together, see
[r-jupyter/preview](https://github.com/r-jupyter/preview).

### 1. Install pixi

[pixi](https://pixi.sh) installs everything the preview needs: R,
JupyterLab, compilers and Node.js. If `pixi --version` doesn't print a
version:

```bash
curl -fsSL https://pixi.sh/install.sh | sh
```

or, with Homebrew, `brew install pixi`. Then open a new terminal, so that
`pixi` is on your `PATH`.

### 2. Get the extension

```bash
git clone https://github.com/r-jupyter/jupyterlab-r-notifications
cd jupyterlab-r-notifications
```

### 3. Run it

```bash
pixi run preview
```

The first time, this takes a few minutes, mostly building xeus-r. It:

1. installs R, JupyterLab and the build tools into `.pixi/`;
2. builds xeus-r and installs hera and jupyter.notifications, at the
   commits of [preview/pins.txt](preview/pins.txt);
3. builds the extension from this folder, and installs it;
4. starts JupyterLab, and opens the notebook in your browser.

The next times, only the extension is built again, so that the preview
shows your changes to it.

Run the cells one by one (<kbd>Shift</kbd>+<kbd>Enter</kbd>), and watch the
bottom right corner of the window:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/types-dark.png">
  <img alt="Notifications of each type, and two with an emoji, at the bottom right of a notebook" src="docs/types-light.png">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/progress-dark.png">
  <img alt="A notification showing the progress of the cell that runs: Fitting models (60%)" src="docs/progress-light.png">
</picture>

In the last section, a notification asks which data set to use: click a
button, and R runs its function.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/actions-dark.png">
  <img alt="A notification that asks which data set the analysis should use, with the buttons Sample and Full" src="docs/actions-light.png">
</picture>

### 4. Stop it

Press <kbd>Ctrl</kbd>+<kbd>C</kbd> twice in the terminal, or use **File >
Shut Down** in JupyterLab.

### Keep it apart

The preview uses its own Jupyter settings and kernels, in `.preview/`, and
its own R library, in `.pixi/`: it doesn't change your own R or Jupyter
setup. Delete both folders to start again from scratch.

### More

```bash
pixi run preview-test   # run the notebook with Playwright, as CI does
pixi run media          # take the screenshots above, in docs/
```

`MEDIA_DIR=path pixi run media` writes them elsewhere: the articles of
jupyter.notifications use them, in its `vignettes/articles/figures/`.

## Requirements

- JupyterLab >= 4.0.0
- The xeus-r kernel, 1.0.0 or later, and the R package jupyter.notifications.
- Optionally, jupyterlab-frontend-capabilities, to tell kernels that the
  frontend shows notifications.

## Install

Once it is released:

```bash
pip install jupyterlab-r-notifications
```

Until then, see the [Contributing Guide](CONTRIBUTING.md) to install it from
source.

## Contributing

If you would like to contribute to this extension, please refer to the
[Contributing Guide](CONTRIBUTING.md).
