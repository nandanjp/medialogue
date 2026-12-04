import { ChevronsUpDown, LogOut, MonitorSmartphone, Settings } from "lucide-react";
import { navigate } from "./routing.ts";
import type { Account } from "./api.ts";
import { Avatar } from "@/components/avatar.tsx";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/ui/dropdown-menu.tsx";

export function AccountMenu({ account, onSignOut, onSignOutEverywhere }: { account: Account; onSignOut: () => void; onSignOutEverywhere: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex h-7.5 w-full items-center gap-2 rounded-control px-2 text-left text-sm font-medium text-ink-secondary transition-colors duration-100 hover:bg-tint-hover data-[state=open]:bg-tint-hover">
        <Avatar name={account.displayName} src={account.avatarUrl} />
        <span className="min-w-0 flex-1 truncate text-ink">{account.displayName}</span>
        <ChevronsUpDown className="size-3.5 text-ink-tertiary" />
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
  );
}
