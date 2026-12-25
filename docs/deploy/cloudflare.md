# Cloudflare Pages and API Worker deployment

GhostQA's Vite frontend can run on Pages. The Pages Function under frontend/functions/api is a Cloudflare Worker that securely proxies same-origin API calls, including streaming scan events and session cookies, to a configured HTTPS API origin. It does not run Python or Chromium.

## Prerequisites

- Deploy the existing Flask API and separate Playwright worker on a Linux host with persistent screenshot storage and PostgreSQL. Use the systemd/nginx examples in this directory, install the Python requirements and Playwright Chromium, and run Alembic migrations.
- Use a TLS-enabled public API origin. Restrict internal network egress at the worker host; application-level SSRF validation alone cannot guarantee protection against DNS rebinding.
- Set FLASK_ENV=production, strong distinct SECRET_KEY/JWT_SECRET_KEY, valid ENCRYPTION_KEY, COOKIE_SECURE=true, ALLOW_LOCAL_TESTING=false, FRONTEND_ORIGIN to the Pages URL, and DATABASE_URL. Do not expose secrets in Git or Vite environment variables.
- Configure production rate limits at the edge and isolate scanner workers from other services. The current process-local rate limiter does not share limits across Gunicorn processes.
- Set GHOSTQA_API_ORIGIN as an environment variable in the Pages project to the backend's HTTPS origin (no path).

## Pages

Connect this GitHub repository to the intended Cloudflare account. Set root directory to frontend, build command to npm ci && npm run build, build output to dist. Deploy the review branch as a preview first. No root-level catch-all can replace the API Worker. Alternatively run from frontend:

```sh
npm ci
npm run build
npx wrangler login
npx wrangler pages project create ghostqa
npx wrangler pages deploy dist --project-name ghostqa
```

Choose the intended account when logging in. Do not deploy to another account. Configure the API origin in Pages Settings before testing.

## Release gate

- Open /, /docs and /api-reference on the preview URL; check mobile navigation.
- GET /api/v1/health must succeed; a missing backend intentionally returns HTTP 503.
- Register and sign in with a test account, create an authorized public scan, verify events and screenshots, review SEO evidence and export a report.
- Verify user isolation, authentication, scan cancellation, and regression comparison. Monitor queue latency and enforce quotas before exposing production to paying clients.

Cloudflare Workers cannot directly host the existing Flask + subprocess-based Playwright architecture. A fully Cloudflare-native scanner would require a separate implementation using Browser Rendering and a durable job/data architecture (e.g. Queues, D1, R2); it is not provided by this proxy.
