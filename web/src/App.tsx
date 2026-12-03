import { useEffect, useState } from "react";
import { ChevronsLeft, House, Menu } from "lucide-react";
import { AccountMenu } from "./AccountMenu.tsx";
import { api, SignedOut, type Account } from "./api.ts";
import { SignIn } from "./SignIn.tsx";
import { BrandMark } from "@/components/brand-mark.tsx";
import { ColourPicker } from "@/components/colour-picker.tsx";
import { ThemeToggle } from "@/components/theme-toggle.tsx";
import { AppShell, SidebarFrame } from "@/ui/app-shell.tsx";
import { Button } from "@/ui/button.tsx";
import { Tooltip } from "@/ui/tooltip.tsx";

type Session = { state: "checking" } | { state: "signed-out" } | { state: "signed-in"; account: Account };

export function App() {
  const [session, setSession] = useState<Session>({ state: "checking" });

  useEffect(() => {
    api
      .me()
      .then((account) => setSession({ state: "signed-in", account }))
      // Signed out is the ordinary case; anything else also lands on sign-in,
      // which is the one screen that works without the API.
      .catch((e: unknown) => {
        if (!(e instanceof SignedOut)) console.error(e);
        setSession({ state: "signed-out" });
      });
  }, []);

  // Nothing until the check answers, so a signed-in reload does not flash the sign-in screen.
  if (session.state === "checking") return null;
  if (session.state === "signed-out") return <SignIn />;

  const { account } = session;
  const leave = (end: () => Promise<void>) => () => {
    void end().finally(() => {
      window.history.replaceState({}, "", "/");
      setSession({ state: "signed-out" });
    });
  };

  return (
    <AppShell
      sidebar={({ closeSidebar }) => (
        <SidebarFrame
          label="medialogue"
          header={
            <>
              <BrandMark className="size-5 text-caption" />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">medialogue</span>
              <Tooltip content="Close sidebar" shortcut="⌘\" side="bottom">
                <Button variant="ghost" size="icon-sm" aria-label="Close sidebar" onClick={closeSidebar} className="text-ink-secondary opacity-0 transition-opacity duration-100 group-hover/sidebar:opacity-100 focus-visible:opacity-100 max-md:opacity-100">
                  <ChevronsLeft />
                </Button>
              </Tooltip>
            </>
          }
          footer={
            <>
              <ColourPicker />
              <AccountMenu account={account} onSignOut={leave(api.signOut)} onSignOutEverywhere={leave(api.signOutEverywhere)} />
            </>
          }
        >
          <ul className="mt-1 flex flex-col gap-px">
            <li>
              <a href="/" aria-current="page" className="flex h-7.5 w-full items-center gap-1.5 rounded-control bg-accent-tint px-2 text-sm font-medium text-accent-text">
                <House className="size-4" />
                Home
              </a>
            </li>
          </ul>
        </SidebarFrame>
      )}
      topbar={({ sidebarOpen, openSidebar }) => (
        <header className="flex h-11 shrink-0 items-center gap-1 px-3">
          {!sidebarOpen && (
            <Tooltip content="Open sidebar" shortcut="⌘\" side="bottom">
              <Button variant="ghost" size="icon-sm" aria-label="Open sidebar" onClick={openSidebar} className="text-ink-secondary">
                <Menu />
              </Button>
            </Tooltip>
          )}
          <span className="truncate px-1.5 text-sm text-ink-secondary">Home</span>
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </header>
      )}
    >
      <div className="mx-auto w-full max-w-[63.75rem] animate-rise-in px-5 pt-10 pb-24 sm:px-10 md:pt-14">
        <h1 className="text-title text-ink">Hello, {account.displayName.split(" ")[0]}</h1>
        <p className="mt-2 text-ink-secondary">Your library and reviews will live here.</p>
      </div>
    </AppShell>
  );
}
