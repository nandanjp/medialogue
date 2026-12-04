import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils.ts";

/* Holds content whose height changes all at once (a filtered list, say) and eases
   between the old height and the new one, so what is below it glides instead of
   jumping. The content sizes itself; this only follows it. */
export function AnimatedHeight({ children, className }: { children: ReactNode; className?: string }) {
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number>();

  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    const measure = () => setHeight(el.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div style={{ height }} className={cn("overflow-hidden transition-[height] duration-200 ease-out-notion", className)}>
      <div ref={inner}>{children}</div>
    </div>
  );
}
