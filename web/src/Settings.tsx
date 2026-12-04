import { useState } from "react";
import { MonitorSmartphone, Trash2 } from "lucide-react";
import { api, type Account } from "./api.ts";
import { useCrumbs } from "./routing.ts";
import { Avatar } from "@/components/avatar.tsx";
import { Button } from "@/ui/button.tsx";

const PHRASE = "delete my account";

export function Settings({ account, onSignedOut }: { account: Account; onSignedOut: () => void }) {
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
