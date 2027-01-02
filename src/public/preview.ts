import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { tmdbImage } from "../catalog/shared.ts";
import { publicOrigin } from "../config.ts";
import { parseReviewSlug, reviewSlug } from "../people/shared.ts";
import { MAX_RATING } from "../reviews/shared.ts";
import { publicProfile, publicReview } from "./store.ts";

let shell: string | undefined;

/** Everything a person wrote is text here, never markup. */
const escape = (value: string): string =>
  value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);

const score = (rating: number | null) => (rating === null ? "" : `★ ${rating}/${MAX_RATING} `);

type Preview = { title: string; description: string; image: string | null; url: string; type: "article" | "profile" };

async function previewFor(handle: string, slug: string | undefined): Promise<Preview | null> {
  if (slug === undefined) {
    const profile = await publicProfile(handle);
    if (profile === null) return null;
    const count = profile.reviews.length;
    return {
      title: `${profile.author.name} (@${profile.author.handle}) on medialogue`,
      description: `${count} review${count === 1 ? "" : "s"} of shows and films.`,
      image: null,
      url: `${publicOrigin()}/@${profile.author.handle}`,
      type: "profile",
    };
  }
  const target = parseReviewSlug(slug);
  if (target === null) return null;
  const review = await publicReview(handle, target.kind, target.externalId, target.season);
  if (review === null) return null;
  const subject = review.seasonName === null ? review.title.name : `${review.title.name}, ${review.seasonName}`;
  const image =
    review.header !== null && "imageId" in review.header
      ? `${publicOrigin()}/api/images/${review.header.imageId}`
      : review.header !== null
        ? tmdbImage(review.header.backdropPath, "w1280")
        : review.title.posterPath === null
          ? null
          : tmdbImage(review.title.posterPath, "w500");
  return {
    title: `${review.author.name} on ${subject}`,
    description: `${score(review.rating)}${review.verdict || review.excerpt}`.trim(),
    image,
    url: `${publicOrigin()}/@${review.author.handle}/${reviewSlug(review.title.name, review.title.kind, review.title.externalId, review.season)}`,
    type: "article",
  };
}

/**
 * The SPA's index.html with a public page's link preview in its head, or as it
 * is when there is nothing public at that address (the SPA then says so).
 */
export async function previewHtml(root: string, handle: string, slug: string | undefined): Promise<string> {
  shell ??= await readFile(join(root, "index.html"), "utf8");
  const preview = await previewFor(handle, slug);
  if (preview === null) return shell;
  const meta = [
    `<meta property="og:site_name" content="medialogue" />`,
    `<meta property="og:type" content="${preview.type}" />`,
    `<meta property="og:title" content="${escape(preview.title)}" />`,
    `<meta property="og:description" content="${escape(preview.description)}" />`,
    `<meta property="og:url" content="${escape(preview.url)}" />`,
    ...(preview.image === null ? [] : [`<meta property="og:image" content="${escape(preview.image)}" />`]),
    `<meta name="twitter:card" content="${preview.image === null ? "summary" : "summary_large_image"}" />`,
    `<link rel="canonical" href="${escape(preview.url)}" />`,
  ].join("\n    ");
  return shell
    .replace(/<title>[^<]*<\/title>/, `<title>${escape(preview.title)} · medialogue</title>`)
    .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${escape(preview.description)}" />`)
    .replace("</head>", `    ${meta}\n  </head>`);
}
