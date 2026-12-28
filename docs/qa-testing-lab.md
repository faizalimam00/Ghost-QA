# Cloudflare Testing Lab and monitoring
The authenticated workspace now includes a Testing Lab, separate from public source scans. It runs bounded read-only browser journeys through the private renderer binding, stores result evidence in D1, and supports daily HTTP monitoring from the existing Worker cron.

## Start
1. Add a project for a public HTTPS website you control.
2. In Testing Lab, generate a challenge. Publish the exact token, as a static plain-text file at `/.well-known/ghostqa-verification.txt` on the project's origin. Avoid redirects, and keep the file deployed while using these features.
3. Verify the website. Confirm authorization. Create a suite, select desktop or mobile, save, then run it. The renderer rechecks the challenge before the browser launches.
4. Review individual step results, timings, runtime counts, and coverage. A suite can pass, fail, be inconclusive, or encounter an execution error.
5. Enable a daily availability monitor (one URL per project). The next cron tick claims due monitors, with a daily interval, a limit of 3 active monitors per account and 50 service-wide, and retention of 30 observations. A check that cannot reverify ownership does not probe the monitored URL.

## Journey contracts
- 2–8 steps; first step must visit a same-origin public path; every click must be immediately followed by an assertion (visible, text, path, invalid).
- Supported steps: visit, click, visible, text, path, invalid, no-errors. The invalid check examines browser-native validation state without submitting the form. Clicks are restricted to permitted non-form controls and same-origin links.
- No arbitrary scripts, passwords, form submissions, cross-origin browser resources, unsafe HTTP methods or sensitive navigation paths. This is not a substitute for authenticated end-to-end testing or security certification. Some apps depend on third-party assets or write requests, so those tests can be inconclusive.
- Evidence includes step number/action/status/duration, generic outcome details, runtime counts, and stable visible selectors from the last permitted page. It never captures element values or logs request/console content.
- Tests stop at a failed/unchecked assertion; steps that were not run must not be interpreted as passed. An action click alone is not evidence of success.
- Journey runs are bounded to 6 per account and 24 globally per day; only one current run per project; recent history capped at 40. Cloudflare provider limits still apply.

## AI
On a completed journey, select OpenAI, OpenRouter or Groq and enter a model ID and API key. Explicitly consent to sending the selected result to that provider. The key is used for the current request only and is not persisted. Only provider-managed, fixed HTTPS API endpoints are called. Not every model supports this Chat Completions request format.
- Repair brief: analyzes the real journey evidence with untrusted-data instructions.
- Journey draft: sends the objective, prior steps and observed stable selectors, then validates provider output against the same journey rules and observed paths/selectors. The draft is loaded into the editor. A person must review, save and run it; it is not an autonomous execution loop.
Provider requests incur the user's provider usage costs. Alerts, authenticated workflows, production writes, database verification and real-time monitoring are not part of this release.

## Test
From frontend: `node --test edge/test.mjs edge/quality.test.mjs edge/upgrade.test.mjs edge/qa.test.mjs`.
Optional real Chromium fixture from repo root: install Playwright 1.62.1 and its Chromium browser, then `node --test renderer/journey.browser.test.mjs`. Use CHROMIUM_PATH to point at an existing Chromium executable. CI installs the browser and runs this fixture; it does not contact external test websites.
