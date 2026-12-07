import { useMemo, useState } from "react";
import { LayoutGrid, List, User } from "lucide-react";
import { api, NotFound } from "./api.ts";
import { searchPath, useCrumbs } from "./routing.ts";
import { tmdbImage, type PersonDetail } from "../../src/catalog/shared.ts";
import { useAddMany } from "@/components/add-many.tsx";
import { TitleRows, useTitleView } from "@/components/title-rows.tsx";
import { TmdbCredit } from "@/components/tmdb-credit.tsx";
import { Button, IconTile, Loading, Page, RankedListSkeleton, Section, Segmented, Skeleton } from "@kujoforall/paper-ui";
import { useResource } from "@kujoforall/paper-ui/hooks/use-resource";
import { formatCount } from "@/lib/format.ts";
import { Failed, Missing } from "@/components/states.tsx";

/* A person's page (step 29): their photo, what they do, when and where they were
   born, and their story; then their work as the catalogue shows titles, each with
   the part they played (or their job), the best known first, narrowed to series or
   films. Every title is a step from adding it, or from its own page. */

type Kind = "all" | "tv" | "movie";
const BIO_LINES = 5;

function born(p: PersonDetail): string | null {
  if (p.birthday === null) return p.placeOfBirth;
  const day = new Date(`${p.birthday}T00:00:00`);
  const age = Math.floor((Date.now() - day.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
  const when = day.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
  return [`Born ${when} (${age})`, p.placeOfBirth].filter((x) => x !== null).join(" · ");
}

export function Person({ id }: { id: number }) {
  const { data: person, error, reload } = useResource((signal) => api.person(id, signal), [id]);
  useCrumbs([{ label: "Search", href: searchPath("") }, { label: person?.name ?? "…" }]);
  const [view, setView] = useTitleView();
  const [kind, setKind] = useState<Kind>("all");
  const [whole, setWhole] = useState(false);

  const credits = useMemo(() => (person === undefined ? [] : person.credits.filter((c) => kind === "all" || c.kind === kind)), [person, kind]);
  const many = useAddMany(credits);
  const has = useMemo(() => ({ tv: person?.credits.some((c) => c.kind === "tv") ?? false, movie: person?.credits.some((c) => c.kind === "movie") ?? false }), [person]);

  if (error instanceof NotFound) return <Missing title="TMDB has no such person" description="The link may be wrong." href="/search" action="Search for them" />;
  if (error !== null) return <Failed title="This person couldn't be loaded" error={error} retry={reload} />;
  if (person === undefined) return <PersonSkeleton />;

  const acting = person.department === "Acting" || person.department === "";
  const roles = new Map(person.credits.map((c) => [`${c.kind}:${c.externalId}`, c.role]));
  const bio = person.biography.trim();
  return (
    <Page width="wide">
      <div className="grid gap-12">
        <header className="flex animate-rise-in flex-col gap-6 @xl:flex-row @xl:items-start @xl:gap-8">
          <span className="aspect-[2/3] w-32 shrink-0 overflow-hidden rounded-overlay bg-tint-hover shadow-edge @xl:w-44">
            {person.profilePath === null ? (
              <span className="grid size-full place-items-center text-ink-tertiary">
                <User className="size-10" aria-hidden />
              </span>
            ) : (
              <img src={tmdbImage(person.profilePath, "w342")} alt="" className="size-full object-cover" />
            )}
          </span>
          <div className="grid min-w-0 gap-3">
            <h1 className="text-display text-ink [text-wrap:balance]">{person.name}</h1>
            <p className="text-sm text-ink-secondary">{[person.department === "" ? null : person.department, formatCount(person.credits.length, "title")].filter((x) => x !== null).join(" · ")}</p>
            {born(person) !== null && <p className="text-sm text-ink-tertiary">{born(person)}</p>}
            {bio !== "" && (
              <div className="grid max-w-[65ch] justify-items-start gap-1">
                <p className="whitespace-pre-line leading-relaxed text-ink" style={whole ? undefined : { display: "-webkit-box", WebkitLineClamp: BIO_LINES, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                  {bio}
                </p>
                {bio.length > 400 && (
                  <Button variant="link" size="sm" className="px-0" onClick={() => setWhole(!whole)}>
                    {whole ? "Less" : "Read more"}
                  </Button>
                )}
              </div>
            )}
          </div>
        </header>

        <Section
          title={acting ? "Acted in" : "Work"}
          icon={<IconTile icon={LayoutGrid} color="blue" />}
          description={kind === "all" ? undefined : formatCount(credits.length, kind === "tv" ? "series" : "film", kind === "tv" ? "series" : "films")}
          aside={
            <div className="flex flex-wrap items-center justify-end gap-2">
              {many.button}
              {has.tv && has.movie && (
                <Segmented
                  label="Show"
                  value={kind}
                  onChange={setKind}
                  options={[
                    { value: "all", label: "All" },
                    { value: "tv", label: "Series" },
                    { value: "movie", label: "Films" },
                  ]}
                />
              )}
              <Segmented
                label="View"
                value={view}
                onChange={setView}
                options={[
                  { value: "list", label: "List", icon: <List />, iconOnly: true },
                  { value: "grid", label: "Posters", icon: <LayoutGrid />, iconOnly: true },
                ]}
              />
            </div>
          }
        >
          {credits.length === 0 ? (
            <p className="text-ink-secondary">TMDB lists none.</p>
          ) : (
            <TitleRows
              label={`${person.name}'s titles`}
              items={credits}
              view={view}
              selection={many.selection}
              role={(item) => {
                const r = roles.get(`${item.kind}:${item.externalId}`);
                return r === undefined || r === "" ? null : acting ? `as ${r}` : r;
              }}
            />
          )}
        </Section>
        <TmdbCredit />
      </div>
      {many.bar}
    </Page>
  );
}

function PersonSkeleton() {
  return (
    <Page width="wide">
      <Loading label="Loading" className="grid gap-12">
        <div className="flex flex-col gap-6 @xl:flex-row">
          <Skeleton className="aspect-[2/3] w-32 rounded-overlay @xl:w-44" />
          <div className="grid flex-1 content-start gap-3">
            <Skeleton className="h-10 w-64" />
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-full max-w-xl" />
            <Skeleton className="h-4 w-4/5 max-w-lg" />
          </div>
        </div>
        <RankedListSkeleton count={5} imageShape="wide" imageSize="lg" />
      </Loading>
    </Page>
  );
}
