import { STATUS_LABELS, type Status } from "../../../src/library/shared.ts";
import { Badge, type TagColor } from "@kujoforall/paper-ui";

export const STATUS_COLOR: Record<Status, TagColor> = {
  watching: "blue",
  planned: "gray",
  completed: "green",
  on_hold: "yellow",
  dropped: "red",
};

export function StatusBadge({ status }: { status: Status }) {
  return <Badge color={STATUS_COLOR[status]}>{STATUS_LABELS[status]}</Badge>;
}
