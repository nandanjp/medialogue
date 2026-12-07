import { useState } from "react";
import { Clock, ListTodo, PenLine, Play, Radio, Sparkles, Star, Tv } from "lucide-react";
import { api, type Account } from "./api.ts";
import { libraryPath, Link, navigate, reviewPath, searchPath, titlePath, useCrumbs } from "./routing.ts";
import { tmdbImage } from "../../src/catalog/shared.ts";
import { formatProgress, type LibraryEntry } from "../../src/library/shared.ts";
import { HOME_ROWS } from "../../src/discover/shared.ts";
import { TitleLabel } from "@/components/title-label.tsx";
import { TitleList } from "@/components/title-list.tsx";
import { useLibraryKeys } from "@/lib/library-keys.ts";
import {
  Button,
  EmptyState,
  ErrorState,
  IconTile,
  Image,
  Loading,
  Page,
  PageHeader,
  ProgressBar,
  RankedList,
  RankedListSkeleton,
  SearchField,
  Section,
  Skeleton,
  TextLink,
  Tooltip,
  useToast,
} from "@kujoforall/paper-ui";
import { errorMessage } from "@/lib/format.ts";
import { useResource } from "@kujoforall/paper-ui/hooks/use-resource";

/* Home (step 31), in Discover's manner: the show most likely to be picked up
   again, large, with its next episode a press away; beside it the rest on the go,
   each a press from its next episode too; then what is finished but not yet
   reviewed and what is planned, side by side; then a taste of Discover. Lists
   read top to bottom, as everywhere else. */

const keyOf = (e: LibraryEntry) => `${e.title.kind}:${e.title.externalId}`;
const latestFirst = (a: LibraryEntry, b: LibraryEntry) => b.updatedAt.localeCompare(a.updatedAt);
/** Finished titles asked about at once: a list's worth, the latest first, not a backlog. */
const ASK_ABOUT = 6;
const PLANNED_SHOWN = 8;
const ON_THE_GO = 6;
const BAND = "grid gap-x-10 gap-y-12 @5xl:grid-cols-[minmax(0,2fr)_minmax(20rem,1fr)]";
const PAIR = "grid gap-x-10 gap-y-12 @3xl:grid-cols-2";
const ROW_LOOKS = { "airing-kdrama": { icon: Radio, color: "green" }, "airing-anime": { icon: Sparkles, color: "pink" } } as const;

export function Home({ account }: { account: Account }) {
  useCrumbs([{ label: "Home" }]);
  const toast = useToast();
  const [text, setText] = useState("");
  // The whole library, split three ways below: what is on the go, what is planned, and what is finished but unreviewed.
  const { data: entries, error: libraryFailed, reload: loadLibrary, setData: setEntries } = useResource((signal) => api.library(undefined, signal), []);
  // Shows already under way first (the latest first), then those not yet started: the large one is the one most likely picked up again.
  const watching = entries?.filter((e) => e.status === "watching").sort((a, b) => Number(a.progress === null) - Number(b.progress === null) || latestFirst(a, b));
  const planned = (entries ?? []).filter((e) => e.status === "planned").sort(latestFirst);
  // Reviews only decide which finished titles to ask about; without them, nothing is asked.
  const { data: reviews } = useResource((signal) => api.reviews(signal), []);
  const reviewed = new Set((reviews ?? []).filter((r) => r.season === null).map((r) => `${r.title.kind}:${r.title.externalId}`));
  const toReview = reviews === undefined ? [] : (entries ?? []).filter((e) => e.status === "completed" && !reviewed.has(keyOf(e))).sort(latestFirst).slice(0, ASK_ABOUT);
  const [busy, setBusy] = useState<string | null>(null);
  // Home shows a taste of Discover; if it cannot be had, Home is simply shorter.
  const { data: rows, error: rowsFailed } = useResource((signal) => api.discover(HOME_ROWS, signal), []);
  const library = useLibraryKeys();

  const next = (entry: LibraryEntry) => {
    const key = keyOf(entry);
    setBusy(key);
    api
      .watchedNext(entry.title.kind, entry.title.externalId)
      // The last episode finishes it, and it moves from what is on the go to what to review.
      .then((updated) => setEntries((all) => all?.map((e) => (keyOf(e) === key ? updated : e))))
      .catch((e: unknown) => toast({ tone: "error", message: errorMessage(e) }))
      .finally(() => setBusy(null));
  };

  const [lead, ...rest] = watching ?? [];
  return (
    <Page width="wide">
      <PageHeader title={`Hello, ${account.displayName.split(" ")[0]}`} lead={greeting(watching?.length ?? 0, planned.length)} />
      <form
        className="max-w-xl"
        onSubmit={(e) => {
          e.preventDefault();
          navigate(searchPath(text.trim()));
        }}
      >
        <SearchField value={text} onChange={setText} size="lg" placeholder="Search for a show, film or person" aria-label="Search for a show, film or person" />
      </form>

      <div className="mt-12 grid gap-14">
        {libraryFailed !== null ? (
          <ErrorState compact title="Your library couldn't be loaded" detail={errorMessage(libraryFailed)} action={<Button size="sm" onClick={loadLibrary}>Try again</Button>} />
        ) : watching === undefined ? (
          <div className={BAND}>
            <Skeleton className="h-72 rounded-overlay @5xl:h-[24rem]" />
            <RankedListSkeleton count={4} imageShape="poster" />
          </div>
        ) : lead === undefined ? (
          <EmptyState icon={Tv} title="Nothing on the go" description="Find a show and mark the first episode watched, and it waits for you here, a press from the next one." action={<Button onClick={() => navigate("/discover")}>Find something</Button>} />
        ) : (
          <div className={BAND}>
            <UpNext entry={lead} busy={busy === keyOf(lead)} onNext={() => next(lead)} />
            <Section
              title="On the go"
              icon={<IconTile icon={Play} color="blue" />}
              aside={
                watching.length > ON_THE_GO + 1 ? (
                  <TextLink variant="action" asChild>
                    <Link href={libraryPath(["watching"])}>All {watching.length}</Link>
                  </TextLink>
                ) : undefined
              }
            >
              {rest.length === 0 ? (
                <p className="text-sm text-ink-tertiary">Just the one for now.</p>
              ) : (
                <RankedList
                  label="On the go"
                  numbered={false}
                  // Under the hero (below a laptop's width) the rows pair up; beside it, one column.
                  className="gap-x-8 @xl:grid-cols-2 @5xl:grid-cols-1"
                  imageShape="poster"
                  link={Link}
                  items={rest.slice(0, ON_THE_GO).map((e) => ({
                    key: keyOf(e),
                    href: titlePath(e.title.kind, e.title.externalId),
                    title: e.title.name,
                    image: <Image src={e.title.posterPath === null ? null : tmdbImage(e.title.posterPath, "w185")} alt="" aspect={2 / 3} className="rounded-none" />,
                    meta: <Progress entry={e} />,
                    trailing:
                      e.next !== null ? (
                        <Tooltip content={`Watched ${formatProgress(e.next)}`} side="left">
                          <Button variant="ghost" size="sm" loading={busy === keyOf(e)} onClick={() => next(e)} aria-label={`Watched ${formatProgress(e.next)} of ${e.title.name}`}>
                            +1
                          </Button>
                        </Tooltip>
                      ) : undefined,
                  }))}
                />
              )}
            </Section>
          </div>
        )}

        {toReview.length > 0 && (
          <Section title="Finished — how was it?" description="Rate it and say why, while it's fresh" icon={<IconTile icon={PenLine} color="purple" />}>
            {/* Cards in columns as wide as a card wants: one is a card, not a band with an empty middle. */}
            <ul className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))]">
              {toReview.map((e, i) => (
                <li key={keyOf(e)} className="animate-rise-in [animation-fill-mode:both]" style={{ animationDelay: `${i * 40}ms` }}>
                  <ReviewNudge entry={e} />
                </li>
              ))}
            </ul>
          </Section>
        )}

        {planned.length > 0 && (
          <Section
            title="Up next on your list"
            description="Added last, first"
            icon={<IconTile icon={ListTodo} color="gray" />}
            aside={
              planned.length > PLANNED_SHOWN ? (
                <TextLink variant="action" asChild>
                  <Link href={libraryPath(["planned"])}>All {planned.length}</Link>
                </TextLink>
              ) : undefined
            }
          >
            <RankedList
              label="Planned"
              numbered={false}
              imageShape="poster"
              link={Link}
              className="gap-x-8 @xl:grid-cols-2"
              items={planned.slice(0, PLANNED_SHOWN).map((e) => ({
                key: keyOf(e),
                href: titlePath(e.title.kind, e.title.externalId),
                title: e.title.name,
                image: <Image src={e.title.posterPath === null ? null : tmdbImage(e.title.posterPath, "w185")} alt="" aspect={2 / 3} className="rounded-none" />,
                meta: (
                  <>
                    <TitleLabel title={e.title} size="sm" />
                    {e.title.releasedOn !== null && <span className="tabular-nums">{e.title.releasedOn.slice(0, 4)}</span>}
                    {e.title.airing && <span className="text-tag-green-ink">Airing</span>}
                  </>
                ),
              }))}
            />
          </Section>
        )}

        {rowsFailed !== null ? null : (
          <div className="grid gap-6">
            <div className={PAIR}>
              {rows === undefined
                ? HOME_ROWS.map((k) => <RankedListSkeleton key={k} count={5} imageShape="wide" />)
                : rows.map((row) => {
                    const look = ROW_LOOKS[row.key as keyof typeof ROW_LOOKS] ?? { icon: Clock, color: "gray" as const };
                    return <TitleList key={row.key} title={row.title} subtitle={row.subtitle} icon={look.icon} color={look.color} items={row.items.slice(0, 6)} inLibrary={library.has} onAdd={library.add} />;
                  })}
            </div>
            {rows !== undefined && rows.length > 0 && (
              <TextLink variant="action" asChild>
                <Link href="/discover">More on Discover</Link>
              </TextLink>
            )}
          </div>
        )}
      </div>
    </Page>
  );
}

/** A line under the greeting: what is waiting, in a few words. */
function greeting(watching: number, planned: number): string {
  if (watching === 0 && planned === 0) return "Find something to watch, and keep track of it here.";
  const parts = [watching > 0 ? `${watching} on the go` : null, planned > 0 ? `${planned} on your list` : null].filter((x) => x !== null);
  return `${parts.join(", ")}.`;
}

/** How far along: the episode reached, and a bar of the whole. */
function Progress({ entry: e }: { entry: LibraryEntry }) {
  return (
    <>
      <span className="tabular-nums">{e.progress === null ? "Not started" : formatProgress(e.progress)}</span>
      {e.totalEpisodes > 0 && (
        <span className="flex basis-full items-center gap-2 pt-1">
          <ProgressBar size="sm" value={e.watchedEpisodes} max={e.totalEpisodes} label={`${e.title.name}: episodes watched`} className="w-24" />
          <span className="text-ink-tertiary tabular-nums">
            {e.watchedEpisodes} of {e.totalEpisodes}
          </span>
        </span>
      )}
    </>
  );
}

/** The show most likely picked up again, large over its still, with its next episode a press away. */
function UpNext({ entry, busy, onNext }: { entry: LibraryEntry; busy: boolean; onNext: () => void }) {
  // The library knows the poster only; the still and the story come from the title.
  const { data: title } = useResource((signal) => api.title(entry.title.kind, entry.title.externalId, signal), [entry.title.kind, entry.title.externalId]);
  const picture = title?.backdropPath ?? null;
  return (
    <section aria-label={`Continue watching: ${entry.title.name}`} className="dark relative isolate animate-rise-in overflow-hidden rounded-overlay bg-tint-hover shadow-edge @5xl:min-h-[24rem]">
      {title === undefined ? (
        <Loading label="Loading">
          <Skeleton className="absolute inset-0 rounded-none" />
        </Loading>
      ) : (
        picture !== null && <Image src={tmdbImage(picture, "w1280")} alt="" className="absolute inset-0 h-full w-full rounded-none [&_img]:h-full [&_img]:object-cover" />
      )}
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/50 to-black/10" />
      <div className="relative grid min-h-72 content-end gap-3 p-5 sm:p-7 @5xl:min-h-[24rem]">
        <p className="text-caption font-medium tracking-wide text-on-media-ink/80 uppercase">Continue watching</p>
        <h2 className="max-w-2xl text-title text-on-media-ink [text-wrap:balance]">{entry.title.name}</h2>
        <p className="flex flex-wrap items-center gap-2.5 text-sm text-on-media-ink/90">
          <TitleLabel title={entry.title} size="sm" />
          <span className="tabular-nums">{entry.progress === null ? "Not started" : `At ${formatProgress(entry.progress)}`}</span>
          {entry.totalEpisodes > 0 && (
            <span className="flex items-center gap-2">
              <ProgressBar size="sm" value={entry.watchedEpisodes} max={entry.totalEpisodes} label="Episodes watched" className="w-28" />
              <span className="tabular-nums text-on-media-ink/75">
                {entry.watchedEpisodes} of {entry.totalEpisodes}
              </span>
            </span>
          )}
        </p>
        {title !== undefined && title.overview !== "" && <p className="line-clamp-2 max-w-2xl text-sm text-on-media-ink/85 max-sm:hidden">{title.overview}</p>}
        <div className="mt-1 flex flex-wrap gap-2">
          {entry.next !== null && (
            <Button variant="primary" loading={busy} onClick={onNext}>
              <Play />
              Watched {formatProgress(entry.next)}
            </Button>
          )}
          <Button variant="secondary" asChild>
            <Link href={titlePath(entry.title.kind, entry.title.externalId)}>Open</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

/** A finished title asking to be reviewed: its poster, when it was finished, five stars to start with, and Review. */
function ReviewNudge({ entry: e }: { entry: LibraryEntry }) {
  const go = () => navigate(reviewPath(e.title.kind, e.title.externalId));
  return (
    <div className="flex h-full items-center gap-4 rounded-surface bg-surface-sunken p-3 shadow-edge">
      <Link href={titlePath(e.title.kind, e.title.externalId)} className="aspect-[2/3] w-14 shrink-0 overflow-hidden rounded-small bg-tint-hover">
        {e.title.posterPath !== null && <img src={tmdbImage(e.title.posterPath, "w185")} alt="" className="size-full object-cover" />}
      </Link>
      <div className="grid min-w-0 flex-1 gap-1">
        <Link href={titlePath(e.title.kind, e.title.externalId)} className="truncate font-medium text-ink hover:underline">
          {e.title.name}
        </Link>
        <p className="flex flex-wrap items-center gap-2 text-caption text-ink-tertiary">
          <TitleLabel title={e.title} size="sm" />
          {e.finishedAt !== null && <span>Finished {new Date(e.finishedAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>}
        </p>
        {/* Stars to start with: any of them opens the review, to rate it there. */}
        <div className="flex gap-0.5 pt-0.5" role="group" aria-label={`Rate ${e.title.name}`}>
          {Array.from({ length: 5 }, (_, i) => (
            <button key={i} type="button" onClick={go} aria-label={`${i + 1} of 5`} className="peer text-ink-disabled transition-colors hover:text-tag-yellow-ink [&:has(~button:hover)]:text-tag-yellow-ink">
              <Star className="size-4 fill-current" />
            </button>
          ))}
        </div>
      </div>
      <Button size="sm" variant="secondary" onClick={go} aria-label={`Review ${e.title.name}`}>
        Review
      </Button>
    </div>
  );
}
