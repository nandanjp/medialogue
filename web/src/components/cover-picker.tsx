import { useEffect, useRef, useState } from "react";
import { ImagePlus, Upload, X } from "lucide-react";
import { api } from "../api.ts";
import { tmdbImage, type CatalogKind } from "../../../src/catalog/shared.ts";
import type { Header } from "../../../src/reviews/shared.ts";
import { imageUrl, uploadImage } from "@/lib/image-prep.ts";
import { Button } from "@/ui/button.tsx";
import { Image } from "@/ui/image.tsx";
import { cn } from "@/lib/utils.ts";

export const coverSrc = (header: Header): string | null =>
  header === null ? null : "imageId" in header ? imageUrl(header.imageId) : tmdbImage(header.backdropPath, "w1280");

/**
 * Choosing a review's cover: a picture of your own, or one of the title's
 * stills from TMDB, which costs no storage (ADR-0010). Shown in the page, not
 * over it, so the review stays in sight while choosing.
 */
export function CoverPicker({ kind, id, onPick, onClose }: { kind: CatalogKind; id: number; onPick: (header: Header) => Promise<void>; onClose: () => void }) {
  const [stills, setStills] = useState<string[] | null>(null);
  const [busy, setBusy] = useState<number | false>(false);
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.backdrops(kind, id).then(setStills, () => setStills([]));
  }, [kind, id]);

  const pick = (header: Header) => {
    setError(null);
    onPick(header).then(onClose, (e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };

  const upload = async (chosen: File) => {
    setError(null);
    setBusy(0);
    try {
      const image = await uploadImage(chosen, setBusy);
      await onPick({ imageId: image.id });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Choose a cover" className="mt-6 animate-rise-in rounded-surface bg-surface-sunken p-4 shadow-[inset_0_0_0_1px_var(--hairline)]">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-sm font-medium text-ink">Cover</h2>
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
        <Button size="sm" onClick={() => file.current?.click()} disabled={busy !== false}>
          <Upload />
          {busy === false ? "Upload a picture" : `Uploading ${Math.round(busy * 100)}%`}
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={onClose} className="text-ink-secondary">
          <X />
        </Button>
      </div>
      {error !== null && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
      <p className="mt-4 mb-2 text-caption text-ink-secondary">Or a still from TMDB</p>
      {stills === null ? (
        <div className="h-24 animate-pulse rounded-control bg-tint-hover" />
      ) : stills.length === 0 ? (
        <p className="text-sm text-ink-tertiary">TMDB has no stills for this title.</p>
      ) : (
        <ul className="grid max-h-80 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3 @3xl:grid-cols-4">
          {stills.map((path, i) => (
            <li key={path}>
              <button type="button" aria-label={`Use still ${i + 1} as the cover`} onClick={() => pick({ backdropPath: path })} className="block w-full overflow-hidden rounded-control transition-transform duration-150 hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-accent">
                <Image src={tmdbImage(path, "w300")} alt="" aspect={16 / 9} loading="lazy" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The cover across the top of a review, bleeding to the column's edges. */
export function Cover({ header, onChange, onRemove }: { header: Header; onChange: () => void; onRemove: () => void }) {
  const src = coverSrc(header);
  if (src === null) return null;
  return (
    <div className="group/cover relative -mx-5 -mt-10 mb-8 sm:-mx-10 md:-mt-14">
      <Image
        src={src}
        placeholder={header !== null && "imageId" in header ? imageUrl(header.imageId, "thumb") : undefined}
        alt=""
        className="h-56 w-full sm:h-72"
      />
      <div className={cn("absolute right-3 bottom-3 flex gap-1.5 opacity-0 transition-opacity duration-150 group-hover/cover:opacity-100 focus-within:opacity-100 max-md:opacity-100")}>
        <Button size="sm" onClick={onChange}>
          <ImagePlus />
          Change cover
        </Button>
        <Button size="sm" onClick={onRemove}>
          Remove
        </Button>
      </div>
    </div>
  );
}
