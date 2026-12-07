import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { BookOpen, Compass, House, LibraryBig, NotebookPen, Search as SearchIcon, Settings as SettingsIcon } from "lucide-react";
import { useGlobalSearch } from "@/lib/global-search.tsx";
import { api, SignedOut, type Account } from "./api.ts";
import { Browse } from "./Browse.tsx";
import { CommunityReviews } from "./CommunityReviews.tsx";
import { Discover } from "./Discover.tsx";
import { Home } from "./Home.tsx";
import { Library } from "./Library.tsx";
import { ReviewPage } from "./ReviewPage.tsx";
import { Reviews } from "./Reviews.tsx";
import { CrumbsContext, Link, navigate, parseRoute, reviewPath, titlePath, useLocation, type Crumb } from "./routing.ts";
import { Search } from "./Search.tsx";
import { PublicProfilePage, PublicReviewPage } from "./Public.tsx";
import { Settings } from "./Settings.tsx";
import { SignIn } from "./SignIn.tsx";
import { Person } from "./Person.tsx";
import { Season } from "./Season.tsx";
import { Title } from "./Title.tsx";
import { STATUS_LABELS, type LibraryEntry } from "../../src/library/shared.ts";
import type { ReviewSummary } from "../../src/reviews/shared.ts";
import { AppSidebar } from "@/components/app-sidebar.tsx";
import { LIBRARY_CHANGED } from "@/lib/library-events.ts";
import {
  Breadcrumbs,
  Button,
  HeaderBar,
  NotFound,
  Page,
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
  Spinner,
  Spotlight,
  TextLink,
  ThemeToggle,
  Tooltip,
  type SpotlightItem,
  useConfirm,
  useSidebar,
  useSpotlightShortcut,
} from "@kujoforall/paper-ui";

type Session = { state: "checking" } | { state: "signed-out" } | { state: "signed-in"; account: Account };


export function App() {
  const [session, setSession] = useState<Session>({ state: "checking" });
  const { path, search } = useLocation();
  const route = parseRoute(path, search);
  const [trail, setTrail] = useState<{ path: string; crumbs: Crumb[] } | null>(null);
  const setCrumbs = useCallback((crumbs: Crumb[]) => setTrail({ path: window.location.pathname, crumbs }), []);
  const [slow, setSlow] = useState(false);
  const [jumping, setJumping] = useState(false);
  // What the sidebar and ⌘K offer: the library and the reviews, read again on each page.
  const [library, setLibrary] = useState<LibraryEntry[]>([]);
  const [reviews, setReviews] = useState<ReviewSummary[]>([]);
  const signedIn = session.state === "signed-in";
  useSpotlightShortcut(() => signedIn && setJumping((open) => !open));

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
    // Nothing at all until the check is slow enough to notice; then the kit's spinner.
    const timer = window.setTimeout(() => setSlow(true), 300);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    const reload = () => void api.library().then(setLibrary, () => {});
    reload();
    api.reviews().then(setReviews, () => {});
    window.addEventListener(LIBRARY_CHANGED, reload);
    return () => window.removeEventListener(LIBRARY_CHANGED, reload);
  }, [signedIn, path]);

  // A new page starts at its top, as one loaded fresh would.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);

  const confirm = useConfirm();
  // ⌘K finds titles and people on TMDB too, with Add on titles not yet in the library.
  const finder = useGlobalSearch(jumping);
  const jumpTo: SpotlightItem[] = useMemo(
    () => [
      { key: "/", label: "Home", icon: House, group: "Go to" },
      { key: "/discover", label: "Discover", icon: Compass, group: "Go to" },
      { key: "/library", label: "Library", icon: LibraryBig, group: "Go to" },
      { key: "/reviews", label: "Reviews", icon: NotebookPen, group: "Go to" },
      { key: "/catalogue", label: "Catalogue", hint: "browse or search everything", icon: SearchIcon, group: "Go to", keywords: ["find", "search", "browse", "tmdb"] },
      { key: "/settings", label: "Settings", icon: SettingsIcon, group: "Go to", keywords: ["account", "handle", "profile"] },
      ...library.map((e) => ({ key: titlePath(e.title.kind, e.title.externalId), label: e.title.name, hint: STATUS_LABELS[e.status], icon: LibraryBig, group: "Your library" })),
      ...reviews.map((r) => ({
        key: reviewPath(r.title.kind, r.title.externalId, r.season),
        label: r.season === null ? r.title.name : `${r.title.name}, season ${r.season}`,
        hint: r.verdict || "Review",
        icon: BookOpen,
        group: "Your reviews",
      })),
    ],
    [library, reviews],
  );

  // Public pages are for everyone, signed in or not, and wait for nothing.
  if (route.page === "public-review") return <PublicReviewPage handle={route.handle} slug={route.slug} signedIn={signedIn} />;
  if (route.page === "public-profile") return <PublicProfilePage handle={route.handle} signedIn={signedIn} />;

  // Nothing until the check answers, so a signed-in reload does not flash the sign-in screen.
  if (session.state === "checking")
    return slow ? (
      <div className="grid min-h-dvh place-items-center">
        <Spinner label="Opening medialogue" />
      </div>
    ) : null;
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
    <SidebarProvider storageKey="medialogue-sidebar">
      <CloseDrawerOnNavigate path={path} />
      <AppSidebar
        account={account}
        page={route.page}
        watching={library.filter((e) => e.status === "watching")}
        onSearch={() => setJumping(true)}
        onSignOut={leave(api.signOut)}
        onSignOutEverywhere={async () => {
          const yes = await confirm({ title: "Sign out on every device?", description: "Every browser signed in to medialogue, this one too, will have to sign in again.", confirmLabel: "Sign out everywhere" });
          if (yes) leave(api.signOutEverywhere)();
        }}
      />
      <SidebarInset>
        <HeaderBar
          end={
            <>
              {/* On a phone the sidebar's search is behind the drawer. */}
              <Tooltip content="Search" shortcut="mod+k" side="bottom">
                <Button variant="ghost" size="icon-sm" aria-label="Search" onClick={() => setJumping(true)} className="md:hidden">
                  <SearchIcon />
                </Button>
              </Tooltip>
              <ThemeToggle />
            </>
          }
        >
          <SidebarTrigger />
          <Breadcrumbs crumbs={crumbs.map((c) => ({ title: c.label, href: c.href }))} link={Link} />
        </HeaderBar>
        {/* Each screen brings its own kit layout (Page, DocumentLayout, CollectionLayout, SettingsLayout). */}
        <PageFrame framed={route.page === "not-found"} key={path}>
          <CrumbsContext value={setCrumbs}>
            {route.page === "home" && <Home account={account} onSearch={() => setJumping(true)} />}
            {route.page === "library" && <Library statuses={route.statuses} />}
            {route.page === "search" && <Search query={route.query} filters={route.filters} />}
            {route.page === "reviews" && <Reviews />}
            {route.page === "discover" && <Discover kind={route.kind} myHandle={account.handle} />}
            {route.page === "browse" && <Browse filters={route.filters} onSearch={() => setJumping(true)} />}
            {route.page === "community" && <CommunityReviews key={route.kind ?? "all"} kind={route.kind} myHandle={account.handle} />}
            {route.page === "settings" && (
              <Settings
                section={route.section}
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
            {route.page === "season" && <Season id={route.id} season={route.season} />}
            {route.page === "person" && <Person id={route.id} />}
            {route.page === "not-found" && (
                <NotFound
                  description="That address isn't a page in medialogue."
                  action={
                    <Button variant="secondary" asChild>
                      <Link href="/">Go home</Link>
                    </Button>
                  }
                />
            )}
          </CrumbsContext>
        </PageFrame>
      </SidebarInset>
      <Spotlight
        open={jumping}
        onOpenChange={setJumping}
        items={jumpTo}
        onPick={(item) => navigate(item.key)}
        placeholder="Jump to a page, or find a show, film or person"
        title="Jump to or find"
        {...finder}
        empty={
          <span>
            Nothing found by that name.{" "}
            <TextLink asChild>
              <Link href="/catalogue" onClick={() => setJumping(false)}>
                Search TMDB
              </Link>
            </TextLink>{" "}
            instead.
          </span>
        }
      />
    </SidebarProvider>
  );
}

/** Screens on the kit's layouts, which bring their own page. */
/** Every screen lays out its own page from the kit; only Not found is put in one here. */
function PageFrame({ framed, children }: { framed: boolean; children: ReactNode }) {
  return framed ? <Page width="reading" className="animate-rise-in">{children}</Page> : <div className="animate-rise-in">{children}</div>;
}

/** A page chosen from the phone's drawer should be seen, not left behind it. */
function CloseDrawerOnNavigate({ path }: { path: string }) {
  const { setOpenMobile } = useSidebar();
  useEffect(() => setOpenMobile(false), [path, setOpenMobile]);
  return null;
}
