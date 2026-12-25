# GhostQA Cloudflare edition

The GitHub-connected Cloudflare Pages project builds `frontend` and deploys `dist` plus its API Pages Function. The API runs in the Cloudflare Workers runtime using D1 (`GHOSTQA_DB`). No Flask server, VPS, API origin or PostgreSQL is required for this edition.

## Features

- User accounts, password hashing (PBKDF2), hashed session storage, same-origin CSRF checks and per-owner authorization.
- Persistent projects and scan history.
- Bounded public HTTPS HTML audits using HTMLRewriter, same-origin link discovery, SEO metadata and discovery-file inspection. A quick scan audits one page; a deep scan audits up to five.
- JSON and HTML export, rescans, robots.txt and llms.txt draft generation.
- Public source-HTML audit only. The separate ghostqa-render Worker renders on-demand desktop screenshots through Browser Run. It allows only same-origin GET requests via request interception. JPEGs are owner-scoped, capped at 10 MB per owner, inaccessible at four days and purged by a five-minute cron. HTML checks do not execute JavaScript. Browser lab performance, authenticated journeys, external AI keys and PDF exports are unavailable. No quality score is fabricated.

## Configuration

The project's `frontend/wrangler.toml` binds the provisioned `ghostqa-production` D1 database. The initial schema is created idempotently by the Worker. Deploy main via GitHub automatic deployments. For a different Cloudflare account, create a new D1 database and replace the binding ID before deployment. Do not share production D1 with untrusted preview deployments.

The original Flask backend remains in the repository for browser-based QA. A complete native migration needs a separate Browser Run Worker with an isolated browser, verified target ownership/egress policy, durable queues, artifact storage, and a real browser test suite. Do not represent HTML inspection as rendered QA.

## Tests and release gate

`cd frontend && node --test edge/test.mjs && npm ci && npm run build`

Check /api/v1/health, a fresh test account, a permission-confirmed public site scan, the SEO report, and logout. The local unit tests use SQLite as a D1 interface substitute; live tests are mandatory. Set account-level anti-abuse rules, email verification, password reset and monitoring before accepting paying customers. Public scans are quota-limited and reject IP literals, private DNS answers and cross-origin redirects. DNS checks do not guarantee protection against rebinding; use a verified-host and isolated egress design for higher-risk use.
