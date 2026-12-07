import { useMemo, useState } from "react";
import { Check, Copy, Globe, LayoutGrid, List, Lock, MonitorSmartphone, Palette, Play, Star, Trash2, User, UserRound } from "lucide-react";
import { api, type Account } from "./api.ts";
import { Link, navigate, settingsPath, useCrumbs, type SettingsSection as SettingsPart } from "./routing.ts";
import { labelFor, tmdbImage } from "../../src/catalog/shared.ts";
import { LABEL_COLOURS } from "@/components/title-label.tsx";
import { useTitleView } from "@/components/title-rows.tsx";
import { useResource } from "@kujoforall/paper-ui/hooks/use-resource";
import { handleProblem, MAX_PUBLIC_NAME, suggestHandle } from "../../src/people/shared.ts";
import {
  AccentSwatches,
  Avatar,
  Badge,
  Button,
  Callout,
  ChoiceTiles,
  Field,
  IconTile,
  Input,
  ProgressBar,
  Page,
  PageHeader,
  TabNav,
  type TabNavItem,
  SettingsSection,
  Skeleton,
  StatTile,
  Switch,
  TextLink,
  ThemePicker,
  useConfirm,
  useToast,
} from "@kujoforall/paper-ui";
import { errorMessage } from "@/lib/format.ts";

const PHRASE = "delete my account";

type Profile = { handle: string | null; publicName: string | null };

const SECTIONS: TabNavItem[] = [
  { value: "account", label: "Account", href: settingsPath("account"), icon: User },
  { value: "profile", label: "Public profile", href: settingsPath("profile"), icon: Globe },
  { value: "appearance", label: "Appearance", href: settingsPath("appearance"), icon: Palette },
];

/* Settings as the app's other pages are: the kit's Page under its header, the
   parts as the kit's TabNav, each part an address of its own (/settings,
   /settings/profile, /settings/appearance), so Back and a shared link land on it. */
export function Settings({ section, account, onSignedOut, onProfile }: { section: SettingsPart; account: Account; onSignedOut: () => void; onProfile: (profile: Profile) => void }) {
  useCrumbs(section === "account" ? [{ label: "Settings" }] : [{ label: "Settings", href: settingsPath("account") }, { label: SECTIONS.find((s) => s.value === section)!.label as string }]);
  return (
    <Page width="wide">
      <PageHeader title="Settings" lead="Your account, how you appear on public reviews, and how medialogue looks." />
      <TabNav items={SECTIONS} current={section} label="Settings" link={Link} className="mb-8" />
      {/* Keyed by the part, so a new one plays in. */}
      <div key={section} className="animate-fade-in">
        {section === "account" && <AccountSection account={account} onSignedOut={onSignedOut} toProfile={() => navigate(settingsPath("profile"))} />}
        {section === "profile" && <PublicProfile account={account} onSaved={onProfile} />}
        {section === "appearance" && <Appearance />}
      </div>
    </Page>
  );
}

function AccountSection({ account, onSignedOut, toProfile }: { account: Account; onSignedOut: () => void; toProfile: () => void }) {
  const confirm = useConfirm();
  const toast = useToast();
  const fail = (e: unknown) => toast({ tone: "error", message: errorMessage(e) });
  const library = useResource((signal) => api.library(undefined, signal), []);
  const reviews = useResource((signal) => api.reviews(signal), []);

  const signOutEverywhere = async () => {
    const yes = await confirm({ title: "Sign out on every device?", description: "Every browser signed in to medialogue, this one too, will have to sign in again.", confirmLabel: "Sign out everywhere" });
    if (yes) api.signOutEverywhere().then(onSignedOut, fail);
  };
  const remove = async () => {
    const yes = await confirm({
      title: "Delete your account?",
      description: "Your library, every review and every picture you uploaded are deleted for good, straight away. The shows and films stay in the catalogue for everyone else.",
      confirmLabel: "Delete my account",
      danger: true,
      typeToConfirm: PHRASE,
    });
    if (yes) api.deleteAccount(PHRASE).then(onSignedOut, fail);
  };

  const entries = library.data ?? [];
  // Enough to tile the banner: a small library's posters repeat.
  const own = entries.filter((e) => e.title.posterPath !== null);
  const posters = own.length === 0 ? [] : Array.from({ length: 24 }, (_, i) => own[i % own.length]!);
  const count = (s: string) => entries.filter((e) => e.status === s).length;
  const episodes = entries.reduce((n, e) => n + e.watchedEpisodes, 0);
  const published = (reviews.data ?? []).filter((r) => r.visibility === "public").length;
  // What the library is made of, by kind: the largest first.
  const kinds = useMemo(() => {
    const by = new Map<string, number>();
    for (const e of library.data ?? []) by.set(labelFor(e.title), (by.get(labelFor(e.title)) ?? 0) + 1);
    return [...by].sort((a, b) => b[1] - a[1]);
  }, [library.data]);

  return (
    <div className="grid gap-10">
      {/* Who you are, over a wall of your own posters. */}
      <section aria-label="You" className="relative isolate overflow-hidden rounded-overlay bg-surface-sunken shadow-edge">
        {posters.length > 0 && (
          <div aria-hidden className="absolute inset-0 -z-10 grid grid-cols-8 content-start gap-1 opacity-45 @3xl:grid-cols-12">
            {posters.map((e, i) => (
              <img key={i} src={tmdbImage(e.title.posterPath!, "w185")} alt="" className="aspect-[2/3] w-full object-cover" />
            ))}
          </div>
        )}
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-surface via-surface/75 to-surface/0" />
        <div className="flex flex-col gap-5 p-6 pt-20 @xl:flex-row @xl:items-end @xl:p-8 @xl:pt-24">
          <Avatar name={account.displayName} src={account.avatarUrl} size="lg" className="size-20 text-h2 shadow-popover ring-4 ring-surface" />
          <div className="grid min-w-0 flex-1 gap-1.5">
            <h3 className="truncate text-title text-ink">{account.displayName}</h3>
            <p className="text-sm text-ink-secondary">Signed in with Google as {account.email}</p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {account.handle !== null ? (
                <Badge color="green">
                  <Globe />@{account.handle}
                </Badge>
              ) : (
                <Button size="sm" variant="secondary" onClick={toProfile}>
                  <Globe />
                  Choose a public handle
                </Button>
              )}
              <Badge>
                <Lock />
                Your library is private
              </Badge>
            </div>
          </div>
        </div>
      </section>

      <SettingsSection title="Your watching" description="Everything you have tracked here, at a glance." className="mb-0">
        {library.data === undefined ? (
          <div className="mt-4 grid grid-cols-2 gap-3 @3xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-20 rounded-surface" />
            ))}
          </div>
        ) : (
          <div className="mt-4 grid gap-6">
            <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-4">
              <StatTile label="In your library" value={entries.length} note={`${count("planned")} planned`} />
              <StatTile label="Watching" value={count("watching")} note={`${episodes.toLocaleString()} episodes watched`} />
              <StatTile label="Completed" value={count("completed")} note={count("dropped") > 0 ? `${count("dropped")} dropped` : "None dropped"} />
              <StatTile label="Reviews" value={(reviews.data ?? []).length} note={`${published} public`} />
            </div>
            {kinds.length > 0 && (
              <div className="grid gap-2.5">
                <p className="text-sm font-medium text-ink-secondary">What you watch</p>
                {/* One bar, each kind its share in its own colour. */}
                <div className="flex h-2.5 overflow-hidden rounded-full bg-tint-hover" role="img" aria-label={kinds.map(([k, n]) => `${k} ${n}`).join(", ")}>
                  {kinds.map(([k, n]) => (
                    <span key={k} style={{ width: `${(n / entries.length) * 100}%`, backgroundColor: `var(--tag-${LABEL_COLOURS[k] ?? "gray"}-ink)` }} />
                  ))}
                </div>
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-secondary">
                  {kinds.map(([k, n]) => (
                    <li key={k} className="flex items-center gap-1.5">
                      <span className="size-2 rounded-full" style={{ backgroundColor: `var(--tag-${LABEL_COLOURS[k] ?? "gray"}-ink)` }} />
                      {k}
                      <span className="text-ink-tertiary tabular-nums">{n}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </SettingsSection>

      <div className="grid gap-4 @3xl:grid-cols-2">
        <div className="grid content-start gap-3 rounded-surface p-5 shadow-edge">
          <IconTile icon={MonitorSmartphone} color="blue" />
          <div className="grid gap-1">
            <p className="font-medium text-ink">Sessions</p>
            <p className="text-sm text-ink-secondary">Signed in somewhere you shouldn't be? End every session at once, this one too.</p>
          </div>
          <div>
            <Button onClick={() => void signOutEverywhere()}>Sign out on every device</Button>
          </div>
        </div>
        <div className="grid content-start gap-3 rounded-surface bg-tag-red-bg/40 p-5 shadow-[inset_0_0_0_1px_var(--tag-red-bg)]">
          <IconTile icon={Trash2} color="red" />
          <div className="grid gap-1">
            <p className="font-medium text-ink">Delete your account</p>
            <p className="text-sm text-ink-secondary">Your library, reviews and uploads go, for good. There is no undo.</p>
          </div>
          <div>
            <Button variant="danger" onClick={() => void remove()}>
              Delete account
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The handle and name a person publishes under. Neither is shown anywhere until something is public. */
function PublicProfile({ account, onSaved }: { account: Account; onSaved: (profile: Profile) => void }) {
  const toast = useToast();
  const [handle, setHandle] = useState(account.handle ?? suggestHandle(account.displayName));
  const [name, setName] = useState(account.publicName ?? account.displayName.split(" ")[0] ?? "");
  const [busy, setBusy] = useState(false);
  const cleaned = handle.trim().toLowerCase();
  const problem = cleaned === "" ? null : handleProblem(cleaned);
  const changed = cleaned !== (account.handle ?? "") || name.trim() !== (account.publicName ?? "");
  const valid = problem === null && cleaned !== "" && name.trim() !== "";

  const save = () => {
    setBusy(true);
    api
      .saveProfile({ handle: cleaned, publicName: name.trim() })
      .then((profile) => {
        onSaved(profile);
        toast({ tone: "done", message: "Profile saved" });
      })
      .catch((e: unknown) => toast({ tone: "error", message: errorMessage(e) }))
      .finally(() => setBusy(false));
  };

  return (
    <SettingsSection
      title="Public profile"
      description={
        <>
          What readers see on reviews you make public. Your Google name, picture and email are never shown.
          {account.handle !== null && (
            <>
              {" "}
              Yours is at{" "}
              <TextLink asChild>
                <Link href={`/@${account.handle}`}>/@{account.handle}</Link>
              </TextLink>
              .
            </>
          )}
        </>
      }
    >
      <div className="mt-4 grid gap-8 @3xl:grid-cols-[minmax(0,1fr)_20rem]">
      <form
        className="grid content-start gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid && changed) save();
        }}
      >
        {account.handle === null && <Callout tone="info">Choose a handle and a name to publish reviews. Nothing is public until you publish something.</Callout>}
        <Field label="Handle" error={problem ?? undefined} hint="3 to 30 lowercase letters, digits or _, starting with a letter. It's in your public links.">
          <Input value={handle} onChange={(e) => setHandle(e.target.value)} start={<span className="pl-2.5 text-ink-tertiary">@</span>} autoComplete="off" spellCheck={false} />
        </Field>
        <Field label="Name on your reviews">
          <Input value={name} maxLength={MAX_PUBLIC_NAME} onChange={(e) => setName(e.target.value)} start={<UserRound className="ml-2.5 size-4 text-ink-tertiary" />} />
        </Field>
        <div>
          <Button type="submit" variant="primary" loading={busy} disabled={!changed || !valid}>
            Save
          </Button>
        </div>
      </form>
      <ProfilePreview handle={cleaned === "" ? null : cleaned} name={name.trim()} live={account.handle !== null && !changed} />
      </div>
    </SettingsSection>
  );
}

/** How a public review is signed, as readers will see it, kept in step with the form as it is typed. */
function ProfilePreview({ handle, name, live }: { handle: string | null; name: string; live: boolean }) {
  const toast = useToast();
  const { data: reviews } = useResource((signal) => api.reviews(signal), []);
  const latest = reviews?.[0];
  const url = handle === null ? null : `${window.location.origin}/@${handle}`;
  return (
    <aside aria-label="How readers see you" className="grid content-start gap-3">
      <div className="flex items-center justify-between">
        <p className="text-caption font-medium uppercase tracking-wide text-ink-tertiary">How readers see you</p>
        {live ? <Badge color="green">Live</Badge> : <Badge>Not saved</Badge>}
      </div>
      <div className="overflow-hidden rounded-surface bg-surface shadow-popover">
        <div className="relative aspect-[21/9] bg-tint-hover">
          {latest !== undefined && latest.title.posterPath !== null && <img src={tmdbImage(latest.title.posterPath, "w342")} alt="" className="size-full object-cover opacity-80" />}
        </div>
        <div className="grid gap-2 p-4">
          <p className="font-semibold text-ink">{latest?.title.name ?? "A title you review"}</p>
          {latest?.rating != null && (
            <p className="flex gap-0.5 text-tag-yellow-ink" aria-label={`${latest.rating} of 5`}>
              {Array.from({ length: 5 }, (_, i) => (
                <Star key={i} className={i < Math.round(latest.rating!) ? "size-3.5 fill-current" : "size-3.5 opacity-30"} />
              ))}
            </p>
          )}
          <p className="line-clamp-2 text-sm text-ink-secondary">{latest?.verdict || "Your verdict, in a line."}</p>
          <div className="mt-1 flex items-center gap-2 border-t border-hairline pt-3">
            <span className="grid size-6 place-items-center rounded-full bg-accent-tint text-caption font-medium text-accent-text">{(name || "?")[0]!.toUpperCase()}</span>
            <span className="min-w-0 truncate text-sm">
              <span className="font-medium text-ink">{name || "Your name"}</span>
              <span className="text-ink-tertiary"> · @{handle ?? "handle"}</span>
            </span>
          </div>
        </div>
      </div>
      {url !== null && live && (
        <div className="flex items-center gap-2 rounded-control bg-surface-sunken px-3 py-2 text-sm">
          <span className="min-w-0 flex-1 truncate text-ink-secondary">{url.replace(/^https?:\/\//, "")}</span>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Copy your profile's link"
            onClick={() => void navigator.clipboard.writeText(url).then(() => toast({ tone: "done", message: "Link copied" }))}
          >
            <Copy />
          </Button>
        </div>
      )}
    </aside>
  );
}

function Appearance() {
  const [view, setView] = useTitleView();
  return (
    <div className="grid gap-12 [&>section]:mb-0">
      <SettingsSection title="Theme" description="Kept in this browser.">
        <ThemePicker className="mt-4 max-w-xl" />
      </SettingsSection>
      <SettingsSection title="Colour" description="The accent on buttons, links and what's chosen, and a wash over every surface. The sidebar's Colour follows.">
        <div className="mt-4 grid gap-8 @3xl:grid-cols-[minmax(0,1fr)_18rem]">
          <AccentSwatches />
          <Sample />
        </div>
      </SettingsSection>
      <SettingsSection title="Lists" description="How the catalogue, search and people's work show titles at first. Each list can still switch.">
        <ChoiceTiles
          className="mt-4 max-w-md"
          layout="list"
          label="Lists show as"
          value={view}
          onChange={setView}
          options={[
            { value: "list", label: "A ranked list", description: "Stills, facts and a line of story", icon: List, color: "blue" },
            { value: "grid", label: "Posters", description: "A wall of covers", icon: LayoutGrid, color: "purple" },
          ]}
        />
      </SettingsSection>
    </div>
  );
}

/** The accent at work: what changes when another colour is chosen. */
function Sample() {
  const [on, setOn] = useState(true);
  return (
    <div aria-label="Preview" role="group" className="grid content-start gap-4 rounded-surface bg-surface p-5 shadow-popover">
      <p className="text-caption font-medium uppercase tracking-wide text-ink-tertiary">Preview</p>
      <div className="flex items-center gap-3">
        <span className="aspect-[2/3] w-10 shrink-0 rounded-small bg-tint-active" />
        <div className="grid min-w-0 flex-1 gap-1">
          <span className="text-sm font-medium text-ink">Crash Landing on You</span>
          <ProgressBar size="sm" value={10} max={16} label="Episodes watched" />
        </div>
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        <span className="flex items-center gap-1 rounded-full bg-accent-tint px-2.5 py-1 font-medium text-accent-text">
          <Check className="size-3.5" />
          Romance
        </span>
        <span className="rounded-full px-2.5 py-1 text-ink-secondary shadow-edge">Historical</span>
      </div>
      <label className="flex items-center justify-between text-sm text-ink">
        New episodes on Home
        <Switch checked={on} onCheckedChange={setOn} aria-label="New episodes on Home" />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" size="sm">
          <Play />
          Watched S1 · E11
        </Button>
        <TextLink href="#" onClick={(e) => e.preventDefault()}>
          See all
        </TextLink>
      </div>
    </div>
  );
}
