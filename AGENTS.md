# AGENTS.md

Instructions for coding agents and contributors.

## What this is

The JupyterLab extension `@r-jupyter/jupyterlab-notifications` (Python package
`jupyterlab_r_notifications`): it shows the notifications that the R package
[jupyter.notifications](https://github.com/r-jupyter/jupyter.notifications)
sends, with JupyterLab's own `Notification` API. Created from the JupyterLab
extension template (`.copier-answers.yml`).

- `src/protocol.ts`: the comm target and the parsing of its messages.
- `src/registry.ts`: notifications by kernel and R id, shown and updated once
  per page.
- `src/jupyterlab.ts`: how a notification of the protocol looks in
  JupyterLab (types, message, toast duration).
- `src/capabilities.ts`: tells kernels that the frontend shows notifications,
  through jupyterlab-frontend-capabilities' command, when it is installed.
- `src/index.ts`: the plugin; registers the comm target on the kernels of
  notebooks and consoles.

## Build and check

See `CONTRIBUTING.md`: `jlpm build`, `jlpm test` (Jest), `jlpm lint:check`,
and the Playwright tests in `ui-tests/`. Releases: `RELEASE.md`.

## Invariants

- The protocol is the contract with the R package, which is released
  separately. It is documented there, in
  [PROTOCOL.md](https://github.com/r-jupyter/jupyter.notifications/blob/main/PROTOCOL.md).
  A change that an older side would misunderstand gets a new version
  (`PROTOCOL_VERSIONS` in `src/protocol.ts`), and PROTOCOL.md changes first.
- No notification UI of its own: JupyterLab's `Notification` only.
- The extension knows nothing of R: no check of the kernel's language.
- The comm target callback must not throw: JupyterLab would close the comm.
