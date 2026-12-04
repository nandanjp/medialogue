import { Fragment, useCallback, useEffect, useState, type ComponentType } from "react";
import { ChevronsLeft, Compass, House, LibraryBig, Menu, NotebookPen, Search as SearchIcon } from "lucide-react";
import { AccountMenu } from "./AccountMenu.tsx";
import { api, SignedOut, type Account } from "./api.ts";
import { Browse } from "./Browse.tsx";
import { CommunityReviews } from "./CommunityReviews.tsx";
import { Discover } from "./Discover.tsx";
import { Home } from "./Home.tsx";
import { Library } from "./Library.tsx";
import { ReviewPage } from "./ReviewPage.tsx";
import { Reviews } from "./Reviews.tsx";
import { CrumbsContext, Link, navigate, parseRoute, useLocation, type Crumb } from "./routing.ts";
import { Search } from "./Search.tsx";
import { PublicProfilePage, PublicReviewPage } from "./Public.tsx";
import { Settings } from "./Settings.tsx";
import { SignIn } from "./SignIn.tsx";
import { Title } from "./Title.tsx";
import { BrandMark } from "@/components/brand-mark.tsx";
import { ColourPicker } from "@/components/colour-picker.tsx";
import { ThemeToggle } from "@/components/theme-toggle.tsx";
import { cn } from "@/lib/utils.ts";
import { AppShell, SidebarFrame } from "@/ui/app-shell.tsx";
import { Button } from "@/ui/button.tsx";
import { Tooltip } from "@/ui/tooltip.tsx";

type Session = { state: "checking" } | { state: "signed-out" } | { state: "signed-in"; account: Account };

const NAV: { href: string; label: string; icon: ComponentType<{ className?: string }>; current: (page: string) => boolean }[] = [
  { href: "/", label: "Home", icon: House, current: (page) => page === "home" },
  { href: "/discover", label: "Discover", icon: Compass, current: (page) => page === "discover" || page === "browse" || page === "community" },
  { href: "/library", label: "Library", icon: LibraryBig, current: (page) => page === "library" },
  { href: "/reviews", label: "Reviews", icon: NotebookPen, current: (page) => page === "reviews" || page === "review" },
  { href: "/search", label: "Search", icon: SearchIcon, current: (page) => page === "search" || page === "title" },
];

export function App() {
  const [session, setSession] = useState<Session>({ state: "checking" });
  const { path, search } = useLocation();
  const route = parseRoute(path, search);
  const [trail, setTrail] = useState<{ path: string; crumbs: Crumb[] } | null>(null);
  const setCrumbs = useCallback((crumbs: Crumb[]) => setTrail({ path: window.location.pathname, crumbs }), []);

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

  // A new page starts at its top, as one loaded fresh would.
  useEffect(() => {
    document.querySelector("main")?.scrollTo(0, 0);
  }, [path]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        navigate("/search");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Public pages are for everyone, signed in or not, and wait for nothing.
  if (route.page === "public-review") return <PublicReviewPage handle={route.handle} slug={route.slug} signedIn={session.state === "signed-in"} />;
  if (route.page === "public-profile") return <PublicProfilePage handle={route.handle} signedIn={session.state === "signed-in"} />;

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
  const crumbs = trail !== null && trail.path === path ? trail.crumbs : [];

  return (
    <AppShell
      routeKey={path}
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
            {NAV.map((item) => {
              const here = item.current(route.page);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={here ? "page" : undefined}
                    className={cn(
                      "flex h-7.5 w-full items-center gap-1.5 rounded-control px-2 text-sm font-medium transition-colors duration-100",
                      here ? "bg-accent-tint text-accent-text" : "text-ink-secondary hover:bg-tint-hover",
                    )}
                  >
                    <item.icon className="size-4" />
                    {item.label}
                  </Link>
                </li>
              );
            })}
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
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center text-sm">
            {crumbs.map((crumb, i) => (
              <Fragment key={i}>
                {i > 0 && <span className="px-0.5 text-ink-tertiary">/</span>}
                {crumb.href === undefined ? (
                  <span aria-current={i === crumbs.length - 1 ? "page" : undefined} className="truncate px-1.5 py-0.5 text-ink-secondary">
                    {crumb.label}
                  </span>
                ) : (
                  <Link href={crumb.href} className="truncate rounded-control px-1.5 py-0.5 transition-colors duration-100 hover:bg-tint-hover">
                    {crumb.label}
                  </Link>
                )}
              </Fragment>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1 text-ink-secondary">
            <Tooltip content="Search" shortcut="⌘K" side="bottom">
              <Button variant="ghost" size="icon-sm" aria-label="Search" onClick={() => navigate("/search")}>
                <SearchIcon />
              </Button>
            </Tooltip>
            <ThemeToggle />
          </div>
        </header>
      )}
    >
      <div key={path} className="mx-auto w-full max-w-[63.75rem] animate-rise-in px-5 pt-10 pb-24 sm:px-10 md:pt-14">
        <CrumbsContext value={setCrumbs}>
          {route.page === "home" && <Home account={account} />}
          {route.page === "library" && <Library statuses={route.statuses} />}
          {route.page === "search" && <Search query={route.query} />}
          {route.page === "reviews" && <Reviews />}
          {route.page === "discover" && <Discover myHandle={account.handle} />}
          {route.page === "browse" && <Browse filters={route.filters} />}
          {route.page === "community" && <CommunityReviews myHandle={account.handle} />}
          {route.page === "settings" && (
            <Settings
              account={account}
              onProfile={(profile) => setSession({ state: "signed-in", account: { ...account, ...profile } })}
              onSignedOut={() => {
                window.history.replaceState({}, "", "/");
                setSession({ state: "signed-out" });
              }}
            />
          )}
          {route.page === "review" && <ReviewPage key={`${route.kind}:${route.id}:${route.season ?? ""}`} kind={route.kind} id={route.id} season={route.season} account={account} />}
          {route.page === "title" && <Title kind={route.kind} id={route.id} myHandle={account.handle} />}
          {route.page === "not-found" && (
            <div>
              <h1 className="text-title text-ink">Nothing here</h1>
              <p className="mt-2 text-ink-secondary">
                That address isn't a page. <Link href="/" className="underline underline-offset-2">Go home</Link>.
              </p>
            </div>
          )}
        </CrumbsContext>
      </div>
    </AppShell>
  );
}
