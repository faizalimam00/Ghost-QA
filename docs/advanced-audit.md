# Advanced audit workspace

Reports contain an SEO score (percentage of sampled source SEO checks passing; not a Google ranking estimate), repair prompts, HTTP outcomes, DNS observations and technology hints. Comparison fetches earlier completed audits of the same exact target and project. It does not compare unrelated URLs or imply untested checks passed. New reports are required for newly collected evidence.

Discovery toolkit generates robots.txt, sitemap.xml and llms.txt from user-reviewed public URLs, or observed indexable HTTP 200 pages in a scan. Publish the drafts together and review canonical intent. See [Google sitemaps](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) and [robots rules](https://developers.google.com/search/docs/crawling-indexing/robots/intro).

Deep scan uses Workers-compatible DNS over HTTPS (A, AAAA, CNAME, MX, NS, CAA), not a separate Python service. See [Cloudflare DoH](https://developers.cloudflare.com/1.1.1.1/encryption/dns-over-https/make-api-requests/). Technology signatures and public database error strings are hints, not verified vulnerabilities; no injection payloads, port scans, credential attempts or authenticated actions. SQL security requires an authorized source/staging review: [OWASP SQL injection prevention](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html).

## API tokens

In API & tokens create a token, copy once, and revoke when done. 30-day expiry, maximum five active; only SHA-256 digest is stored. Token scope: GET owned scans/projects and reports, POST scans. No account mutations, AI calls, capture mutations, or token administration. Rate limits: 60 per token/minute, 120 per owner/minute; existing scan limits apply.

```bash
export GHOSTQA_TOKEN='paste-your-token'
curl -X POST https://ghostqa.pages.dev/api/v1/scans \
 -H "Authorization: Bearer $GHOSTQA_TOKEN" -H "Content-Type: application/json" \
 -d '{"target_url":"https://your-authorized-site.com","mode":"deep","authorized_confirmed":true}'
curl https://ghostqa.pages.dev/api/v1/scans/SCAN_ID -H "Authorization: Bearer $GHOSTQA_TOKEN"
```

## AI analysis

Select a completed scan and fixed provider (OpenAI, OpenRouter, Groq, DeepSeek, Gemini OpenAI-compatible endpoint), enter model ID and one-time provider key, then consent. The server sends bounded evidence and a fixed system instruction; no model tools, arbitrary provider URL, redirects, or secret storage. Model output is displayed as inert text, not executed. Prompt injection resistance is defense in depth, not a guarantee; see [OWASP prompt injection prevention](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html). Real providers must be tested with the user's credentials.
