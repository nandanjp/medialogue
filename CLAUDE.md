# medialogue — working agreement

A catalogue of the shows and films you watch — a watchlist with progress, and rich
reviews written as documents. Multi-user, signed in with Google. Runs on a
single-node k3s homelab, delivered by Argo CD, and built so moving to a cloud
provider is a configuration change rather than a rewrite (ADR-0004).

Read `README.md` for the step roadmap and tick steps off there as they land.
Architecture and the decisions behind it are in `docs/ARCHITECTURE.md` and
`docs/adr/`.

## Process — follow without exception

- **Branch names** — chosen by Claude, as `step-N-short-name`. No confirmation needed.
- **Commit messages** — written by Claude: imperative, specific, one logical change each.
- **Pushing and opening PRs** — needs no permission. Never push to `main` directly
  after the initial commit, and never merge; merging is the owner's call.
- **The gate is the merge.** After opening a PR, stop and wait for Nandan to merge it
  and confirm. Do not begin the next roadmap step before that confirmation arrives.
- **PRs** — one per step, stacked when changes genuinely depend on each other.
  Don't split a change that can't stand alone, and don't split a small one at all.
- **Merging to `main` deploys.** Argo CD auto-syncs it. All review happens pre-merge.
- **Stacks** use GitHub's native stacked PRs via `gh stack` (`push`, `submit`,
  `rebase`, `merge`). Merging a lower layer auto-retargets the layers above it.

## PR bodies

Concise, in this order:

```
## TLDR
## What Changed
## Testing
## Other considerations
```

`Testing` covers only how to exercise the changes in that PR, not the whole system.
`Other considerations` is for serious negative impacts and genuine gotchas only —
omit the heading entirely when there are none, which is the common case.

`.github/pull_request_template.md` holds this as prompts. It applies to PRs opened
in the UI or with a bare `gh pr create`; passing `--body-file` bypasses it, so the
structure still has to be followed by hand.

## Decisions

A decision worth arguing about gets an ADR in `docs/adr/`, numbered, in the
Context / Decision / Consequences form. Record the consequences that are annoying,
not only the ones that are flattering — they are the reason the file is worth
reading later.

## Leanness

Keep only what the service needs at its current stage. No speculative abstractions,
no dependency that isn't load-bearing, no dead config, manifest or env var. Delete
rather than comment out. When a step removes the last consumer of something, remove
that thing in the same step.

Comments state what a thing is for and the non-obvious why. They never restate the
code.

## Multi-user rules

These exist because this app, unlike its siblings, holds other people's data.

- **Every query that reads or writes user data is scoped by the signed-in user's id**,
  taken from the session, never from the request body or path. A route that forgets
  this is a data leak, so each new route gets a test that a second user cannot see or
  change the first user's rows.
- **No state in the pod except the image volume.** Nothing that must survive a
  restart or be seen by a second replica lives in memory or on the pod filesystem —
  sessions, rate limits and caches go in Postgres (ADR-0004). Image files go only
  through the one images module (ADR-0010), so it can be swapped for object storage.
- **The server never fetches a URL a user supplied.**
- **Configuration is environment only.** A new setting is an env var with a safe
  default, documented in `README.md`; secrets never get a default.

## Homelab facts

- Single-node k3s on `homelab`, **x86_64**; dev machine is Apple Silicon — always
  build `linux/amd64`.
- Traefik behind a Cloudflare Tunnel wildcard. `*.nandan-hl.dev` matches **one**
  label only, so hostnames must stay single-level. Hostnames are cluster-global
  even though Ingress objects are namespaced — avoid generic names. This app is
  `medialogue.nandan-hl.dev`.
- **Argo CD is shared and not owned by this repo.** Every app on the homelab
  registers with the one instance. The repo that installed it (`dramadive`) was
  deleted on 2026-12-02, so its configuration now lives only in the cluster. Never
  apply an `argocd-cm` or `argocd-cmd-params-cm` from here; that drops
  `helm.valuesFileSchemes` and silently breaks other apps.
- Images: Docker Hub `nandanjp/medialogue`, tagged `sha-<short>`. CI pins the tag into
  the chart; that commit is the deploy trigger. Never pin a floating tag.
- Secrets are created out of band with `kubectl create secret`, never committed.
  Adding a key to an existing secret uses `patch`, not `create`.
- TLS terminates at Cloudflare, so `X-Forwarded-Proto` is unreliable. Any absolute
  URL the service generates — including the Google OAuth redirect URI — takes its
  origin from `PUBLIC_ORIGIN`, never from request headers.
