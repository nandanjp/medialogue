import { Check, ChevronDown, Plus, Trash2 } from "lucide-react";
import { STATUSES, STATUS_LABELS, type Status } from "../../../src/library/shared.ts";
import { Button } from "@/ui/button.tsx";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/ui/dropdown-menu.tsx";

/** Where a title sits in the library, and the one control that changes it. */
export function StatusMenu({ status, busy, onChange, onRemove }: { status: Status | null; busy?: boolean; onChange: (status: Status) => void; onRemove: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant={status === null ? "primary" : "secondary"} disabled={busy}>
          {status === null ? <Plus /> : null}
          {status === null ? "Add to library" : STATUS_LABELS[status]}
          <ChevronDown className="text-current opacity-70" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-52">
        {STATUSES.map((s) => (
          <DropdownMenuItem key={s} onSelect={() => s !== status && onChange(s)}>
            <Check className={s === status ? "opacity-100" : "opacity-0"} />
            {STATUS_LABELS[s]}
          </DropdownMenuItem>
        ))}
        {status !== null && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onRemove} className="text-danger">
              <Trash2 />
              Remove from library
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
