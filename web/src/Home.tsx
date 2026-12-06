import { useState } from "react";
import { PenLine, Tv } from "lucide-react";
import { api, type Account } from "./api.ts";
import { libraryPath, Link, navigate, reviewPath, searchPath, useCrumbs } from "./routing.ts";
import type { LibraryEntry } from "../../src/library/shared.ts";
import { HOME_ROWS } from "../../src/discover/shared.ts";
import { EntryCard } from "@/components/entry-card.tsx";
import { PosterRow, PosterRowSkeleton } from "@/components/poster-row.tsx";
import { useLibraryKeys } from "@/lib/library-keys.ts";
import { Button, EmptyState, ErrorState, Page, PageHeader, SearchField, Section, Shelf, TextLink, useToast } from "@kujoforall/paper-ui";
import { errorMessage } from "@/lib/format.ts";
import { useResource } from "@kujoforall/paper-ui/hooks/use-resource";

const keyOf = (e: LibraryEntry) => `${e.title.kind}:${e.title.externalId}`;
/** Finished titles asked about at once: a row's worth, the latest first, not a backlog. */
const ASK_ABOUT = 8;

export function Home({ account }: { account: Account }) {
  useCrumbs([{ label: "Home" }]);
  const toast = useToast();
  const [text, setText] = useState("");
  // The whole library, split three ways below: what is on the go, what is planned, and what is finished but unreviewed.
  const { data: entries, error: watchingFailed, reload: loadWatching, setData: setEntries } = useResource((signal) => api.library(undefined, signal), []);
  const watching = entries?.filter((e) => e.status === "watching");
  const planned = entries?.filter((e) => e.status === "planned") ?? [];
  // Reviews only decide which finished titles to ask about; without them, nothing is asked.
  const { data: reviews } = useResource((signal) => api.reviews(signal), []);
  const reviewed = new Set((reviews ?? []).filter((r) => r.season === null).map((r) => `${r.title.kind}:${r.title.externalId}`));
  const toReview = reviews === undefined ? [] : (entries ?? []).filter((e) => e.status === "completed" && !reviewed.has(keyOf(e))).slice(0, ASK_ABOUT);
  const [busy, setBusy] = useState<string | null>(null);
  // Home shows a taste of Discover; if it cannot be had, Home is simply shorter.
  const { data: rows, error: rowsFailed } = useResource((signal) => api.discover(HOME_ROWS, signal), []);
  const library = useLibraryKeys();

  const next = (entry: LibraryEntry) => {
    const key = keyOf(entry);
    setBusy(key);
    api
      .watchedNext(entry.title.kind, entry.title.externalId)
      // The last episode finishes it, and it moves from Continue watching to the titles to review.
      .then((updated) => setEntries((all) => all?.map((e) => (keyOf(e) === key ? updated : e))))
      .catch((e: unknown) => toast({ tone: "error", message: errorMessage(e) }))
      .finally(() => setBusy(null));
  };

  return (
    <Page>
      <PageHeader title={`Hello, ${account.displayName.split(" ")[0]}`} />
      <form
        className="max-w-xl"
        onSubmit={(e) => {
          e.preventDefault();
          navigate(searchPath(text.trim()));
        }}
      >
        <SearchField value={text} onChange={setText} size="lg" placeholder="Search for a show or film" aria-label="Search for a show or film" />
      </form>

      <div className="mt-12 grid gap-12">
        {watchingFailed !== null ? (
          <Section title="Continue watching">
            <ErrorState compact title="What you're watching couldn't be loaded" detail={errorMessage(watchingFailed)} action={<Button size="sm" onClick={loadWatching}>Try again</Button>} />
          </Section>
        ) : watching === undefined ? (
          <PosterRowSkeleton />
        ) : watching.length === 0 ? (
          <Section title="Continue watching">
            <EmptyState compact icon={Tv} title="Nothing on the go" description="Find a show and mark the first episode watched, and it waits for you here." action={<Button onClick={() => navigate("/discover")}>Find something</Button>} />
          </Section>
        ) : (
          <Shelf
            title="Continue watching"
            itemClassName="w-32 sm:w-36"
            action={
              <TextLink variant="action" asChild>
                <Link href={libraryPath(["watching"])}>All {watching.length}</Link>
              </TextLink>
            }
          >
            {watching.map((entry) => (
              <EntryCard key={keyOf(entry)} entry={entry} busy={busy === keyOf(entry)} onNext={() => next(entry)} />
            ))}
          </Shelf>
        )}

        {toReview.length > 0 && (
          <Shelf title="Finished — how was it?" description="Rate it and say why, while it's fresh" itemClassName="w-32 sm:w-36">
            {toReview.map((entry) => (
              <EntryCard
                key={keyOf(entry)}
                entry={entry}
                action={
                  <Button size="sm" variant="ghost" className="mt-1 -ml-2 text-ink-secondary" onClick={() => navigate(reviewPath(entry.title.kind, entry.title.externalId))} aria-label={`Review ${entry.title.name}`}>
                    <PenLine />
                    Review it
                  </Button>
                }
              />
            ))}
          </Shelf>
        )}

        {planned.length > 0 && (
          <Shelf
            title="Up next on your list"
            description="What you plan to watch"
            itemClassName="w-32 sm:w-36"
            action={
              <TextLink variant="action" asChild>
                <Link href={libraryPath(["planned"])}>All {planned.length}</Link>
              </TextLink>
            }
          >
            {planned.map((entry) => (
              <EntryCard key={keyOf(entry)} entry={entry} />
            ))}
          </Shelf>
        )}

        {rowsFailed !== null ? null : rows === undefined ? (
          <PosterRowSkeleton />
        ) : (
          rows.map((row) => <PosterRow key={row.key} title={row.title} subtitle={row.subtitle} items={row.items} inLibrary={library.has} onAdd={library.add} />)
        )}
      </div>
      {rows !== undefined && rows.length > 0 && (
        <p className="mt-8">
          <TextLink variant="action" asChild>
            <Link href="/discover">More on Discover</Link>
          </TextLink>
        </p>
      )}
    </Page>
  );
}
