import type { ReactNode } from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/ui/dropdown-menu.tsx";
import { cn } from "@/lib/utils.ts";

/* Pick one of a fixed set. The trigger is whatever shows the current value, a badge
   or plain text, so a property reads the same at rest as it does in a table. */
export function SelectMenu<T extends string>({
  value,
  options,
  onChange,
  render = (v) => v,
  label,
  className,
}: {
  value: T;
  options: readonly T[];
  onChange: (value: T) => void;
  render?: (value: T) => ReactNode;
  label: string;
  className?: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className={cn("flex min-h-7 items-center rounded-control px-1.5 text-left text-sm transition-colors duration-100 hover:bg-tint-hover", className)}
        >
          {render(value)}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
        <DropdownMenuRadioGroup value={value} onValueChange={(v) => onChange(v as T)}>
          {options.map((option) => (
            <DropdownMenuRadioItem key={option} value={option}>
              {render(option)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
