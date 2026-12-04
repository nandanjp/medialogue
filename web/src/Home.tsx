import { useEffect, useState } from "react";
import { Search as SearchIcon } from "lucide-react";
import { api, type Account } from "./api.ts";
import { libraryPath, Link, navigate, searchPath, useCrumbs } from "./routing.ts";
import type { LibraryEntry } from "../../src/library/shared.ts";
import { EntryCard } from "@/components/entry-card.tsx";
import { Input } from "@/ui/input.tsx";

/** As many as fit one row at the widest layout. */
const CONTINUE = 5;

export function Home({ account }: { account: Account }) {
  useCrumbs([{ label: "Home" }]);
  const [text, setText] = useState("");
  const [watching, setWatching] = useState<LibraryEntry[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    api.library("watching").then(setWatching, () => setWatching([]));
  }, []);

  const next = (entry: LibraryEntry) => {
    const key = `${entry.title.kind}:${entry.title.externalId}`;
    setBusy(key);
    api
      .watchedNext(entry.title.kind, entry.title.externalId)
      .then((updated) => setWatching((all) => all?.map((e) => (`${e.title.kind}:${e.title.externalId}` === key ? updated : e)).filter((e) => e.status === "watching") ?? null))
      .finally(() => setBusy(null));
  };

  return (
    <div>
      <h1 className="text-title text-ink">Hello, {account.displayName.split(" ")[0]}</h1>
      <form
        className="relative mt-6 max-w-xl"
        onSubmit={(e) => {
          e.preventDefault();
          navigate(searchPath(text.trim()));
        }}
      >
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-tertiary" />
        <Input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search for a show or film" aria-label="Search for a show or film" className="h-10 pl-9 text-body" />
      </form>

      {watching !== null && (
        <section className="mt-12">
          <div className="flex items-baseline justify-between">
            <h2 className="text-heading text-ink">Continue watching</h2>
            {watching.length > CONTINUE && (
              <Link href={libraryPath(["watching"])} className="text-sm text-ink-secondary hover:text-ink">
                All {watching.length}
              </Link>
            )}
          </div>
          {watching.length === 0 ? (
            <p className="mt-3 text-ink-secondary">Nothing on the go. Search for a show and mark the first episode watched.</p>
          ) : (
            <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 @3xl:grid-cols-4 @5xl:grid-cols-5">
              {watching.slice(0, CONTINUE).map((entry) => (
                <li key={`${entry.title.kind}:${entry.title.externalId}`}>
                  <EntryCard entry={entry} busy={busy === `${entry.title.kind}:${entry.title.externalId}`} onNext={() => next(entry)} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
