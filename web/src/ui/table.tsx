import type { ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/utils.ts";

/* Notion's simple table: a hairline grid, a sunken header row, 14px text. It scrolls
   sideways inside its own box rather than squeezing columns below a readable width,
   which is what keeps a page from scrolling sideways on a phone. */

export function Table({ className, children, ...props }: ComponentPropsWithoutRef<"table">) {
    return (
        <div className="overflow-x-auto">
            <table className={cn("w-full border-collapse text-sm", className)} {...props}>
                {children}
            </table>
        </div>
    );
}

const cell = "border border-hairline-strong px-[9px] py-[7px] text-left align-top";

export function Th({ className, ...props }: ComponentPropsWithoutRef<"th">) {
    return <th scope="col" className={cn(cell, "bg-surface-sunken font-medium", className)} {...props} />;
}

export function Td({ className, ...props }: ComponentPropsWithoutRef<"td">) {
    return <td className={cn(cell, "min-w-28", className)} {...props} />;
}

/* A row that opens something: hover tint, pointer, and Enter from the keyboard. */
export function ClickableRow({ className, onOpen, ...props }: ComponentPropsWithoutRef<"tr"> & { onOpen: () => void }) {
    return (
        <tr
            tabIndex={0}
            onClick={(e) => {
                // React carries clicks up from portals, so a choice in a menu opened from
                // this row arrives here too; only a click in the row's own DOM opens it.
                if (!e.currentTarget.contains(e.target as Node)) return;
                // A link or a button inside a cell keeps its own click.
                if ((e.target as Element).closest("a, button")) return;
                onOpen();
            }}
            onKeyDown={(e) => e.key === "Enter" && onOpen()}
            className={cn("cursor-pointer outline-offset-[-2px] transition-colors duration-100 hover:bg-tint-hover", className)}
            {...props}
        />
    );
}
