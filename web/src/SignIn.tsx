import { signInUrl } from "./api.ts";
import { BrandMark } from "@/components/brand-mark.tsx";
import { FocusShell, Heading, SignInPanel, Text, ThemeToggle } from "@kujoforall/paper-ui";
import { SignInScene } from "@/components/sign-in-scene.tsx";

/** What `/api/auth/google/callback` sends back in `?signin=` when it could not sign anyone in. */
const REASONS: Record<string, string> = {
  cancelled: "Sign-in was cancelled. Try again whenever you're ready.",
  expired: "That sign-in took too long or was started in another tab. Please try again.",
  busy: "Too many sign-in attempts from here. Wait a few minutes and try again.",
  failed: "Google couldn't confirm who you are. Please try again.",
};

export function SignIn() {
  const params = new URLSearchParams(window.location.search);
  const reason = REASONS[params.get("signin") ?? ""];
  // Signing in from a link into the app comes back to that link.
  const returnTo = window.location.pathname === "/" ? "/" : window.location.pathname + window.location.search;

  return (
    // The kit's FocusShell: the mark, the one task, and from 64rem a piece of the app beside it.
    <FocusShell
      brand={
        <span className="flex items-center gap-2 font-semibold">
          <BrandMark className="size-6 text-sm" />
          medialogue
        </span>
      }
      exit={<ThemeToggle />}
      aside={<SignInScene />}
      footer={<span>Your library and reviews are private unless you choose to share a review.</span>}
    >
      <div className="animate-rise-in">
        <Heading level="title">Welcome to medialogue</Heading>
        <Text tone="secondary" className="mb-8">
          Keep track of what you watch, and write about it properly.
        </Text>

        {/* The kit's panel: Google's button with its own mark, and why the last sign-in came back empty. */}
        <SignInPanel providers={[{ provider: "google", href: signInUrl(returnTo) }]} error={reason ?? null} />
      </div>
    </FocusShell>
  );
}
