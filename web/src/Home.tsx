import { useState } from "react";
import { Search as SearchIcon } from "lucide-react";
import type { Account } from "./api.ts";
import { navigate, searchPath, useCrumbs } from "./routing.ts";
import { Input } from "@/ui/input.tsx";

export function Home({ account }: { account: Account }) {
  useCrumbs([{ label: "Home" }]);
  const [text, setText] = useState("");
  return (
    <div>
      <h1 className="text-title text-ink">Hello, {account.displayName.split(" ")[0]}</h1>
      <p className="mt-2 text-ink-secondary">What are you watching? Your library and reviews will live here.</p>
      <form
        className="relative mt-8 max-w-xl"
        onSubmit={(e) => {
          e.preventDefault();
          navigate(searchPath(text.trim()));
        }}
      >
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-tertiary" />
        <Input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search for a show or film" aria-label="Search for a show or film" className="h-10 pl-9 text-body" />
      </form>
    </div>
  );
}
