import { useState } from "react";
import { Clapperboard, Drama, LayoutGrid, Sparkles, Tv } from "lucide-react";
import { BROWSE_KIND_LABELS, type BrowseKind } from "../../../src/discover/shared.ts";
import { ChoiceTiles, Text, ToggleGroup, ToggleGroupItem, type ChoiceTile } from "@kujoforall/paper-ui";

/* What is being looked at, chosen in two steps: a type as tiles, then for dramas a
   country and for anime series or films. Both second rows are always there, so a
   sheet holding them keeps its height; each takes a choice only for its own type.
   Discover can show everything (`everything`, a null kind); the catalogue always
   has a kind, and its fourth tile is every series. */

type Type = "all" | "dramas" | "anime" | "films";
const KINDS: Record<"dramas" | "anime" | "films", { kind: BrowseKind; label: string }[]> = {
  dramas: [
    { kind: "kdrama", label: "🇰🇷 Korea" },
    { kind: "cdrama", label: "🇨🇳 China" },
    { kind: "jdrama", label: "🇯🇵 Japan" },
    { kind: "thai", label: "🇹🇭 Thailand" },
  ],
  anime: [
    { kind: "anime", label: "Series" },
    { kind: "anime-film", label: "Films" },
  ],
  films: [{ kind: "film", label: "Films" }],
};

const typeOf = (kind: BrowseKind | null): Type =>
  kind === null || kind === "series" ? "all" : (Object.keys(KINDS) as (keyof typeof KINDS)[]).find((t) => KINDS[t].some((k) => k.kind === kind))!;

/** What a kind is called where it is shown as the choice ("Everything" for none). */
export const kindLabel = (kind: BrowseKind | null): string => (kind === null ? "Everything" : BROWSE_KIND_LABELS[kind]);

/**
 * A draft of the choice, for a sheet: starts from `kind` each time it is reset, and
 * only becomes the page's when the sheet's own button applies it.
 */
export function useKindDraft(kind: BrowseKind | null, everything: boolean) {
  const [type, setType] = useState<Type>(typeOf(kind));
  const [chosen, setChosen] = useState<BrowseKind | null>(kind);
  const pickType = (next: Type) => {
    setType(next);
    setChosen(next === "all" ? (everything ? null : "series") : next === typeOf(kind) ? kind : KINDS[next][0]!.kind);
  };
  const reset = () => {
    setType(typeOf(kind));
    setChosen(kind);
  };
  return { type, chosen, pickType, setChosen, reset };
}

export function KindChoice({ draft, everything }: { draft: ReturnType<typeof useKindDraft>; everything: boolean }) {
  const types: ChoiceTile<Type>[] = [
    everything ? { value: "all", label: "All", icon: LayoutGrid, color: "gray" } : { value: "all", label: "Series", icon: Tv, color: "gray" },
    { value: "dramas", label: "Dramas", icon: Drama, color: "blue" },
    { value: "anime", label: "Anime", icon: Sparkles, color: "pink" },
    { value: "films", label: "Films", icon: Clapperboard, color: "orange" },
  ];
  return (
    <>
      <div className="grid gap-2">
        <Text size="sm" tone="secondary" className="font-medium">
          Type
        </Text>
        <ChoiceTiles label="Type" options={types} value={draft.type} onChange={draft.pickType} />
      </div>
      <SecondChoice label="Country" type="dramas" draft={draft} />
      <SecondChoice label="Format" type="anime" draft={draft} />
    </>
  );
}

/** A second choice that belongs to one type: chips, disabled (and none chosen) while another type is. */
function SecondChoice({ label, type, draft }: { label: string; type: "dramas" | "anime"; draft: ReturnType<typeof useKindDraft> }) {
  const on = draft.type === type;
  return (
    <div className={on ? "grid gap-2" : "grid gap-2 opacity-60"}>
      <Text size="sm" tone="secondary" className="font-medium">
        {label}
        {!on && <span className="font-normal"> · for {type}</span>}
      </Text>
      <ToggleGroup
        type="single"
        variant="secondary"
        disabled={!on}
        value={on && draft.chosen !== null ? draft.chosen : ""}
        onValueChange={(k) => k !== "" && draft.setChosen(k as BrowseKind)}
        aria-label={label}
        className="flex flex-wrap justify-start gap-2"
      >
        {KINDS[type].map((k) => (
          <ToggleGroupItem key={k.kind} value={k.kind} className="px-3">
            {k.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

/** The kinds as a menu's groups, for a filter chip on a wide screen. */
export const KIND_GROUPS: { label: string; kinds: { kind: BrowseKind; label: string }[] }[] = [
  { label: "Dramas", kinds: KINDS.dramas },
  { label: "Anime", kinds: KINDS.anime },
  { label: "Other", kinds: [...KINDS.films, { kind: "series", label: "All series" }] },
];
