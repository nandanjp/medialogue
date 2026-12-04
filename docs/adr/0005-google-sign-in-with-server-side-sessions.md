# ADR-0005 — Sign in with Google only; sessions are rows in Postgres

**Status:** Accepted · 2026-12-03

## Context
This is the first homelab app that strangers will sign in to. The siblings use a
single owner password (`endgame`, `vault`) or local accounts with no reset path
(`triptrack`), and all of them sign sessions with a secret and keep nothing
server-side, so one stolen session cannot be revoked.

Passwords would bring hashing, reset by email (and therefore an email provider),
breach-list checks and credential-stuffing defences. Google sign-in brings none of
that and is what the owner asked for.

Library options were weighed: Auth.js, Lucia (deprecated as a library in 2025), Better
Auth, and `arctic` for the OAuth exchange alone. The flow itself is small; a library
that owns the users table or the session format would own the most security-relevant
code in the app and its upgrade schedule.

## Decision
**Identity** is Google via OpenID Connect, authorization-code flow, hand-written
against Google's documented endpoints:

- `/api/auth/google/start` generates `state`, `nonce` and a PKCE verifier, stores
  them in a short-lived (10 min) HttpOnly cookie, and redirects to Google with
  `scope=openid email profile` and an S256 challenge.
- `/api/auth/google/callback` checks `state` against the cookie, exchanges the code
  with the verifier and client secret at Google's token endpoint, and validates the
  ID token's `iss`, `aud`, `exp` and `nonce`. Because the token comes straight from
  Google over TLS, its signature need not be checked (OIDC Core §3.1.3.7); this
  removes a JWKS dependency, and would have to be revisited if a token ever arrived
  any other way.
- A user is found by Google's `sub`, never by email. `email_verified` must be true.
  Email, name and picture are refreshed on each sign-in.
- The redirect URI is `${PUBLIC_ORIGIN}/api/auth/google/callback`, from config.

**Sessions** are server-side:

- The cookie holds 256 random bits; the database holds only its SHA-256, so a
  leaked database cannot be replayed as sessions.
- Cookie: `__Host-session`, `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`.
  Locally over plain HTTP the name drops the prefix and `Secure`, keyed off
  `PUBLIC_ORIGIN`'s scheme, not a separate flag.
- 30 days, sliding: `last_seen_at` and expiry are bumped at most once an hour.
- Sign-out deletes the row; "sign out everywhere" deletes all of a user's rows.
  The session id is new on every sign-in.

**Request protection:**

- Default deny: one middleware on `/api/*` requires a session except on paths
  named public in `src/http/security.ts` — today only the two Google routes; later
  `/api/public/*` and `GET /api/images/*`, whose handler authorises each read
  itself since a public review's pictures are seen signed out (ADR-0010). An
  unknown API path answers 401 signed out. The user id handed to handlers comes
  only from the session.
- CSRF: `SameSite=Lax` plus an `Origin` check that every non-GET request's `Origin`
  equals `PUBLIC_ORIGIN`.
- Security headers on every response: a CSP with scripts, styles and connections
  from self only; `frame-src` limited to YouTube's no-cookie domain and Vimeo's
  player; `img-src` open to any `https:` origin because reviews may show pictures
  from the web (ADR-0010). Also `X-Content-Type-Options`, `Referrer-Policy`,
  `frame-ancestors 'none'`.
- A Postgres-backed limit on callback attempts per IP (`cf-connecting-ip`).

- The flow cookie (`state`, `nonce`, PKCE verifier, return path) is HttpOnly,
  `SameSite=Lax` (Google's redirect back is a cross-site navigation and must carry
  it), ten minutes long, spent by the callback, and not signed: its only job is
  to be present in the browser that started the flow. The return path is
  restricted to a path on this site.

## Consequences
- **Google is a hard dependency for signing in**, and for recovering an account:
  a user who loses their Google account loses medialogue. There is no second method.
- **A Google Cloud OAuth client is required before step 4 can be tested at all**,
  locally or deployed. Each origin — `http://localhost:8080`, the homelab host, any
  future cloud host — needs its redirect URI registered there. The consent screen is
  in "Testing" mode until published, which caps sign-in to 100 listed test users;
  publishing with only basic scopes does not need Google's verification review.
- **The OAuth exchange is our code to get right.** It is small and tested against the
  real Google once per change to it, but no library is watching it for us.
- Every authenticated request reads `sessions`; see ADR-0004.
- `rate_limits` keeps one row per address that ever tried to sign in, reused
  rather than deleted. Small, but it grows without bound.
- The SPA's theme script is a file, not inline, because `script-src 'self'` allows
  no inline script. Any future inline script needs the CSP changed deliberately,
  not worked around.
- **Account deletion is owed** before the app is opened to others: deleting a user
  must cascade to sessions, library and reviews.
- Behind Cloudflare, `cf-connecting-ip` is trusted for the rate limit. In the cloud
  without Cloudflare that header is attacker-controlled and must be swapped for the
  load balancer's.
