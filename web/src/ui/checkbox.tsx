
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/* Notion's to-do box: a 16px square with a strong hairline that fills with accent
      when ticked. */
export function Checkbox({
    checked,
    onCheckedChange,
    className,
}: {
    checked: boolean;
    onCheckedChange: (checked: boolean) => void;
    className?: string;
}) {
    return (
        <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            onClick={() => onCheckedChange(!checked)}
            className={cn(
                "flex size-4 items-center justify-center rounded-[3px] transition-colors duration-100",
                checked ? "bg-accent text-accent-ink hover:bg-accent-hover" : "inset-shadow-field hover:bg-tint-hover",
                className,
            )}
        >
            {checked && <Check className="size-3" strokeWidth={3} />}
        </button>
    );
}
