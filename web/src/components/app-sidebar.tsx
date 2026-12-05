import type { ComponentType } from "react";
import { ChevronsUpDown, Compass, House, LibraryBig, LogOut, MonitorSmartphone, NotebookPen, Search, Settings } from "lucide-react";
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
  { href: "/discover", label: "Discover", icon: Compass, here: (page) => page === "discover" || page === "browse" || page === "community" },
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
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="medialogue">
              <Link href="/">
                <BrandMark className="size-5 text-caption" />
                <span className="truncate font-semibold text-ink">medialogue</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton tooltip="Search" onClick={onSearch}>
              <Search />
              <span>Search</span>
            </SidebarMenuButton>
            <SidebarMenuBadge className="max-md:hidden">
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

        {watching.length > 0 && (
          <SidebarGroup>
            <SidebarGroupLabel asChild>
              <Link href={libraryPath(["watching"])}>Watching</Link>
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {watching.slice(0, 8).map((entry) => (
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
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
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
