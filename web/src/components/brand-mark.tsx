import { cn } from "@kujoforall/paper-ui/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("flex shrink-0 items-center justify-center rounded-control bg-accent font-semibold text-accent-ink", className)}>
      m
    </span>
  );
}
