# Authored Rime & Run coverage

Install the root dependencies and the pinned report tooling with the respective
lockfiles, then run the existing report:

```sh
npm ci --ignore-scripts
npm ci --prefix .github/coverage --ignore-scripts
npm run --prefix .github/coverage coverage
```

To include real headless Chromium over loopback, run:

```sh
RIME_RUN_COVERAGE_BROWSER=1 CHROMIUM_EXECUTABLE=/path/to/chromium npm run --prefix .github/coverage coverage
```

Omit the Chromium path when Playwright's pinned browser is installed. The
browser report combines the original engine and UI tests with play, finish,
settings reload, pause, resize, and touch with storage denied. Original
source maps must match before the runtime counters can be joined. No
production file, workflow, or threshold changes.
