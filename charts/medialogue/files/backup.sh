#!/bin/sh
# Nightly backup (ADR-0012): the database as a compressed dump, kept for
# RETENTION_DAYS, and the uploaded pictures mirrored without deleting. Picture
# files are named by id and never change, so copying only what is new is a
# complete copy, and every dump still kept finds the pictures it names.
set -eu

stamp=$(date -u +%Y-%m-%dT%H%M%SZ)
mkdir -p /backups/db /backups/images

# Written under a temporary name, so a half-written dump never looks like a backup.
pg_dump --format=custom --no-owner --dbname="$DATABASE_URL" --file="/backups/db/.medialogue-$stamp.dump.partial"
mv "/backups/db/.medialogue-$stamp.dump.partial" "/backups/db/medialogue-$stamp.dump"
echo "database: medialogue-$stamp.dump ($(du -h "/backups/db/medialogue-$stamp.dump" | cut -f1))"

# File by file: busybox's `cp -Rn` skips a directory that already exists in the
# copy, so new pictures in an existing person's folder would silently be missed.
# Names are uuids, so they need no quoting care beyond the usual.
copied=0
cd /images
for f in $(find . -type f ! -name '*.tmp'); do
  if [ ! -e "/backups/images/$f" ]; then
    mkdir -p "/backups/images/$(dirname "$f")"
    cp -p "$f" "/backups/images/$f.partial"
    mv "/backups/images/$f.partial" "/backups/images/$f"
    copied=$((copied + 1))
  fi
done
cd /
echo "pictures: $copied new, $(find /backups/images -type f | wc -l) in all, $(du -sh /backups/images | cut -f1)"

find /backups/db -name 'medialogue-*.dump' -mtime "+$RETENTION_DAYS" -print -delete
echo "kept: $(ls /backups/db | wc -l) dumps"
