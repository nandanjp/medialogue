import { useCallback, useEffect, useRef, useState } from "react";
import type { Block as Stored } from "../../../src/reviews/model.ts";
import type { Review } from "../../../src/reviews/shared.ts";
import { DocumentEditor, spoilerBlock, type AnyBlock, type CheckLink, type UploadImage } from "@/editor/index.ts";
import { uploadImage } from "@/lib/image-prep.ts";
import { fromKit, toKit } from "@/lib/review-blocks.ts";
import { Button } from "@/ui/button.tsx";

/** The blocks medialogue adds to the kit's (ADR-0008). */
export const REVIEW_EXTENSIONS = [spoilerBlock];

const TYPING_DELAY_MS = 700;
const CHANGE_DELAY_MS = 150;
/** A browser sends a keepalive request only up to 64 KB, so a bigger last save is not attempted on close. */
const KEEPALIVE_LIMIT = 60_000;

type SaveState = { kind: "saved" } | { kind: "saving" } | { kind: "failed"; message: string } | { kind: "conflict"; review: Review };

/** Anything a reader's browser loads or opens on its own is https only (ADR-0008); the server says the same. */
const httpsOnly: CheckLink = (url) => (/^https:\/\//i.test(url) ? null : "Use a secure link, starting https://.");

/** Uploads go through medialogue's resizer (ADR-0010); the kit keeps the id as `ref`. */
const upload: UploadImage = async (file, progress) => {
  const image = await uploadImage(file, progress);
  return { src: `/api/images/${image.id}`, ref: image.id, aspect: image.width / image.height };
};

/**
 * A review's body: the kit's editor, with medialogue's saving around it. Edits
 * are saved whole after a pause, one save at a time, each naming the revision it
 * was made on; a save refused because another tab saved first stops saving and
 * offers that version instead (ADR-0008). Leaving the page saves what is pending.
 */
export function ReviewEditor({ target, blocks, revision }: { target: { kind: "tv" | "movie"; id: number; season: number | null }; blocks: Stored[]; revision: number }) {
  const [doc, setDoc] = useState({ blocks, revision, generation: 0 });
  const [state, setState] = useState<SaveState>({ kind: "saved" });
  const url = `/api/reviews/${target.kind}/${target.id}/review/body${target.season === null ? "" : `?season=${target.season}`}`;

  const latest = useRef<Stored[]>(blocks);
  const saved = useRef(revision);
  const dirty = useRef(false);
  const sending = useRef(false);
  const stopped = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const send = useCallback(
    async (keepalive = false) => {
      clearTimeout(timer.current);
      if (sending.current || stopped.current || !dirty.current) return;
      const body = JSON.stringify({ blocks: latest.current, revision: saved.current });
      if (keepalive && body.length > KEEPALIVE_LIMIT) return;
      sending.current = true;
      dirty.current = false;
      setState({ kind: "saving" });
      try {
        const res = await fetch(url, { method: "PUT", keepalive, headers: { "content-type": "application/json" }, body });
        const answer = (await res.json().catch(() => ({}))) as Partial<Review> & { error?: string };
        if (res.status === 409) {
          stopped.current = true;
          setState({ kind: "conflict", review: answer as Review });
          return;
        }
        if (!res.ok) throw new Error(answer.error ?? res.statusText);
        saved.current = answer.revision ?? saved.current + 1;
        setState({ kind: "saved" });
      } catch (err) {
        // Kept dirty, so the next edit tries again with everything.
        dirty.current = true;
        setState({ kind: "failed", message: err instanceof Error ? err.message : String(err) });
      } finally {
        sending.current = false;
      }
      // Anything typed while that save was in flight goes next.
      if (dirty.current && !stopped.current) timer.current = setTimeout(() => void send(), CHANGE_DELAY_MS);
    },
    [url],
  );

  const onChange = useCallback(
    (next: AnyBlock[], cause: "typing" | "change") => {
      latest.current = fromKit(next);
      dirty.current = true;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void send(), cause === "typing" ? TYPING_DELAY_MS : CHANGE_DELAY_MS);
    },
    [send],
  );

  // Typing that has not been saved yet must not be lost to a closed tab or a new page.
  useEffect(() => {
    const flush = () => void send(true);
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [send]);

  return (
    <div>
      {state.kind === "conflict" && (
        <div role="alert" className="mb-3 ml-12 flex flex-wrap items-center gap-3 rounded-surface bg-tag-orange-bg px-3 py-2 text-sm text-tag-orange-ink max-md:ml-10">
          <span className="min-w-0 flex-1">This review was saved from another tab or device while you were writing here, so your latest changes were not saved.</span>
          <Button
            size="sm"
            onClick={() => {
              // That version replaces this one; a new generation remounts the editor on it.
              latest.current = state.review.blocks;
              saved.current = state.review.revision;
              stopped.current = false;
              setDoc({ blocks: state.review.blocks, revision: state.review.revision, generation: doc.generation + 1 });
              setState({ kind: "saved" });
            }}
          >
            Show the saved version
          </Button>
        </div>
      )}
      {state.kind === "failed" && (
        <p role="alert" className="mb-3 ml-12 rounded-surface bg-danger-tint px-3 py-2 text-sm max-md:ml-10">
          A change could not be saved ({state.message}). It will be tried again with your next edit.
        </p>
      )}
      <div className="relative min-h-40">
        <span aria-live="polite" className="absolute -top-7 right-0 text-caption text-ink-tertiary">
          {state.kind === "saving" ? "Saving…" : ""}
        </span>
        <DocumentEditor
          key={doc.generation}
          initial={toKit(doc.blocks)}
          onChange={onChange}
          uploadImage={upload}
          checkLink={httpsOnly}
          extensions={REVIEW_EXTENSIONS}
          placeholder="Write your review. Type “/” for headings, spoilers, pictures, video and links"
        />
      </div>
    </div>
  );
}
