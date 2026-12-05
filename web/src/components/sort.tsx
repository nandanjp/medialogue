import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { cn } from "@kujoforall/paper-ui/lib/utils";
import { Th } from "@kujoforall/paper-ui";

export type Sort<K extends string> = { key: K; dir: "asc" | "desc" };
type Value = string | number | null;

/** Rows sorted by one column at a time. Empty values sort last in either direction. */
export function useSorted<T, K extends string>(rows: T[], values: Record<K, (row: T) => Value>, initial: Sort<K>) {
  const [sort, setSort] = useState<Sort<K>>(initial);
  const sorted = useMemo(() => {
    const value = values[sort.key];
    return [...rows].sort((a, b) => {
      const x = value(a);
      const y = value(b);
      if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
      const order = x < y ? -1 : x > y ? 1 : 0;
      return sort.dir === "asc" ? order : -order;
    });
  }, [rows, values, sort]);
  return { sorted, sort, setSort };
}

/** A header that sorts its column. `first` is the direction a fresh press sorts in. */
export function SortTh<K extends string>({ label, k, sort, onSort, first = "desc", className }: { label: string; k: K; sort: Sort<K>; onSort: (s: Sort<K>) => void; first?: "asc" | "desc"; className?: string }) {
  const active = sort.key === k;
  const Icon = !active ? ChevronsUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <Th className={cn("p-0", className)} aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <button
        type="button"
        onClick={() => onSort({ key: k, dir: active ? (sort.dir === "asc" ? "desc" : "asc") : first })}
        className={cn("group/sort flex w-full items-center gap-1 px-[9px] py-[7px] text-left font-medium whitespace-nowrap transition-colors duration-100 hover:bg-tint-hover", active ? "text-ink" : "text-ink-secondary")}
      >
        {label}
        <Icon className={cn("size-3.5 shrink-0", active ? "text-ink-secondary" : "text-ink-tertiary opacity-0 group-hover/sort:opacity-100")} />
      </button>
    </Th>
  );
}
