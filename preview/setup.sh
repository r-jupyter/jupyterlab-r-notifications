#!/usr/bin/env bash
# Installs the extension from this checkout into the preview environment.
# xeus-r and the R packages come from conda-forge (pixi.toml).
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

: "${CONDA_PREFIX:?Run it through pixi: pixi run preview-setup}"
stamps="$CONDA_PREFIX/share/jupyterlab-r-notifications-preview"
mkdir -p "$stamps"

step() { printf '\n\033[1m== %s\033[0m\n' "$*"; }

# In development mode: built each time, so that the preview shows the
# working tree.
step "jupyterlab-r-notifications, from $root"
cd "$root"
jlpm install
jlpm build
if [[ ! -f "$stamps/jupyterlab-r-notifications" ]]; then
    python -m pip install --no-build-isolation --no-deps --quiet -e .
    touch "$stamps/jupyterlab-r-notifications"
fi
jupyter-builder develop . --overwrite

step "Ready: pixi run preview"
