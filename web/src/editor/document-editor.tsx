import { useCallback, useState } from "react";
import type { Block } from "../../../src/reviews/model.ts";
import { Button } from "@/ui/button.tsx";
import { BlockList } from "./blocks.tsx";
import { DocumentProvider, useEditor, type DocumentOwner, type SaveState } from "./document.tsx";
import { plain } from "./spans.ts";

type Loaded = { blocks: Block[]; revision: number; generation: number };

/**
 * A review's body, edited in place: Notion's blocks, with spoilers, pictures,
 * video and links. Saved whole after each pause; a save refused because another
 * tab saved first stops saving and offers that version instead (ADR-0008).
 */
export function DocumentEditor({ owner, blocks, revision, onSaved }: { owner: DocumentOwner; blocks: Block[]; revision: number; onSaved?: () => void }) {
  const [doc, setDoc] = useState<Loaded>({ blocks, revision, generation: 0 });
  const [state, setState] = useState<SaveState>({ kind: "saved" });

  const onState = useCallback(
    (next: SaveState) => {
      setState(next);
      if (next.kind === "saved") onSaved?.();
    },
    [onSaved],
  );

  return (
    <div>
      {state.kind === "conflict" && (
        <div role="alert" className="mb-3 ml-12 flex flex-wrap items-center gap-3 rounded-surface bg-tag-orange-bg px-3 py-2 text-sm text-tag-orange-ink max-md:ml-10">
          <span className="min-w-0 flex-1">This review was saved from another tab or device while you were writing here, so your latest changes were not saved.</span>
          <Button
            size="sm"
            onClick={() => {
              // That version replaces this one; a new generation remounts every block on it.
              setDoc({ blocks: state.blocks, revision: state.revision, generation: doc.generation + 1 });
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
      <DocumentProvider key={doc.generation} owner={owner} initial={doc.blocks} revision={doc.revision} onState={onState}>
        <Body saving={state.kind === "saving"} />
      </DocumentProvider>
    </div>
  );
}

function Body({ saving }: { saving: boolean }) {
  const ed = useEditor();

  // Clicking the empty space under the last block continues the page, as in Notion.
  const continuePage = () => {
    const last = ed.blocks.at(-1);
    if (last?.type === "paragraph" && plain(last.text) === "") ed.focus(last.id);
    else ed.create(null, last?.id ?? null, { type: "paragraph", text: [] }, { focus: true });
  };

  return (
    // Room on the left for the margin controls, which hang outside each block.
    <div className="relative flex min-h-40 flex-col pl-12 max-md:pl-10">
      <BlockList blocks={ed.blocks} />
      <button type="button" aria-label="Continue writing" className="flex min-h-24 w-full flex-1 cursor-text items-start" onClick={continuePage}>
        {ed.blocks.length === 0 && <span className="mt-px px-0.5 py-[3px] text-left text-ink-tertiary">Write your review. Type “/” for headings, spoilers, pictures, video and links</span>}
      </button>
      <span aria-live="polite" className="absolute -top-7 right-0 text-caption text-ink-tertiary">
        {saving ? "Saving…" : ""}
      </span>
    </div>
  );
}
