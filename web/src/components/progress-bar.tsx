import { cn } from "@kujoforall/paper-ui/lib/utils";

export function ProgressBar({ value, max, className }: { value: number; max: number; className?: string }) {
  const share = max === 0 ? 0 : Math.min(value / max, 1);
  return (
    <div role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className={cn("h-1 overflow-hidden rounded-full bg-tint-active", className)}>
      <div className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out-notion" style={{ width: `${share * 100}%` }} />
    </div>
  );
}
