import { useCallback, useEffect, useRef, useState } from "react";
import type { Block as Stored } from "../../../src/reviews/model.ts";
import type { Review } from "../../../src/reviews/shared.ts";
import { type AnyBlock, type CheckLink, DocumentEditor, spoilerBlock, type UploadImage } from "@kujoforall/paper-ui/editor";
import { uploadImage } from "@/lib/image-prep.ts";
import { fromKit, toKit } from "@/lib/review-blocks.ts";
import { Button, Callout, SaveStatus } from "@kujoforall/paper-ui";
import { errorMessage } from "@/lib/format.ts";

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
  // "Saved" only once something was; a review just opened is simply idle.
  const [everSaved, setEverSaved] = useState(false);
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
        setEverSaved(true);
        setState({ kind: "saved" });
      } catch (err) {
        // Kept dirty, so a retry or the next edit tries again with everything.
        dirty.current = true;
        setState({ kind: "failed", message: errorMessage(err) });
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
        <Callout tone="warning" title="Saved somewhere else" className="mb-3 sm:ml-12">
          <p>This review was saved from another tab or device while you were writing here, so your latest changes were not saved.</p>
          <Button
            size="sm"
            className="mt-2"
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
        </Callout>
      )}
      {/* Where the writing is: Saving…, Saved, or Couldn't save with a retry (the kit's save status). */}
      <div className="flex h-6 justify-end">
        <SaveStatus
          state={state.kind === "saving" ? "saving" : state.kind === "failed" ? "error" : state.kind === "saved" && everSaved ? "saved" : "idle"}
          onRetry={() => void send()}
        />
      </div>
      <div className="min-h-40">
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
