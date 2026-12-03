// The colour themes, independent of light and dark. "paper" is the plain one: white
// and warm grey with the blue accent, and it is the absence of a theme, so nothing is
// set for it. Each of the others sets the accent and washes every surface with it;
// the colours live in the stylesheet under [data-accent]. This is only their names
// and where the choice is kept.
export const ACCENTS = ["paper", "blue", "green", "purple", "pink", "orange", "red", "brown"] as const;
export type Accent = (typeof ACCENTS)[number];
export const ACCENT_KEY = "accent";

