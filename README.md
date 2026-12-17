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
- **Progress:** JupyterLab doesn't draw a notification's progress on its
  toast, so the message shows it, as in `Fitting models (50%)`.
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

## Try it

[examples/notifications.ipynb](examples/notifications.ipynb) is a tour. To
run it with R, on macOS or Linux, with [pixi](https://pixi.sh):

```bash
pixi run preview
```

The first time, this builds the xeus-r kernel, installs the R packages hera
and jupyter.notifications at the commits of
[preview/pins.txt](preview/pins.txt) and the extension from this checkout,
all inside `.pixi/`. Then it opens the notebook in JupyterLab.

![Notifications of each type, and with an emoji](docs/types.png)

![A notification showing the progress of the running cell](docs/progress.png)

![A notification that asks which data set to use, with a button for each answer](docs/actions.png)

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
