# GhostQA: phase 4–14 implementation and remaining work

## Architecture audit
The repository contains a React/Vite/MUI workspace and two scan backends. Cloudflare Pages uses `frontend/edge/api.js` with D1, a bounded HTML crawler and optional browser-rendering service. The Flask backend uses PostgreSQL/SQLAlchemy, Playwright, a background worker and encrypted AI provider configuration. The APIs intentionally expose different capabilities. Do not combine their scores: Cloudflare measures applicable HTML checks; Flask reports a weighted browser quality score. LandingPage, Sculpture, studio.css and the existing brand theme were left untouched.

## Competitor feature research
Reviewed public documentation and pricing models; exact subscription amounts can change. GhostQA's opportunity is a lightweight, evidence-first consolidated workflow, not pretending to match every specialist.

| Product / reference | Strength and model | Gap or design implication |
|---|---|---|
| [Lighthouse](https://developer.chrome.com/docs/lighthouse/overview/) | Open-source lab performance/accessibility/SEO | Lab scores are not real-user metrics; add integration only when supported |
| [PageSpeed Insights](https://developers.google.com/speed/docs/insights/v5/about) | Public tool combining Lighthouse lab and available CrUX field data | Field data may be unavailable; keep HTTP response timing separate |
| [BrowserStack Automate](https://www.browserstack.com/docs/automate/playwright) | Commercial real-device/browser grid, CI execution | Avoid implying a resized Chromium session is real-device coverage |
| [Playwright](https://playwright.dev/docs/test-snapshots) | Open-source browser automation and screenshot baselines | Reproducible baselines need consistent OS/browser setup |
| [Checkly](https://www.checklyhq.com/pricing/) | Free tier and paid synthetic monitor plans | Scheduled production checks need durable queues and alert policies |
| [Screaming Frog](https://www.screamingfrog.co.uk/seo-spider/pricing/) | Desktop site crawl, free up to 500 URLs, paid advanced licensing | GhostQA's bounded cloud crawl is intentionally smaller |
| [GTmetrix / WebPageTest](https://gtmetrix.com/blog/gtmetrix-vs-webpagetest/) | Performance waterfall, filmstrip and configurable browser tests; free and paid usage | Do not infer waterfalls or Web Vitals from one HTTP measurement |
| [WAVE](https://wave.webaim.org/api/) | Rendered accessibility observations; credit-based API | Automated checks need manual WCAG verification |
| [Mozilla Observatory](https://developer.mozilla.org/en-US/observatory/docs/tests_and_scoring) | HTTP security configuration checks and grades | Header presence is not exploitability |
| [SecurityHeaders](https://securityheaders.com/) | Public header examination | Keep observations distinct from security certification |
| [OWASP ZAP](https://www.zaproxy.org/docs/desktop/addons/passive-scanner/) | Open-source passive/active security testing | Require stronger ownership verification and isolated environments before active tests |
| [Snyk](https://snyk.io/plans/) | Developer dependency and code security, tiered plans | Dependency analysis needs actual manifests/SBOM, not guessing from HTML |
| [Sitechecker](https://sitechecker.pro/) | SEO site audits and monitoring, commercial service | Crawl/indexability evidence and actionable repair briefs are more useful than unsupported ranking promises |

## Implemented in this increment
- Phase 4: responsive workspace overview, engine-aware scores, active scan polling, scan filters, project management links, recent results/preview and grouped navigation. Existing report visual inspector, comparison and project workflows remain.
- Phase 6: existing source accessibility/links/form/performance and Chromium diagnostics retained; adds redirect hop and duplicate sampled metadata observations.
- Phase 7: dedicated passive Security view, response header and source checks (CSP, framing, HSTS, MIME, referrer, CORS, mixed content, Secure cookie attributes, HTTPS). Observations and unverified checks are separate; cookie values and raw headers are not persisted.
- Phase 8: AI Studio portable prompts for both deployments, Cloudflare request-only BYOK for allowlisted OpenAI, Anthropic, Gemini, OpenRouter, Groq, DeepSeek, Together endpoints. User selects model, temperature, output tokens, tests connection and explicitly approves sending previewed data. No new credential DB or arbitrary URL. Flask existing AI settings remain available.
- Phase 9: social metadata / viewport / title and description heuristics, XML sitemap/meta tag/WebPage JSON-LD drafts generated from sampled successful indexable public URLs, route-specific static social metadata.
- Phase 10–11: existing D1 and Flask architecture kept; new API uses existing auth, CSRF, user rate limits, owner checks and allowlisted destinations/no redirects. Added bounded input/output for AI and explicit scan/capture deletes; existing screenshot expiry retained.
- Phase 12: CSV (formula escaped), Markdown, downloadable/copyable AI evidence prompts, existing HTML/JSON exports and Flask PDF intact. Cloudflare HTML can be printed to PDF by the user; no direct PDF engine introduced.
- Phase 13: existing contact pricing at business@superagento.in and theme unchanged.
- Phase 14: edge fixtures and production build, new regression tests wired into CI.

## Remaining before production signoff
- Deploy PR to staging and verify real Cloudflare Browser Rendering/D1 quotas, browser screenshots, responsive UX, provider connections with real user keys, and CSS on actual devices.
- Cloudflare crawler uses bounded public same-origin HTTPS, DNS screening and platform network restrictions; DNS precheck is not a fully pinned transport. Audit egress and implement a vetted DNS-pinning proxy before expanding untrusted target coverage. No intrusive probing, backend access-control testing, source secret hunting or vulnerability confirmation has been enabled.
- Cloudflare scans still use bounded waitUntil jobs, not a durable queue. For greater scale, add queue retries, durable status, R2 lifecycle, monitoring, backup/recovery and credential rotation after reviewing deployment limits and costs.
- Lighthouse/CrUX, complete external-link crawling, tablet/full-page cloud captures, waterfall, dependency scanning, complete WCAG, TLS grading, and owner-verified active testing are not implemented in the Cloudflare engine. Flask has wider browser features; parity needs infrastructure and regression tests.
- AI model-specific token/temperature options vary; provider errors are sanitized. Ollama/custom endpoint support stays with configured Flask deployment, not public edge. External provider billing and policy remain user responsibility.
- SEO checks use heuristics; generated files need human review and are not proof of indexing. No fabricated marketing data.
