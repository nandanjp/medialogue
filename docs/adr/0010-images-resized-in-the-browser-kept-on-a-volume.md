# ADR-0010 — Images are resized in the browser and kept on a volume

**Status:** Accepted · 2026-12-03 · amends ADR-0004

## Context
Reviews use the kit's whole block set (ADR-0008), which includes pictures, and a
review may carry a header image. The bytes need a home.

`triptrack` and `endgame` (each its ADR-0018) settled how pictures are made: the
browser draws a display copy and a thumbnail as JPEGs and uploads only those; the
original never leaves the device; the server checks the bytes and never decodes
them. That carries over unchanged.

Where they are kept was argued. ADR-0004 wanted object storage, so pods stay
stateless and a cloud move is configuration. A self-hosted S3 (Garage) on the
homelab would have kept that true at the cost of a second service to run. Postgres
`bytea` would have kept one backup whole at the cost of a database that grows by
every picture. The owner chose a volume, as the siblings have, for the fewest moving
parts today.

## Decision
- **The browser makes the copies**: a display JPEG at most 1600 px on its long edge
  and under 1 MiB, and a thumbnail at most 400 px and under 64 KiB, plus the
  picture's aspect ratio so a page does not jump while it loads. EXIF is not read
  and the copies carry none.
- **`POST /api/images`** takes both as a form, checks each starts like a JPEG and is
  under its cap, and writes `<IMAGES_DIR>/<user_id>/<image_id>.jpg` and `.thumb.jpg`
  through `src/images/files.ts`, the only code that touches the bytes. A row in
  `images` records owner, size, shape and the review it belongs to, if any.
  *(Amended when built: no `x-upload` header. The Origin check every write already
  passes (ADR-0005) refuses a cross-site form on its own.)*
- **Reads go through the app and are authorised.** `GET /api/images/:id` (and
  `/thumb`) serves the file to its owner, or to anyone when it belongs to a public
  review. `Cache-Control: private, max-age=31536000, immutable`; an id never changes
  its bytes.
- **Images have a lifecycle**, unlike `endgame`'s, because strangers share the disk:
  - Saving a review attaches the images its body and header name, only if the saver
    owns them, and detaches any it no longer names.
  - *(Amended after use: the owner expected a picture removed from a review to
    leave the disk, and it waited for the sweep, which ran only on that person's
    next upload — possibly never.)* A picture a review stops using — its block
    deleted, its cover replaced, the review deleted — is deleted at once, row then
    files, unless another of the person's reviews still names it, which then takes
    it over. There is no undo in the editor to keep it for.
  - Only uploads never used anywhere wait: unused for 24 hours, they are swept on
    the person's next upload or save. No worker. Deleting an account removes its
    directory (step 9a).
- **A quota of 250 MiB per user**, counted from `images`, checked on upload.
- **A header image** is either an uploaded image or one of the title's TMDB
  backdrops, which costs no storage.
- **Pictures from the web are allowed**: an image block may hold an `https` URL
  instead of an id, shown by the reader's browser from that site.
- **The volume** is a static `local` PersistentVolume at `/mnt/drive1/medialogue`,
  pinned to the node, `Retain`, declared in the chart as the siblings declare theirs,
  with `fsGroup` on the pod. Rollouts stay rolling: `ReadWriteOnce` binds a node,
  not a pod.

Measured when built: a 5000 × 5000, 6 MB JPEG came out as a 125 KB display copy
and a 16 KB thumbnail.

## Consequences
- **The app is no longer stateless**, and ADR-0004's promise weakens: moving to the
  cloud now means writing an object-storage backend and copying the files, and
  until then every replica must run on the one node holding the volume. The upload
  and serve code is kept in one module so that swap touches one file.
- **Postgres and the volume are backed up separately**, and a restore of one without
  the other leaves rows naming missing files or files no row names. Off-node backups
  were already owed before others are invited; they now cover both.
- **Deletes are a row and two files.** A crash between them leaves orphan files, and
  nothing sweeps the directory itself.
- **A deleted picture is gone from the disk, not from every browser.** It was served
  `private, immutable` for a year, so a browser that showed it may keep showing its
  own copy; nobody can fetch it fresh. The nightly backup's mirror keeps it too
  (ADR-0012).
- **A header names an upload by id with no foreign key**, to avoid a cycle between
  `reviews` and `images`. The sync keeps a header image attached, so the sweep
  never takes it; if one went missing anyway, the cover shows "couldn't be loaded".
- **A picture's file is read whole into memory to serve it.** At 1 MiB at most that
  is fine; streaming would matter only for larger files.
- **The directory must be made on the node by hand** before the release that adds it
  is merged, or the new pod waits for its volume.
- **No original to go back to**; quality is the browser's resampling. A picture
  cannot later be offered larger.
- **The server trusts that a JPEG is a picture.** Any signed-in user can upload one
  under the caps. Abuse is bounded by the quota, not prevented.
- **Pictures from the web leak readers to their hosts** and can vanish or change. The
  CSP's `img-src` must allow any `https:` origin, which it otherwise would not.
- **A phone decoding a large camera file in a tab** stalled pages in `vault`; the
  same care (decode small, few at a time) is needed, and is unmeasured on iPhone.
- Disk use at 1,000 users is bounded at about 250 GB by the quota; realistic use is
  far below it, but the data disk's free space should be checked before opening
  sign-up.
