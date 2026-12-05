import { labelFor, type SearchResult } from "../../../src/catalog/shared.ts";
import { Badge, type TagColor } from "@kujoforall/paper-ui";

/** Each label's tag colour, shared with the library's Kind property. */
export const LABEL_COLOURS: Record<string, TagColor> = {
  Anime: "pink",
  "K-drama": "blue",
  "C-drama": "red",
  "J-drama": "purple",
  "Taiwanese drama": "orange",
  "Thai drama": "yellow",
  Film: "brown",
  "Animated film": "pink",
  "Animated series": "pink",
};

export function TitleLabel({ title, size }: { title: Pick<SearchResult, "kind" | "originCountries" | "originalLanguage" | "animation">; size?: "sm" | "md" }) {
  const label = labelFor(title);
  return (
    <Badge color={LABEL_COLOURS[label] ?? "gray"} size={size}>
      {label}
    </Badge>
  );
}
