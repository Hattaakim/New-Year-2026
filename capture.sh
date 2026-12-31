#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"

timed() {
  printf '[timing] %s\n' "$*" >&2
  /usr/bin/time -p "$@"
}

if ! timed test -n "${CAPTURE_URL:-}"; then
  echo 'CAPTURE_URL is required.' >&2
  exit 1
fi
if ! timed test -n "${CAPTURE_DIR:-}"; then
  echo 'CAPTURE_DIR is required.' >&2
  exit 1
fi

CAPTURE_DIR="$(timed realpath -m -- "$CAPTURE_DIR")"
case "$CAPTURE_DIR" in
  "$PROJECT_DIR"|"$PROJECT_DIR"/*)
    echo "CAPTURE_DIR must be outside the project directory: $CAPTURE_DIR" >&2
    exit 1
    ;;
esac

timed mkdir -p "$CAPTURE_DIR"

export CAPTURE_URL CAPTURE_DIR

timed node <<'NODE'
const { createRequire } = require('node:module');
const { existsSync, readFileSync, statSync } = require('node:fs');
const { join } = require('node:path');

const url = process.env.CAPTURE_URL;
const output = process.env.CAPTURE_DIR;

function failure(message, exitCode = 1) {
  const error = new Error(message);
  error.exitCode = exitCode;
  return error;
}

function transient(error, context) {
  const wrapped = new Error(`${context}: ${error && error.message ? error.message : String(error)}`);
  wrapped.exitCode = 75;
  wrapped.cause = error;
  return wrapped;
}

function temporaryStatus(status) {
  return !status || status === 408 || status === 429 || status >= 500;
}

(async () => {
  let parsed;
  try {
    parsed = new URL(url);
    if (!/^https?:$/.test(parsed.protocol)) throw new Error('URL must use http or https');
  } catch {
    throw failure(`Invalid CAPTURE_URL: ${url}`, 1);
  }

  const runtime = join(process.env.HOME || '', '.local/share/omgithub-playwright');
  let chromium;
  let config;
  try {
    const requireRuntime = createRequire(join(runtime, 'package.json'));
    ({ chromium } = requireRuntime('playwright'));
    const configName = process.platform === 'darwin' ? 'metal.json' : 'linux.json';
    config = JSON.parse(readFileSync(join(runtime, configName), 'utf8'));
    if (process.platform === 'linux' && !process.env.DISPLAY) {
      process.env.DISPLAY = ':' + readFileSync(join(runtime, 'display'), 'utf8').trim();
    }
  } catch (error) {
    throw failure(`Browser runtime is unavailable: ${error.message}`, 75);
  }

  let browser;
  try {
    const launchedAt = Date.now();
    try {
      browser = await chromium.launch({ ...(config.browser?.launchOptions || {}), timeout: 30000 });
    } catch (error) {
      throw transient(error, 'Browser launch failed');
    }
    console.log(`[capture] browser launched in ${Date.now() - launchedAt}ms`);

    for (const [name, width, height] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
      const viewStartedAt = Date.now();
      const pageErrors = [];
      const failedResponses = [];
      let context;
      try {
        try {
          context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
        } catch (error) {
          throw transient(error, `Context creation failed (${name})`);
        }

        let page;
        try {
          page = await context.newPage();
        } catch (error) {
          throw transient(error, `Page creation failed (${name})`);
        }
        page.setDefaultTimeout(30000);
        page.on('pageerror', (error) => pageErrors.push(error.message || String(error)));
        page.on('response', (response) => {
          try {
            if (response.status() >= 400 && new URL(response.url()).origin === parsed.origin) {
              failedResponses.push(`HTTP ${response.status()}: ${response.url()}`);
            }
          } catch {
            // Abaikan URL yang tidak dapat diparse dari event response.
          }
        });

        let response;
        try {
          response = await page.goto(url, { waitUntil: 'load', timeout: 45000 });
        } catch (error) {
          throw transient(error, `Navigation failed (${name})`);
        }
        if (!response) throw failure(`No HTTP response for ${name}`, 75);
        if (!response.ok()) {
          const status = response.status();
          throw failure(`HTTP ${status} loading preview (${name})`, temporaryStatus(status) ? 75 : 1);
        }

        const renderedAt = Date.now();
        try {
          await page.locator('body').waitFor({ state: 'visible', timeout: 30000 });
          await page.waitForFunction(() => {
            if (document.readyState !== 'complete') return false;
            if (document.fonts && document.fonts.status !== 'loaded') return false;
            const heading = document.querySelector('h1');
            return Boolean(heading && heading.textContent.trim().length > 0)
              && document.body.innerText.trim().length > 20;
          }, undefined, { timeout: 30000 });
        } catch (error) {
          throw failure(`Rendered content did not become ready (${name}): ${error.message}`, 1);
        }
        await page.waitForTimeout(1200);
        console.log(`[capture] ${name} rendered in ${Date.now() - renderedAt}ms`);

        if (pageErrors.length) {
          throw failure(`Page JavaScript error(s) (${name}): ${pageErrors.join('; ')}`, 1);
        }
        if (failedResponses.length) {
          throw failure(`Failed resource(s) (${name}): ${failedResponses.join('; ')}`, 1);
        }

        const layout = await page.evaluate(() => {
          const main = document.querySelector('main');
          const rect = main ? main.getBoundingClientRect() : null;
          return {
            textLength: document.body.innerText.trim().length,
            hasVisibleMain: Boolean(rect && rect.width > 0 && rect.height > 0),
            title: document.title,
          };
        });
        if (layout.textLength < 20 || !layout.hasVisibleMain) {
          throw failure(`Page does not contain rendered content (${name}): ${JSON.stringify(layout)}`, 1);
        }

        const target = join(output, `final-${name}.png`);
        try {
          await page.screenshot({ path: target, timeout: 30000 });
        } catch (error) {
          const isTemporary = error.name === 'TimeoutError' || !browser.isConnected();
          throw failure(`Screenshot failed (${name}): ${error.message}`, isTemporary ? 75 : 1);
        }
        if (!existsSync(target) || statSync(target).size < 1000) {
          throw failure(`Screenshot was not written correctly (${name}): ${target}`, 1);
        }
        console.log(`[capture] ${name} screenshot ${target} (${statSync(target).size} bytes, ${Date.now() - viewStartedAt}ms)`);
      } finally {
        if (context) {
          await context.close().catch((error) => {
            console.error(`[capture] context close failed (${name}): ${error.message}`);
          });
        }
      }
    }
  } catch (error) {
    console.error(`[capture] ERROR (exit ${error.exitCode || 1}): ${error.message || error}`);
    process.exitCode = error.exitCode || 1;
  } finally {
    if (browser) {
      const closeStartedAt = Date.now();
      try {
        await browser.close();
        console.log(`[capture] browser closed in ${Date.now() - closeStartedAt}ms`);
      } catch (error) {
        console.error(`[capture] browser close failed: ${error.message}`);
        if (!process.exitCode) process.exitCode = 75;
      }
    }
  }
})();
NODE
