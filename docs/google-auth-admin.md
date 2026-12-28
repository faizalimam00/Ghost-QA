# Google-only login and superadmin

Production OAuth redirect URI: `https://ghostqa.pages.dev/api/v1/auth/google/callback`.

In Google Auth Platform, create a Web application OAuth client with this exact redirect URI. Use only OpenID Connect `openid email profile` scopes. Confirm that the audience permits the intended users; do not request Gmail access.

Set the following **production Pages Functions secrets/variables** (not frontend Vite variables or source control):

- `GOOGLE_CLIENT_ID`: OAuth web client ID.
- `GOOGLE_CLIENT_SECRET`: OAuth client secret (encrypted secret).
- `GOOGLE_OAUTH_ORIGIN`: exact production origin, `https://ghostqa.pages.dev`.
- `GHOSTQA_SUPERADMIN_EMAILS`: comma-separated verified Google email addresses approved by the platform owner.
- `GHOSTQA_GOOGLE_ONLY`: set to `true` only after a real Google sign-in is proven and legacy accounts are migrated; this disables password login and registration, rejects old password sessions, and rejects API tokens belonging to unlinked accounts.

The OAuth callback uses single-use expiring browser-bound state, PKCE, the fixed Google token and userinfo endpoints, verified email and stable Google subject. Provider access tokens are not persisted. Admin requests are restricted to cookie-authenticated Google sessions and an environment allowlist checked on every request. Remove an address from the allowlist to revoke admin access.

Existing legacy accounts were created without mailbox verification. A Google account with the same email is **not** silently linked. Affected owners can sign in with their existing password and click **Connect Google** in the sidebar. The flow requires the same verified email, preserves their user ID and workspace, disables the old password and revokes their old sessions and API tokens (which can be recreated). No existing account or scan is deleted. The superadmin directory distinguishes Google and legacy accounts.

Dashboard: `/app/admin`. It shows live user/project/scan/activity totals and paginated user emails, but no password hashes, secrets, provider tokens or scan contents. Billing and email delivery are explicitly unconnected until providers exist; no invented transaction or delivery statistics.

Rollout: deploy backend and UI; configure credentials and allowlist; sign in with the approved Google account; verify admin access, normal-user denial, and legacy migration; enable Google-only mode; verify password endpoints return 403 and Google sign-in remains operational.
