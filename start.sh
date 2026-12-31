#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
PORT="${PORT:-3000}"
OPENCODE_WEB_DIR="${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}"
DEPLOYMENT_OUTPUT="$OPENCODE_WEB_DIR/deployment-output.json"
DEPS_STAMP="$OPENCODE_WEB_DIR/lumen-dependencies.sha256"
DIST_DIR="$PROJECT_DIR/dist"
BUILD_STAMP="$PROJECT_DIR/node_modules/.cache/lumen-build.sha256"

timed() {
  printf '[timing] %s\n' "$*" >&2
  /usr/bin/time -p "$@"
}

cd "$PROJECT_DIR"

timed mkdir -p "$OPENCODE_WEB_DIR"

# Install dependencies when node_modules is missing or package metadata changed.
deps_hash="$(timed node -e '
  const { createHash } = require("node:crypto");
  const { existsSync, readFileSync } = require("node:fs");
  const hash = createHash("sha256");
  for (const file of ["package.json", "package-lock.json"]) {
    hash.update(file);
    if (existsSync(file)) hash.update(readFileSync(file));
  }
  process.stdout.write(hash.digest("hex"));
')"
installed_deps_hash=""
if [[ -f "$DEPS_STAMP" ]]; then
  installed_deps_hash="$(timed cat "$DEPS_STAMP")"
fi

if [[ ! -x "$PROJECT_DIR/node_modules/.bin/vite" || "$deps_hash" != "$installed_deps_hash" ]]; then
  if [[ -f "$PROJECT_DIR/package-lock.json" ]]; then
    timed npm ci --no-audit --no-fund
  else
    timed npm install --no-audit --no-fund
  fi
  timed bash -c 'printf "%s" "$1" > "$2"' _ "$deps_hash" "$DEPS_STAMP"
fi

# Rebuild only when build inputs changed or the built entrypoint is missing.
input_hash="$(timed node -e '
  const { createHash } = require("node:crypto");
  const { existsSync, readdirSync, readFileSync, statSync } = require("node:fs");
  const { join } = require("node:path");
  const roots = [
    "index.html", "dashboard.html", "admin.html", "vite.config.js",
    "package.json", "package-lock.json", "src", "shared", "public", "music-assets",
  ];
  for (const name of readdirSync(".")) {
    if (/^\.env(?:\..+)?$/.test(name) && name !== ".env.example" && statSync(name).isFile()) roots.push(name);
  }
  const skip = new Set(["node_modules", "dist", ".git", ".omgithub", ".agents", ".agentsweb", "screenshots"]);
  const files = [];
  const walk = (path) => {
    const stat = statSync(path);
    if (stat.isDirectory()) {
      for (const name of readdirSync(path).sort()) {
        if (!skip.has(name)) walk(join(path, name));
      }
    } else if (stat.isFile()) {
      files.push(path);
    }
  };
  for (const root of roots) if (existsSync(root)) walk(root);
  const hash = createHash("sha256");
  for (const file of files.sort()) {
    hash.update(file);
    hash.update("\0");
    hash.update(readFileSync(file));
    hash.update("\0");
  }
  process.stdout.write(hash.digest("hex"));
')"
built_hash=""
if [[ -f "$BUILD_STAMP" ]]; then
  built_hash="$(timed cat "$BUILD_STAMP")"
fi

if [[ ! -f "$DIST_DIR/index.html" || "$input_hash" != "$built_hash" ]]; then
  timed npm run build
  timed mkdir -p "$(dirname "$BUILD_STAMP")"
  timed bash -c 'printf "%s" "$1" > "$2"' _ "$input_hash" "$BUILD_STAMP"
fi

timed test -f "$DIST_DIR/index.html"

# Publish the built static directory for the controller.
timed node -e '
  const { writeFileSync } = require("node:fs");
  const [output, project, directory] = process.argv.slice(1);
  writeFileSync(output, JSON.stringify({ project, directory }) + "\n");
' "$DEPLOYMENT_OUTPUT" "$PROJECT_DIR" "$DIST_DIR"

echo "[start] serving $DIST_DIR on 0.0.0.0:$PORT" >&2
exec /usr/bin/time -p node "$PROJECT_DIR/node_modules/vite/bin/vite.js" preview \
  --host 0.0.0.0 --port "$PORT" --strictPort --config "$PROJECT_DIR/vite.config.js"
