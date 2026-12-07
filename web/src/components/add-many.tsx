import { useMemo, useState } from "react";
import { Check, CircleCheck, CirclePause, CirclePlay, CircleX, Clock, ListChecks, X } from "lucide-react";
import { api } from "../api.ts";
import { Link, libraryPath } from "../routing.ts";
import { labelFor, tmdbImage, type SearchResult } from "../../../src/catalog/shared.ts";
import { STATUS_LABELS, type Status } from "../../../src/library/shared.ts";
import { libraryChanged } from "@/lib/library-events.ts";
import { useLibraryKeys } from "@/lib/library-keys.ts";
import { Button, ChoiceTiles, ProgressBar, SelectionBar, StepDialog, type ChoiceTile } from "@kujoforall/paper-ui";
import { useSelection, type Selection } from "@kujoforall/paper-ui/hooks/use-selection";
import { useMediaQuery } from "@kujoforall/paper-ui/hooks/use-media-query";
import { errorMessage } from "@/lib/format.ts";

/* Adding several titles at once (step 30), anywhere titles are listed: Select
   puts a tick box on each title not yet in the library; a bar counts what is
   picked; Add opens three steps: which list, a look over what is going in (any
   can be taken out), then the adding itself, one after another with a bar
   showing how far, and what did not go in, said. */

const keyOf = (r: Pick<SearchResult, "kind" | "externalId">) => `${r.kind}:${r.externalId}`;
const STEPS = ["List", "Review", "Add"] as const;
/** Posters shown on the first step; past these, a count. */
const POSTERS = 11;
/** What each list means, beside it, so the choice is made knowing. */
const MEANS: Record<Status, string> = {
  planned: "For later; nothing tracked yet",
  watching: "On the go, from the first episode",
  completed: "Seen them through",
  on_hold: "Started, set aside for now",
  dropped: "Not for you after all",
};

const LISTS: ChoiceTile<Status>[] = [
  { value: "planned", label: STATUS_LABELS.planned, description: MEANS.planned, icon: Clock, color: "gray" },
  { value: "watching", label: STATUS_LABELS.watching, description: MEANS.watching, icon: CirclePlay, color: "blue" },
  { value: "completed", label: STATUS_LABELS.completed, description: MEANS.completed, icon: CircleCheck, color: "green" },
  { value: "on_hold", label: STATUS_LABELS.on_hold, description: MEANS.on_hold, icon: CirclePause, color: "yellow" },
  { value: "dropped", label: STATUS_LABELS.dropped, description: MEANS.dropped, icon: CircleX, color: "red" },
];

export type AddMany = {
  /** Null while not selecting; hand it to TitleRows. */
  selection: Selection | null;
  /** Select, or Cancel while selecting: for the page's toolbar. */
  button: React.ReactNode;
  /** The selection bar and the dialog: anywhere on the page. */
  bar: React.ReactNode;
};

export function useAddMany(items: SearchResult[]): AddMany {
  const library = useLibraryKeys();
  // Only what is not in the library yet can be picked.
  const open = useMemo(() => items.filter((r) => !library.has(r.kind, r.externalId)), [items, library]);
  const { selection, start, stop } = useSelection(open.map(keyOf));
  const [dialog, setDialog] = useState(false);
  const picked = useMemo(() => (selection === null ? [] : items.filter((r) => selection.ids.has(keyOf(r)))), [items, selection]);

  const button = (
    <Button variant={selection === null ? "secondary" : "ghost"} size="sm" onClick={selection === null ? start : stop}>
      {selection === null ? <ListChecks /> : <X />}
      {/* The icon alone on a phone, where the toolbar has no room for the word; still named for a screen reader. */}
      <span className="max-sm:sr-only">{selection === null ? "Select" : "Cancel"}</span>
    </Button>
  );
  const bar =
    selection === null ? null : (
      <>
        {/* Room under the list, so its last rows can be scrolled clear of the bar. */}
        <div aria-hidden className="h-20" />
        <SelectionBar count={picked.length} noun="title" empty="Tick the titles to add" onDone={stop}>
          <Button size="sm" variant="primary" disabled={picked.length === 0} onClick={() => setDialog(true)}>
            Add to library…
          </Button>
        </SelectionBar>
        <AddDialog
          open={dialog}
          onOpenChange={setDialog}
          picked={picked}
          drop={(r) => selection.toggle(keyOf(r), false)}
          finished={() => {
            setDialog(false);
            stop();
          }}
        />
      </>
    );
  return { selection, button, bar };
}

function AddDialog({
  open,
  onOpenChange,
  picked,
  drop,
  finished,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  picked: SearchResult[];
  drop: (r: SearchResult) => void;
  finished: () => void;
}) {
  const [step, setStep] = useState(0);
  const phone = useMediaQuery("(max-width: 39.99rem)");
  const [list, setList] = useState<Status>("planned");
  const [done, setDone] = useState(0);
  const [failed, setFailed] = useState<{ name: string; why: string }[]>([]);
  const [adding, setAdding] = useState(false);
  const total = picked.length;

  const reset = () => {
    setStep(0);
    setDone(0);
    setFailed([]);
    setAdding(false);
  };

  const add = async () => {
    setStep(2);
    setAdding(true);
    const missed: { name: string; why: string }[] = [];
    // One after another: a dozen at once would trip the server's limits and say little about which failed.
    for (const [i, r] of picked.entries()) {
      try {
        await api.setEntry(r.kind, r.externalId, list);
      } catch (e) {
        missed.push({ name: r.name, why: errorMessage(e) });
      }
      setDone(i + 1);
    }
    setFailed(missed);
    setAdding(false);
    libraryChanged();
  };

  const added = done - failed.length;
  return (
    <StepDialog
      // Smaller than the kit's (made for a batch of files): a list choice and a wall of posters.
      className="h-[min(36rem,90dvh)] max-w-3xl"
      open={open}
      onOpenChange={(next) => {
        if (adding) return;
        onOpenChange(next);
        if (!next) {
          if (step === 2) finished();
          reset();
        }
      }}
      steps={STEPS}
      step={step}
      title={step === 0 ? `Add ${total} ${total === 1 ? "title" : "titles"} to…` : step === 1 ? `Into ${STATUS_LABELS[list]}` : adding ? "Adding" : failed.length === 0 ? "Added" : "Added, mostly"}
      description={step === 0 ? "Every title goes into the same list; change any of them later on its own page." : step === 1 ? "Take out any that should not go in." : undefined}
      banner={step === 2 ? <ProgressBar value={done} max={total} label="Adding" valueText={`${done} of ${total}`} /> : undefined}
      footer={
        step === 0 ? (
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => setStep(1)}>
              Next
            </Button>
          </>
        ) : step === 1 ? (
          <>
            <Button variant="ghost" onClick={() => setStep(0)}>
              Back
            </Button>
            <Button variant="primary" disabled={total === 0} onClick={() => void add()}>
              Add {total}
            </Button>
          </>
        ) : (
          <Button
            variant="primary"
            disabled={adding}
            onClick={() => {
              finished();
              reset();
            }}
          >
            Done
          </Button>
        )
      }
    >
      {step === 0 && (
        // Lists down one side, each with its few words; on the other, the wall of what is going in.
        <div className="grid gap-6 sm:grid-cols-[16rem_minmax(0,1fr)] sm:gap-8">
          {/* On a phone, five described rows would push the posters out of sight: tiles there, three over two. */}
          <ChoiceTiles label="List" layout={phone ? "tiles" : "list"} options={phone ? LISTS.map(({ description: _, ...o }) => o) : LISTS} value={list} onChange={setList} className={phone ? "grid-flow-row grid-cols-3" : undefined} />
          <div className="grid content-start gap-3">
            <p className="text-caption font-medium uppercase tracking-wide text-ink-tertiary">Going in · {total}</p>
            <ul className="grid grid-cols-5 gap-2 sm:grid-cols-4">
              {picked.slice(0, POSTERS).map((r, i) => (
                <li key={keyOf(r)} title={r.name} className="aspect-[2/3] animate-rise-in overflow-hidden rounded-small bg-tint-hover shadow-edge [animation-fill-mode:both]" style={{ animationDelay: `${i * 30}ms` }}>
                  {r.posterPath !== null ? (
                    <img src={tmdbImage(r.posterPath, "w185")} alt={r.name} className="size-full object-cover" />
                  ) : (
                    <span className="grid size-full place-items-center p-1 text-center text-micro text-ink-tertiary">{r.name}</span>
                  )}
                </li>
              ))}
              {picked.length > POSTERS && <li className="grid aspect-[2/3] place-items-center rounded-small bg-tint-hover text-sm text-ink-secondary tabular-nums">+{picked.length - POSTERS}</li>}
            </ul>
          </div>
        </div>
      )}
      {step === 1 && (
        <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
          {picked.map((r) => (
            <li key={keyOf(r)} className="flex items-center gap-3 rounded-control px-1 py-1.5">
              <span className="aspect-[2/3] w-9 shrink-0 overflow-hidden rounded-small bg-tint-hover">
                {r.posterPath !== null && <img src={tmdbImage(r.posterPath, "w185")} alt="" className="size-full object-cover" />}
              </span>
              <span className="grid min-w-0 flex-1">
                <span className="truncate text-sm font-medium text-ink">{r.name}</span>
                <span className="text-caption text-ink-tertiary">{[labelFor(r), r.year].filter((x) => x !== null).join(" · ")}</span>
              </span>
              <Button variant="ghost" size="icon-sm" aria-label={`Take out ${r.name}`} onClick={() => drop(r)}>
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {step === 2 && (
        <div className="grid gap-3" aria-live="polite">
          <p className="text-ink">
            {adding
              ? `Adding ${done + 1 > total ? total : done + 1} of ${total}…`
              : `${added} ${added === 1 ? "title" : "titles"} added to ${STATUS_LABELS[list]}.`}
          </p>
          {!adding && added > 0 && (
            <ul className="flex flex-wrap gap-2">
              {picked
                .filter((r) => !failed.some((f) => f.name === r.name))
                .slice(0, POSTERS)
                .map((r, i) => (
                  <li key={keyOf(r)} title={r.name} className="relative aspect-[2/3] w-16 animate-rise-in overflow-hidden rounded-small bg-tint-hover shadow-edge [animation-fill-mode:both]" style={{ animationDelay: `${i * 40}ms` }}>
                    {r.posterPath !== null && <img src={tmdbImage(r.posterPath, "w185")} alt={r.name} className="size-full object-cover" />}
                    <span className="absolute right-1 bottom-1 grid size-5 place-items-center rounded-full bg-tag-green-ink text-white shadow-popover">
                      <Check className="size-3" aria-hidden />
                    </span>
                  </li>
                ))}
            </ul>
          )}
          {!adding && added > 0 && (
            <Link
              href={libraryPath([list])}
              onClick={() => {
                finished();
                reset();
              }}
              className="justify-self-start text-sm font-medium text-accent-text hover:underline">
              Open {STATUS_LABELS[list]} in your library
            </Link>
          )}
          {failed.length > 0 && (
            <div className="grid gap-1 rounded-control bg-tag-red-bg p-3 text-sm">
              <p className="font-medium text-tag-red-ink">Not added:</p>
              <ul className="grid gap-0.5 text-ink-secondary">
                {failed.map((f) => (
                  <li key={f.name}>
                    {f.name}: {f.why}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </StepDialog>
  );
}
