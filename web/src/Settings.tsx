import { useState } from "react";
import { Check, MonitorSmartphone, Trash2 } from "lucide-react";
import { api, type Account } from "./api.ts";
import { Link, useCrumbs } from "./routing.ts";
import { handleProblem, MAX_PUBLIC_NAME, suggestHandle } from "../../src/people/shared.ts";
import { Avatar } from "@/components/avatar.tsx";
import { Button } from "@kujoforall/paper-ui";

const PHRASE = "delete my account";

type Profile = { handle: string | null; publicName: string | null };

export function Settings({ account, onSignedOut, onProfile }: { account: Account; onSignedOut: () => void; onProfile: (profile: Profile) => void }) {
  useCrumbs([{ label: "Settings" }]);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = () => {
    setBusy(true);
    setError(null);
    api
      .deleteAccount(PHRASE)
      .then(onSignedOut)
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : String(e));
        setBusy(false);
      });
  };

  return (
    <div className="max-w-2xl">
      <h1 className="text-title text-ink">Settings</h1>

      <section className="mt-10">
        <h2 className="text-h3 text-ink">Account</h2>
        <div className="mt-4 flex items-center gap-3">
          <Avatar name={account.displayName} src={account.avatarUrl} className="size-10 text-base" />
          <div className="min-w-0">
            <p className="font-medium text-ink">{account.displayName}</p>
            <p className="truncate text-sm text-ink-secondary">Signed in with Google as {account.email}</p>
          </div>
        </div>
        <Button className="mt-5" onClick={() => void api.signOutEverywhere().then(onSignedOut)}>
          <MonitorSmartphone />
          Sign out on every device
        </Button>
      </section>

      <PublicProfile account={account} onSaved={onProfile} />

      <section className="mt-14 rounded-surface p-5 shadow-[inset_0_0_0_1px_var(--danger)]">
        <h2 className="text-h3 text-danger">Delete your account</h2>
        <p className="mt-2 text-sm text-ink-secondary">
          Your library, every review and every picture you uploaded are deleted for good, straight away. There is no undo. The shows and films stay in the
          catalogue for everyone else.
        </p>
        <label className="mt-4 block text-sm text-ink-secondary">
          Type <b className="font-medium text-ink">{PHRASE}</b> to confirm
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            className="mt-1.5 block h-8 w-full max-w-xs rounded-control bg-tint-hover px-2.5 text-sm text-ink outline-none focus:bg-surface focus:shadow-[inset_0_0_0_1px_var(--danger)]"
          />
        </label>
        <Button variant="danger" className="mt-4" disabled={typed.trim().toLowerCase() !== PHRASE || busy} onClick={remove}>
          <Trash2 />
          {busy ? "Deleting" : "Delete my account"}
        </Button>
        {error !== null && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        )}
      </section>
    </div>
  );
}

const field = "mt-1.5 block h-8 w-full rounded-control bg-tint-hover px-2.5 text-sm text-ink outline-none placeholder:text-ink-tertiary hover:bg-tint-active focus:bg-surface focus:shadow-[inset_0_0_0_1px_var(--accent),0_0_0_3px_var(--accent-tint)] aria-[invalid=true]:shadow-[inset_0_0_0_1px_var(--danger)]";

/** The handle and name a person publishes under. Neither is shown anywhere until something is public. */
function PublicProfile({ account, onSaved }: { account: Account; onSaved: (profile: Profile) => void }) {
  const [handle, setHandle] = useState(account.handle ?? suggestHandle(account.displayName));
  const [name, setName] = useState(account.publicName ?? account.displayName.split(" ")[0] ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const cleaned = handle.trim().toLowerCase();
  const problem = cleaned === "" ? null : handleProblem(cleaned);
  const changed = cleaned !== (account.handle ?? "") || name.trim() !== (account.publicName ?? "");

  const save = () => {
    setBusy(true);
    setError(null);
    setSaved(false);
    api
      .saveProfile({ handle: cleaned, publicName: name.trim() })
      .then((profile) => {
        onSaved(profile);
        setSaved(true);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };

  return (
    <section className="mt-14">
      <h2 className="text-h3 text-ink">Public profile</h2>
      <p className="mt-2 text-sm text-ink-secondary">
        What readers see on reviews you make public. Your Google name, picture and email are never shown.
        {account.handle !== null && (
          <>
            {" "}
            Yours is at{" "}
            <Link href={`/@${account.handle}`} className="font-medium text-ink underline decoration-ink-tertiary underline-offset-2">
              /@{account.handle}
            </Link>
            .
          </>
        )}
      </p>
      <form
        className="mt-4 grid max-w-sm gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (problem === null && cleaned !== "" && name.trim() !== "") save();
        }}
      >
        <label className="block text-sm text-ink-secondary">
          Handle
          <span className="relative block">
            <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-ink-tertiary">@</span>
            <input value={handle} onChange={(e) => setHandle(e.target.value)} aria-invalid={problem !== null} autoComplete="off" spellCheck={false} className={`${field} pl-6`} />
          </span>
          {problem !== null && <span className="mt-1 block text-caption text-danger">{problem}</span>}
        </label>
        <label className="block text-sm text-ink-secondary">
          Name on your reviews
          <input value={name} maxLength={MAX_PUBLIC_NAME} onChange={(e) => setName(e.target.value)} className={field} />
        </label>
        <div className="flex items-center gap-3">
          <Button type="submit" variant="primary" disabled={busy || !changed || problem !== null || cleaned === "" || name.trim() === ""}>
            {busy ? "Saving" : "Save"}
          </Button>
          {saved && !changed && (
            <span className="flex items-center gap-1 text-sm text-ink-secondary">
              <Check className="size-4" /> Saved
            </span>
          )}
        </div>
        {error !== null && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </form>
    </section>
  );
}
