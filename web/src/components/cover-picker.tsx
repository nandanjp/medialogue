import { useEffect, useState } from "react";
import { api } from "../api.ts";
import { tmdbImage, type CatalogKind } from "../../../src/catalog/shared.ts";
import type { Header } from "../../../src/reviews/shared.ts";
import { imageUrl, uploadImage } from "@/lib/image-prep.ts";
import {
  Button,
  Callout,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  ErrorState,
  FileDropArea,
  Image,
  Loading,
  ProgressBar,
  Skeleton,
} from "@kujoforall/paper-ui";

export const coverSrc = (header: Header): string | null =>
  header === null ? null : "imageId" in header ? imageUrl(header.imageId) : tmdbImage(header.backdropPath, "w1280");

/**
 * Choosing a review's cover, in the kit's dialog: a picture of your own, dropped
 * or chosen, or one of the title's stills from TMDB, which costs no storage
 * (ADR-0010).
 */
export function CoverPicker({ open, kind, id, onPick, onClose }: { open: boolean; kind: CatalogKind; id: number; onPick: (header: Header) => Promise<void>; onClose: () => void }) {
  const [stills, setStills] = useState<string[] | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stillsFailed, setStillsFailed] = useState(false);

  useEffect(() => {
    if (open && stills === null && !stillsFailed) api.backdrops(kind, id).then(setStills, () => setStillsFailed(true));
  }, [open, kind, id, stills, stillsFailed]);

  const pick = (header: Header) => {
    setError(null);
    onPick(header).then(onClose, (e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };

  const upload = async (chosen: File) => {
    setError(null);
    setProgress(0);
    try {
      const image = await uploadImage(chosen, setProgress);
      await onPick({ imageId: image.id });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setProgress(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && progress === null && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Cover</DialogTitle>
          <DialogDescription>A picture of your own, or a still from the title.</DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          {error !== null && <Callout tone="danger">{error}</Callout>}
          {progress === null ? (
            <FileDropArea single folders={false} accept="image/*" title="Drop a picture here" hint="A JPEG, PNG or WebP" onFiles={(files) => files[0] && void upload(files[0])} />
          ) : (
            <ProgressBar value={Math.round(progress * 100)} max={100} label="Uploading" />
          )}
          <p className="text-caption text-ink-secondary">Or a still from TMDB</p>
          {stillsFailed ? (
            <ErrorState compact title="TMDB's stills couldn't be loaded" action={<Button size="sm" onClick={() => setStillsFailed(false)}>Try again</Button>} />
          ) : stills === null ? (
            <Loading label="Loading stills" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="aspect-video" />
              ))}
            </Loading>
          ) : null}
          {stills === null ? null : stills.length === 0 ? (
            <p className="text-sm text-ink-tertiary">TMDB has no stills for this title.</p>
          ) : (
            <ul className="grid max-h-80 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
              {stills.map((path, i) => (
                <li key={path}>
                  <button
                    type="button"
                    aria-label={`Use still ${i + 1} as the cover`}
                    onClick={() => pick({ backdropPath: path })}
                    className="block w-full overflow-hidden rounded-control transition-[scale] duration-(--duration-fast) hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <Image src={tmdbImage(path, "w300")} alt="" ratio="wide" loading="lazy" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

/** A review's cover, for DocumentLayout's cover slot: the picture, with its blurred thumbnail while it loads. */
export function Cover({ header }: { header: Header }) {
  const src = coverSrc(header);
  return <Image src={src} placeholder={header !== null && "imageId" in header ? imageUrl(header.imageId, "thumb") : undefined} alt="" className="rounded-none" />;
}
