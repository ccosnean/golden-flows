#!/usr/bin/env bash
# Builds the command and puts it on the PATH of the steps that follow.
set -euo pipefail
cd "$(dirname "$0")/../../.."
root="$PWD"
pnpm="$(node -p 'require("./package.json").packageManager')"
export TURBO_TELEMETRY_DISABLED=1
npx --yes "$pnpm" install --frozen-lockfile --filter "@golden-flows/cli..."
npx --yes "$pnpm" --filter "@golden-flows/cli..." build
bin="$RUNNER_TEMP/golden-flows-bin"
mkdir -p "$bin"
printf '#!/usr/bin/env bash\nexec node %q "$@"\n' "$root/packages/cli/bin/golden-flows.js" > "$bin/golden-flows"
chmod +x "$bin/golden-flows"
echo "$bin" >> "$GITHUB_PATH"
"$bin/golden-flows" --version
