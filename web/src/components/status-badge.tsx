import { Bookmark, CircleCheck, CirclePause, CirclePlay, CircleX } from "lucide-react";
import { STATUSES, STATUS_LABELS, type Status } from "../../../src/library/shared.ts";
import { OptionBadge, OptionMark } from "@kujoforall/paper-ui";
import type { PropertyOption } from "@kujoforall/paper-ui/lib/database";

/** How each status looks everywhere: its icon, in its colour. */
const LOOK: Record<Status, Pick<PropertyOption, "color" | "icon">> = {
  watching: { color: "blue", icon: CirclePlay },
  planned: { color: "gray", icon: Bookmark },
  completed: { color: "green", icon: CircleCheck },
  on_hold: { color: "yellow", icon: CirclePause },
  dropped: { color: "red", icon: CircleX },
};

/** The statuses as a property's options, in the order a library is read. */
export const STATUS_OPTIONS: PropertyOption[] = STATUSES.map((s) => ({ id: s, name: STATUS_LABELS[s], ...LOOK[s] }));

/** The icon alone, before the status's name. */
export const StatusMark = ({ status }: { status: Status }) => <OptionMark {...LOOK[status]} />;

export const StatusBadge = ({ status }: { status: Status }) => <OptionBadge option={STATUS_OPTIONS.find((o) => o.id === status)!} />;
