import { useMemo, useState, type ComponentType } from "react";
import { ChevronDown, ChevronsUpDown, LayoutGrid, Compass, House, LibraryBig, LogOut, MonitorSmartphone, NotebookPen, Search, Settings } from "lucide-react";
import {
  AccentPicker,
  Avatar,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Shortcut,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@kujoforall/paper-ui";
import { formatProgress, type LibraryEntry } from "../../../src/library/shared.ts";
import { tmdbImage } from "../../../src/catalog/shared.ts";
import type { Account } from "../api.ts";
import { libraryPath, Link, navigate, titlePath, type Route } from "../routing.ts";
import { BrandMark } from "@/components/brand-mark.tsx";

const NAV: { href: string; label: string; icon: ComponentType; here: (page: Route["page"]) => boolean }[] = [
  { href: "/", label: "Home", icon: House, here: (page) => page === "home" },
  { href: "/discover", label: "Discover", icon: Compass, here: (page) => page === "discover" || page === "community" },
  { href: "/catalogue", label: "Catalogue", icon: LayoutGrid, here: (page) => page === "browse" || page === "search" },
  { href: "/library", label: "Library", icon: LibraryBig, here: (page) => page === "library" },
  { href: "/reviews", label: "Reviews", icon: NotebookPen, here: (page) => page === "reviews" || page === "review" },
];

/* The kit's sidebar: the places, the shows on the go (each a press from anywhere,
   with how far along it is), the colour theme and the account. A column that ⌘\
   folds away, a drawer on a phone that closes once a page is chosen. */
export function AppSidebar({
  account,
  page,
  watching,
  onSearch,
  onSignOut,
  onSignOutEverywhere,
}: {
  account: Account;
  page: Route["page"];
  watching: LibraryEntry[];
  onSearch: () => void;
  onSignOut: () => void;
  onSignOutEverywhere: () => void;
}) {
  return (
    <Sidebar label="medialogue">
      <SidebarHeader>
        {/* The mark, then room, then search drawn as a field: it opens ⌘K, and should look like a place to type. */}
        <SidebarMenu className="gap-2.5">
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="medialogue">
              <Link href="/">
                <BrandMark className="size-5 text-caption" />
                <span className="truncate font-semibold text-ink">medialogue</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton tooltip="Search" onClick={onSearch} className="h-9 bg-surface pr-16 text-ink-tertiary shadow-edge hover:text-ink group-data-[collapsible=icon]:h-8 group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:pr-2 group-data-[collapsible=icon]:shadow-none">
              <Search />
              <span>Search…</span>
            </SidebarMenuButton>
            {/* As tall as a field, the keys inset as they are in the page's search boxes. */}
            <SidebarMenuBadge className="top-1/2 right-2 h-auto -translate-y-1/2 max-md:hidden">
              <Shortcut keys="mod+k" />
            </SidebarMenuBadge>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV.map((item) => (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton asChild isActive={item.here(page)} tooltip={item.label}>
                    <Link href={item.href} aria-current={item.here(page) ? "page" : undefined}>
                      <item.icon />
                      <span>{item.label}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {watching.length > 0 && <Watching watching={watching} />}
      </SidebarContent>

      <SidebarFooter>
        <AccentPicker />
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton tooltip={account.displayName}>
                  <Avatar name={account.displayName} src={account.avatarUrl} size="xs" />
                  <span className="text-ink">{account.displayName}</span>
                  <ChevronsUpDown className="ml-auto text-ink-tertiary" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="w-56">
                <DropdownMenuLabel className="truncate font-normal">{account.email}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate("/settings")}>
                  <Settings />
                  Settings
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={onSignOut}>
                  <LogOut />
                  Sign out
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={onSignOutEverywhere}>
                  <MonitorSmartphone />
                  Sign out on every device
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

/** Shows on the go, the latest first: the first few, the rest a press away, and past a couple of dozen, the library. */
const WATCHING_FIRST = 5;
const WATCHING_MOST = 25;
const WATCHING_OPEN = "medialogue-sidebar-watching-open";

function Watching({ watching }: { watching: LibraryEntry[] }) {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(WATCHING_OPEN) === "1";
    } catch {
      return false;
    }
  });
  const toggle = () => {
    setOpen(!open);
    try {
      localStorage.setItem(WATCHING_OPEN, open ? "0" : "1");
    } catch {
      // Not remembered, still toggled.
    }
  };
  const latest = useMemo(() => [...watching].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [watching]);
  const shown = latest.slice(0, open ? WATCHING_MOST : WATCHING_FIRST);
  const hidden = Math.min(latest.length, WATCHING_MOST) - WATCHING_FIRST;
  return (
    <SidebarGroup>
      <SidebarGroupLabel asChild>
        <Link href={libraryPath(["watching"])}>
          Watching
          <span className="ml-auto tabular-nums">{latest.length}</span>
        </Link>
      </SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {shown.map((entry) => (
            <SidebarMenuItem key={`${entry.title.kind}:${entry.title.externalId}`}>
              <SidebarMenuButton asChild tooltip={entry.title.name}>
                <Link href={titlePath(entry.title.kind, entry.title.externalId)}>
                  {entry.title.posterPath === null ? (
                    <span aria-hidden className="size-4 shrink-0 rounded-small bg-tint-active" />
                  ) : (
                    <img src={tmdbImage(entry.title.posterPath, "w185")} alt="" className="h-5 w-3.5 shrink-0 rounded-[2px] object-cover" />
                  )}
                  <span>{entry.title.name}</span>
                </Link>
              </SidebarMenuButton>
              {entry.progress !== null && <SidebarMenuBadge className="tabular-nums">{formatProgress(entry.progress)}</SidebarMenuBadge>}
            </SidebarMenuItem>
          ))}
          {hidden > 0 && (
            <SidebarMenuItem>
              <SidebarMenuButton onClick={toggle} aria-expanded={open} className="text-ink-tertiary">
                <ChevronDown className={open ? "rotate-180 transition-transform" : "transition-transform"} />
                <span>{open ? "Show fewer" : `${hidden} more`}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
          {open && latest.length > WATCHING_MOST && (
            <SidebarMenuItem>
              <SidebarMenuButton asChild className="text-ink-tertiary">
                <Link href={libraryPath(["watching"])}>
                  <LibraryBig />
                  <span>All {latest.length} in your library</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
