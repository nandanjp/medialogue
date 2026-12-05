import { useState } from "react";
import { MonitorSmartphone, Moon, Palette, Sun, SunMoon, Trash2, User, UserRound, Globe } from "lucide-react";
import { api, type Account } from "./api.ts";
import { Link, useCrumbs } from "./routing.ts";
import { handleProblem, MAX_PUBLIC_NAME, suggestHandle } from "../../src/people/shared.ts";
import {
  AccentPicker,
  Avatar,
  Button,
  Callout,
  Field,
  Input,
  Segmented,
  SettingsLayout,
  SettingsRow,
  SettingsSection,
  TextLink,
  useConfirm,
  useTheme,
  useToast,
} from "@kujoforall/paper-ui";

const PHRASE = "delete my account";

type Profile = { handle: string | null; publicName: string | null };

const SECTIONS = [
  { id: "account", label: "Account", icon: User },
  { id: "profile", label: "Public profile", icon: Globe },
  { id: "appearance", label: "Appearance", icon: Palette },
] as const;
type SectionId = (typeof SECTIONS)[number]["id"];

/* Settings as the kit's settings page: a menu of sections beside the open one,
   which on a phone is the page itself, a section opening over it. */
export function Settings({ account, onSignedOut, onProfile }: { account: Account; onSignedOut: () => void; onProfile: (profile: Profile) => void }) {
  useCrumbs([{ label: "Settings" }]);
  const [section, setSection] = useState<SectionId | null>("account");
  return (
    <SettingsLayout sections={SECTIONS} current={section} onSelect={(id) => setSection(id as SectionId)} onBack={() => setSection(null)} className="min-h-[calc(100dvh-2.75rem)]">
      {section === "account" && <AccountSection account={account} onSignedOut={onSignedOut} />}
      {section === "profile" && <PublicProfile account={account} onSaved={onProfile} />}
      {section === "appearance" && <Appearance />}
    </SettingsLayout>
  );
}

function AccountSection({ account, onSignedOut }: { account: Account; onSignedOut: () => void }) {
  const confirm = useConfirm();
  const toast = useToast();
  const fail = (e: unknown) => toast({ tone: "error", message: e instanceof Error ? e.message : String(e) });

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

  return (
    <div className="grid gap-10">
      <SettingsSection title="Account">
        <SettingsRow label={account.displayName} description={`Signed in with Google as ${account.email}`}>
          <Avatar name={account.displayName} src={account.avatarUrl} size="lg" />
        </SettingsRow>
        <SettingsRow label="Sessions" description="Signed in somewhere you shouldn't be? End every session at once.">
          <Button onClick={() => void signOutEverywhere()}>
            <MonitorSmartphone />
            Sign out on every device
          </Button>
        </SettingsRow>
      </SettingsSection>
      <SettingsSection title="Danger zone">
        <SettingsRow label="Delete your account" description="Everything you've added goes, for good. There is no undo.">
          <Button variant="danger" onClick={() => void remove()}>
            <Trash2 />
            Delete account
          </Button>
        </SettingsRow>
      </SettingsSection>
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
      .catch((e: unknown) => toast({ tone: "error", message: e instanceof Error ? e.message : String(e) }))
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
      <form
        className="grid max-w-sm gap-4 py-4"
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
    </SettingsSection>
  );
}

function Appearance() {
  const { theme, setTheme } = useTheme();
  return (
    <SettingsSection title="Appearance" description="Kept in this browser.">
      <SettingsRow label="Theme" description="Light, dark, or whatever your device is set to.">
        <Segmented
          label="Theme"
          value={theme}
          onChange={setTheme}
          options={[
            { value: "light", label: "Light", icon: <Sun /> },
            { value: "dark", label: "Dark", icon: <Moon /> },
            { value: "system", label: "System", icon: <SunMoon /> },
          ]}
        />
      </SettingsRow>
      <SettingsRow label="Colour" description="The accent on buttons, links and what's chosen.">
        <AccentPicker />
      </SettingsRow>
    </SettingsSection>
  );
}
