/** A day as a small calendar leaf, the month over the day, to fit where a list's number would stand (coming soon, newest). */
export function CalendarDay({ date }: { date: string | null }) {
  if (date === null) return <span className="text-micro uppercase tracking-wide">TBA</span>;
  const day = new Date(`${date}T00:00:00`);
  return (
    <span className="flex flex-col items-center leading-none" aria-label={day.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}>
      <span className="text-micro font-medium uppercase tracking-wide" aria-hidden>
        {day.toLocaleDateString(undefined, { month: "short" })}
      </span>
      <span className="mt-0.5 text-body font-semibold text-ink tabular-nums" aria-hidden>
        {day.getDate()}
      </span>
    </span>
  );
}
