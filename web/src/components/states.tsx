import { navigate } from "@/routing.ts";
import { Button, ErrorState, NotFound, Page, Skeleton } from "@kujoforall/paper-ui";
import { errorMessage } from "@/lib/format.ts";

/* A screen's own states, as every screen words them: the kit's NotFound and ErrorState
   at reading width, with the one way on. */

/** Nothing at this address, and somewhere to go instead. */
export function Missing({ title, description, href, action }: { title: string; description?: string; href: string; action: string }) {
  return (
    <Page width="reading">
      <NotFound title={title} description={description} action={<Button onClick={() => navigate(href)}>{action}</Button>} />
    </Page>
  );
}

/** A load that failed: what failed, the server's own words when it had some, and Try again. */
export function Failed({ title, description, error, retry }: { title: string; description?: string; error: unknown; retry: () => void }) {
  return (
    <Page width="reading">
      <ErrorState title={title} description={description} detail={errorMessage(error)} action={<Button onClick={retry}>Try again</Button>} />
    </Page>
  );
}

/** A poster's place while it loads: TMDB's 2:3. */
export const PosterSkeleton = ({ className = "w-28 sm:w-36" }: { className?: string }) => <Skeleton className={`aspect-[2/3] ${className}`} />;
