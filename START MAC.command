#!/bin/bash
cd -- "$(dirname -- "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo 'Install Node.js LTS (20 or newer) from https://nodejs.org/ then reopen this launcher.'
  read -r -p 'Press Return to close. '
  exit 1
fi
exec node server.mjs "$@"
