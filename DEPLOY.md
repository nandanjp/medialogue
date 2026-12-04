# Deploy

Day to day there is nothing to do: merge to `main`, CI builds `sha-<short>` and pins
it in `charts/medialogue/values.yaml`, Argo CD syncs that commit. This file covers the
one-time bootstrap and rollback.

Cluster commands run on the node (`ssh homelab`); the dev machine has no kubeconfig.

## Bootstrap — once, by hand

1. **Docker Hub token for CI**, before the step 2 PR merges. Create an access token
   with write access to `nandanjp/medialogue`, then:

   ```sh
   gh secret set DOCKERHUB_TOKEN --repo nandanjp/medialogue
   ```

2. **Deploy key, so Argo CD can read the private repo.** The private half goes
   straight to the node and is deleted locally.

   ```sh
   ssh-keygen -t ed25519 -N "" -C argocd-medialogue -f /tmp/medialogue-deploy
   gh repo deploy-key add /tmp/medialogue-deploy.pub --repo nandanjp/medialogue --title argocd
   scp /tmp/medialogue-deploy homelab:/tmp/medialogue-deploy
   ssh homelab 'kubectl -n argocd create secret generic repo-medialogue \
       --from-literal=type=git \
       --from-literal=url=git@github.com:nandanjp/medialogue.git \
       --from-file=sshPrivateKey=/tmp/medialogue-deploy \
     && kubectl -n argocd label secret repo-medialogue argocd.argoproj.io/secret-type=repository \
     && rm /tmp/medialogue-deploy'
   rm /tmp/medialogue-deploy /tmp/medialogue-deploy.pub
   ```

3. **Merge the step 2 PR and wait for the pin.** The `Docker` workflow pushes the
   first image and commits `deploy: pin medialogue to sha-…`. Until that commit
   exists the chart names `sha-pending`, which cannot be pulled, so the Application
   is applied after it, not before.

4. **Register with Argo CD.** This is the only cluster object this repo applies.

   ```sh
   scp argocd/application.yaml homelab:/tmp/medialogue-app.yaml
   ssh homelab 'kubectl apply -f /tmp/medialogue-app.yaml && rm /tmp/medialogue-app.yaml'
   ```

5. **Webhook**, so a push syncs at once instead of on the poll interval. In the
   repo's settings add `https://argocd.nandan-hl.dev/api/webhook`, content type
   `application/json`, push events only. The secret is `webhook.github.secret` in
   `argocd-secret`, shared with every repo on this Argo CD: read the existing value,
   do not overwrite it.

   ```sh
   ssh homelab "kubectl -n argocd get secret argocd-secret \
     -o jsonpath='{.data.webhook\.github\.secret}' | base64 -d"
   ```

6. **Acceptance.** `/health` reports the pinned tag:

   ```sh
   curl -s https://medialogue.nandan-hl.dev/health
   ```

   Then push a commit to `main` that touches no chart or docs path and watch that
   value change with no manual step. Step 2 is done when it does.

7. **Database secret** (roadmap step 3), **before that PR merges** — otherwise the new
   pod's init container cannot start, the rollout stalls, and the old pod keeps
   serving until the secret exists. The password appears twice, alone for Postgres
   and inside the URL the migrator reads, because a chart cannot compose a secret
   into another env var.

   ```sh
   ssh homelab 'PG_PASSWORD="$(openssl rand -base64 32 | tr -d "/+=" | head -c 40)" && \
     kubectl -n medialogue create secret generic medialogue \
       --from-literal=postgres-password="$PG_PASSWORD" \
       --from-literal=database-url="postgres://medialogue:${PG_PASSWORD}@medialogue-postgres:5432/medialogue"'
   ```

   Later keys are added with `kubectl -n medialogue patch secret medialogue -p
   '{"stringData":{"key":"value"}}'` and a `rollout restart`; `create` fails on an
   existing secret, and `create --dry-run | apply` drops every other key.

8. **Google sign-in** (roadmap step 4), before that PR merges, or the new pod cannot
   start. In the Google Cloud console's OAuth web client, the redirect URIs are
   `https://medialogue.nandan-hl.dev/api/auth/google/callback` and
   `http://localhost:5173/api/auth/google/callback`; no JavaScript origins. On the node:

   ```bash
   read -r -p "Client ID: " GID; read -rs -p "Client secret: " GSECRET; echo
   printf '{"stringData":{"google-client-id":"%s","google-client-secret":"%s"}}' "$GID" "$GSECRET" \
     | kubectl -n medialogue patch secret medialogue --patch-file /dev/stdin
   unset GID GSECRET
   ```

   The consent screen stays in Testing (100 listed test users) until it is published;
   with only `openid email profile` publishing needs no verification review.

9. **TMDB** (roadmap step 5), before that PR merges. A v4 read access token from a
   TMDB account's API settings, on the node:

   ```bash
   read -rs -p "TMDB read token: " TMDB; echo
   printf '{"stringData":{"tmdb-read-token":"%s"}}' "$TMDB" \
     | kubectl -n medialogue patch secret medialogue --patch-file /dev/stdin
   unset TMDB
   ```

10. **Image volume** (roadmap step 8), before that PR merges. Kubernetes does not
    create a `local` volume's path; if it is missing the new pod waits in
    `ContainerCreating` and the old one keeps serving.

    ```bash
    sudo mkdir -p /mnt/drive1/medialogue
    ```

    No `chown`: the pod's `fsGroup` takes it over on first mount. The volume is
    `Retain` and `Prune=false`, so deleting the Application leaves the files.

11. **Backups** (roadmap step 9a, ADR-0012), before that PR merges, or the backup
    Job cannot start (the app is unaffected):

    ```bash
    sudo mkdir -p /mnt/drive2/medialogue-backups
    ```

    To see it work without waiting for 03:30:

    ```bash
    kubectl -n medialogue create job --from=cronjob/medialogue-backup backup-now
    kubectl -n medialogue logs -f job/backup-now
    ls -la /mnt/drive2/medialogue-backups/db
    ```

## Restore

From a dump in `/mnt/drive2/medialogue-backups/db` and the picture mirror. On the
node, with the app scaled down so nothing writes while the database is replaced:

```bash
kubectl -n medialogue scale deploy/medialogue --replicas=0
DUMP=/mnt/drive2/medialogue-backups/db/medialogue-<time>.dump
kubectl -n medialogue exec -i medialogue-postgres-0 -- \
  pg_restore --clean --if-exists --no-owner -U medialogue -d medialogue < "$DUMP"
# Pictures: copy back anything missing; nothing in the mirror is ever wrong.
sudo cp -Rpn /mnt/drive2/medialogue-backups/images/. /mnt/drive1/medialogue/
kubectl -n medialogue scale deploy/medialogue --replicas=1
```

`cp -n` is GNU's here, on the node, which does descend into existing folders —
unlike the busybox `cp` inside the backup image (ADR-0012).

## Rollback

Revert the `deploy: pin` commit on `main`. It touches only the chart, so no image is
rebuilt and Argo CD syncs the previous tag. The image for every earlier pin is still
on Docker Hub.

## Bootstrap log

Filled in as the steps above are performed, including what failed.

- 2026-12-03 — `DOCKERHUB_TOKEN` already present on the repo (step 1).
- 2026-12-03 — Deploy key, Application and webhook applied by the owner. First deploy
  `sha-4dd2c3f`, read back off `https://medialogue.nandan-hl.dev/health`; ready 200.
- 2026-12-03 — Step 3 merged **before** the database secret existed. As predicted,
  `medialogue-postgres-0` sat in `CreateContainerConfigError` (no `postgres-password`)
  and the old pod kept serving `sha-4dd2c3f`. Once the owner created the secret the
  rollout finished unaided: `sha-33eee13`. That also closed step 2's acceptance — a
  merge changed `/health` with no manual deploy step.
- 2026-12-03 — `google-client-id` and `google-client-secret` patched into the
  `medialogue` secret ahead of step 4.
- 2026-12-04 — Step 4 live as `sha-78f4e8c`; `/api/auth/google/start` redirects with the
  production callback and a `__Host-oauth; Secure` cookie. `tmdb-read-token` patched in
  ahead of step 5.
- 2026-12-04 — Step 5 live as `sha-2a5381e`. Measured on the node with `kubectl top`:
  app 34 Mi, Postgres 32 Mi — a quarter of the ~141 Mi seen under amd64 emulation on
  the dev machine. The 256 Mi limit stands. `/mnt/drive1/medialogue` made ahead of step
  8; 434 GB free on drive1.
