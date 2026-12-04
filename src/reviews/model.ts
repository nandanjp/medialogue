/**
 * A review's body: Notion's block model (ADR-0008), shared by the API, which
 * validates and stores it, and the editor, which edits it. It touches neither
 * the database nor the DOM, so both sides import it. Copied from `triptrack`'s
 * documents, with a spoiler block added and pictures as web links until uploads
 * arrive (ADR-0010).
 */

/** A run of text with its marks. `href` is a web or mail address, never a script. */
export type Span = {
  text: string;
  bold?: true;
  italic?: true;
  strike?: true;
  code?: true;
  href?: string;
};
export type Text = Span[];

/** Blocks carry a number the editor chose, so one can be focused before it is saved. */
type Id = { id: number };

export type Block = Id &
  (
    | { type: "paragraph"; text: Text }
    | { type: "heading"; level: 1 | 2 | 3; text: Text }
    | { type: "bullet" | "numbered"; text: Text; children: Block[] }
    | { type: "check"; checked: boolean; text: Text; children: Block[] }
    | { type: "quote"; text: Text }
    | { type: "divider" }
    /**
     * Hidden from readers until pressed: its own line says what it hides, and any
     * blocks inside it are the spoiler.
     */
    | { type: "spoiler"; text: Text; children: Block[] }
    /**
     * A picture: one uploaded here, or one on the web. `width` is the share of the
     * page it takes, so it reads the same on a phone and a desktop; `aspect` holds
     * its shape so the page does not move while it loads.
     */
    | { type: "image"; imageId?: string; url?: string; aspect?: number; caption: Text; width: number }
    /** A video from YouTube or Vimeo, played in place. */
    | { type: "video"; url: string; caption: Text }
    /** A link to somewhere on the web, as a card. */
    | { type: "bookmark"; url: string; title: string }
  );

/** List items: they nest under one another and run together as one list. */
export const LISTS = ["bullet", "numbered", "check"] as const;
export const isListType = (type: Block["type"]): boolean => (LISTS as readonly string[]).includes(type);

/** The kinds that hold children: list items, and spoilers, which hold anything. */
export const nests = (type: Block["type"]): boolean => isListType(type) || type === "spoiler";

/** Whether `child` may sit inside `parent`: lists hold list items, a spoiler holds any block. */
export const holds = (parent: Block["type"], child: Block["type"]): boolean => parent === "spoiler" || (isListType(parent) && isListType(child));

/** A web or mail address. Anything else in a link — `javascript:` above all — is refused. */
export const isSafeUrl = (value: string): boolean => /^(https?:\/\/|mailto:)/i.test(value);

/**
 * Where a video link plays, or null when it is not one this knows how to embed.
 * YouTube is embedded from its privacy-enhanced domain, which sets no cookie until
 * the video is played.
 */
export function embedFor(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\.|^m\./, "");
  if (host === "youtu.be") return `https://www.youtube-nocookie.com/embed/${u.pathname.slice(1)}`;
  if (host === "youtube.com") {
    const id = u.pathname === "/watch" ? u.searchParams.get("v") : (u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]+)/)?.[1] ?? null);
    return id === null ? null : `https://www.youtube-nocookie.com/embed/${id}`;
  }
  if (host === "vimeo.com") {
    const id = u.pathname.match(/^\/(\d+)/)?.[1];
    return id === undefined ? null : `https://player.vimeo.com/video/${id}?dnt=1`;
  }
  return null;
}
