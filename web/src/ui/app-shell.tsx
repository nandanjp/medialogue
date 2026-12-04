
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils.ts";

const TOGGLE_SIDEBAR = "ui:toggle-sidebar";

/** Opens or closes the sidebar from anywhere, as the shortcut does. */
export const toggleSidebar = (): void => void window.dispatchEvent(new Event(TOGGLE_SIDEBAR));

export type ShellControls = {
    // Whether the sidebar is showing at the current screen size.
    sidebarOpen: boolean;
    openSidebar: () => void;
    closeSidebar: () => void;
};

/* The frame of a Notion-like app: a sidebar beside a top bar and a scrolling main
   area. On a wide screen the sidebar is a column that collapses to nothing (⌘\ or
   Ctrl-\ toggles it). Below the `md` breakpoint it is a drawer over a scrim, closed
   until asked for.

   `sidebar` and `topbar` are functions so they can render their own open and close
   buttons. Pass something that changes on navigation as `routeKey` (the pathname)
   and the drawer closes when a destination is chosen from it.

   `main` is a container: size content to the room it actually has with container
   variants (`@6xl:max-w-…`), which account for the sidebar being open or shut. */
export function AppShell({
    sidebar,
    topbar,
    children,
    routeKey,
}: {
    sidebar: (controls: ShellControls) => ReactNode;
    topbar: (controls: ShellControls) => ReactNode;
    children: ReactNode;
    routeKey?: string;
}) {
    const [open, setOpen] = useState(true);
    const [drawer, setDrawer] = useState(false);

    useEffect(() => setDrawer(false), [routeKey]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "\\") {
                e.preventDefault();
                setOpen((o) => !o);
            }
        };
        // Anything outside the shell may ask for the sidebar: a full-window view
        // with its own button for it. On a small screen that means the drawer.
        const onToggle = () => {
            if (window.matchMedia("(min-width: 768px)").matches) setOpen((o) => !o);
            else setDrawer((d) => !d);
        };
        window.addEventListener("keydown", onKey);
        window.addEventListener(TOGGLE_SIDEBAR, onToggle);
        return () => {
            window.removeEventListener("keydown", onKey);
            window.removeEventListener(TOGGLE_SIDEBAR, onToggle);
        };
    }, []);

    // How much of the window the sidebar takes, published as `--sidebar-w` for
    // anything laid over the page that should leave the sidebar showing or
    // centre itself on what is left (an image viewer, a selection bar).
    useEffect(() => {
        document.documentElement.style.setProperty("--sidebar-w", open ? "15rem" : "0px");
        return () => void document.documentElement.style.removeProperty("--sidebar-w");
    }, [open]);

    const desktop: ShellControls = { sidebarOpen: open, openSidebar: () => setOpen(true), closeSidebar: () => setOpen(false) };
    // On a small screen the bar always offers to open the drawer.
    const mobile: ShellControls = { sidebarOpen: false, openSidebar: () => setDrawer(true), closeSidebar: () => setDrawer(false) };

    return (
        <div className="flex h-dvh">
            <div
                className={cn(
                    "hidden shrink-0 overflow-hidden transition-[width] duration-150 ease-out-notion md:block",
                    open ? "w-60" : "w-0",
                )}
                inert={!open}
            >
                {sidebar(desktop)}
            </div>

            <div className={cn("fixed inset-0 z-40 md:hidden", !drawer && "pointer-events-none")} inert={!drawer}>
                <div
                    className={cn("absolute inset-0 bg-black/30 transition-opacity duration-150", drawer ? "opacity-100" : "opacity-0")}
                    onClick={() => setDrawer(false)}
                />
                <div
                    className={cn(
                        "absolute inset-y-0 left-0 transition-transform duration-150 ease-out-notion",
                        // The shadow would otherwise spill onto the page from off-screen.
                        drawer ? "translate-x-0 shadow-dialog" : "-translate-x-full",
                    )}
                >
                    {sidebar(mobile)}
                </div>
            </div>

            <div className="flex min-w-0 flex-1 flex-col">
                {/* Rendered twice because "is the sidebar showing" has a different answer
                    at each size, and CSS picks the one that applies. */}
                <div className="md:hidden">{topbar(mobile)}</div>
                <div className="hidden md:block">{topbar(desktop)}</div>
                <main className="@container flex-1 overflow-y-auto">{children}</main>
            </div>
        </div>
    );
}

/* The sidebar's own frame: a fixed-width sunken column with a header, a scrolling
   middle and an optional footer. It is a named group, `group/sidebar`, so controls
   in the header can stay hidden until the sidebar is hovered. */
export function SidebarFrame({ header, footer, children, label }: { header?: ReactNode; footer?: ReactNode; children: ReactNode; label: string }) {
    return (
        <nav aria-label={label} className="group/sidebar flex h-full w-60 flex-col bg-surface-sunken shadow-[inset_-1px_0_0_var(--hairline)]">
            {header && <div className="flex h-11 shrink-0 items-center gap-2 pr-2 pl-3">{header}</div>}
            <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-6">{children}</div>
            {footer && <div className="shrink-0 p-1 shadow-[inset_0_1px_0_var(--hairline)]">{footer}</div>}
        </nav>
    );
}

/* A labelled group of entries inside the sidebar. */
export function SidebarSection({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="mt-4 first:mt-1">
            <h2 className="truncate px-2 pb-1 text-caption font-medium text-accent-text/80">{title}</h2>
            {children}
        </section>
    );
}
