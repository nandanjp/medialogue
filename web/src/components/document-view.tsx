import { ExternalLink, EyeOff, Globe } from "lucide-react";
import { embedFor, isSafeUrl, type Block, type Span, type Text } from "../../../src/reviews/model.ts";
import { imageUrl } from "@/lib/image-prep.ts";
import { cn } from "@/lib/utils.ts";
import { Image } from "@/ui/image.tsx";

/*
 * A review's body, read-only, for readers. Text is drawn as React elements, never
 * as HTML (ADR-0008); a link that is not a web or mail address is dropped to its
 * words. Spoilers are closed until the reader opens them.
 */

function Spans({ text }: { text: Text }) {
  return text.map((span, i) => <SpanView key={i} span={span} />);
}

function SpanView({ span }: { span: Span }) {
  let node: React.ReactNode = span.text;
  if (span.code) node = <code className="rounded-[3px] bg-tint-hover px-1 py-0.5 font-mono text-[0.9em] text-danger">{node}</code>;
  if (span.bold) node = <strong className="font-semibold">{node}</strong>;
  if (span.italic) node = <em>{node}</em>;
  if (span.strike) node = <s>{node}</s>;
  if (span.href !== undefined && isSafeUrl(span.href)) {
    node = (
      <a href={span.href} target="_blank" rel="noreferrer nofollow ugc" className="underline decoration-ink-tertiary underline-offset-2 hover:decoration-ink">
        {node}
      </a>
    );
  }
  return node;
}

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

const HEADINGS = { 1: "text-h1 mt-10 mb-1", 2: "text-h2 mt-8 mb-1", 3: "text-h3 mt-6 mb-0.5" } as const;
const BULLETS = ["list-disc", "list-[circle]", "list-[square]"];

export function DocumentView({ blocks, depth = 0 }: { blocks: Block[]; depth?: number }) {
  const out: React.ReactNode[] = [];
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i]!;
    // Consecutive list items of one kind are one list, as in the editor.
    if (block.type === "bullet" || block.type === "numbered" || block.type === "check") {
      const run: Extract<Block, { type: typeof block.type }>[] = [];
      while (i < blocks.length && blocks[i]!.type === block.type) run.push(blocks[i++] as (typeof run)[number]);
      i -= 1;
      const List = block.type === "numbered" ? "ol" : "ul";
      out.push(
        <List key={block.id} className={cn("my-1 pl-6", block.type === "numbered" ? "list-decimal" : block.type === "bullet" ? BULLETS[depth % 3] : "list-none pl-1")}>
          {run.map((item) => (
            <li key={item.id} className="py-0.5 pl-1">
              {item.type === "check" ? (
                <span className="flex items-start gap-2">
                  <span aria-hidden className={cn("mt-1 flex size-3.5 shrink-0 items-center justify-center rounded-[3px] text-[10px] shadow-[inset_0_0_0_1px_var(--hairline-strong)]", item.checked && "bg-accent text-accent-ink")}>
                    {item.checked ? "✓" : ""}
                  </span>
                  <span className={cn(item.checked && "text-ink-secondary line-through")}>
                    <Spans text={item.text} />
                  </span>
                </span>
              ) : (
                <Spans text={item.text} />
              )}
              {item.children.length > 0 && <DocumentView blocks={item.children} depth={depth + 1} />}
            </li>
          ))}
        </List>,
      );
      continue;
    }
    out.push(<BlockView key={block.id} block={block} depth={depth} />);
  }
  return out;
}

function BlockView({ block, depth }: { block: Block; depth: number }) {
  switch (block.type) {
    case "paragraph":
      return (
        <p className="my-2 min-h-[1.5em] leading-relaxed">
          <Spans text={block.text} />
        </p>
      );
    case "heading":
      return (
        <div role="heading" aria-level={block.level + 1} className={cn("text-accent-text first:mt-0", HEADINGS[block.level])}>
          <Spans text={block.text} />
        </div>
      );
    case "quote":
      return (
        <blockquote className="my-4 border-l-[3px] border-ink px-4 text-lg leading-relaxed">
          <Spans text={block.text} />
        </blockquote>
      );
    case "divider":
      return <hr className="my-6 border-hairline-strong" />;
    case "spoiler":
      return (
        <details className="group my-4 rounded-surface bg-tint-hover/70 shadow-[inset_0_0_0_1px_var(--hairline)]">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 font-medium select-none [&::-webkit-details-marker]:hidden">
            <EyeOff className="size-4 shrink-0 text-ink-tertiary" />
            <span className="min-w-0 flex-1">
              <Spans text={block.text.length > 0 ? block.text : [{ text: "Spoiler" }]} />
            </span>
            <span className="text-caption font-normal text-ink-tertiary group-open:hidden">Spoiler · show</span>
            <span className="hidden text-caption font-normal text-ink-tertiary group-open:inline">Hide</span>
          </summary>
          <div className="px-4 pb-3">
            <DocumentView blocks={block.children} depth={depth + 1} />
          </div>
        </details>
      );
    case "image": {
      const src = block.imageId !== undefined ? imageUrl(block.imageId) : block.url !== undefined && /^https:\/\//i.test(block.url) ? block.url : null;
      if (src === null) return null;
      return (
        <figure className="mx-auto my-6" style={{ width: `${block.width * 100}%` }}>
          <Image src={src} placeholder={block.imageId === undefined ? undefined : imageUrl(block.imageId, "thumb")} aspect={block.aspect} alt="" loading="lazy" className="rounded-surface" />
          {block.caption.length > 0 && (
            <figcaption className="mt-2 text-center text-sm text-ink-secondary">
              <Spans text={block.caption} />
            </figcaption>
          )}
        </figure>
      );
    }
    case "video": {
      const embed = block.url === "" ? null : embedFor(block.url);
      if (embed === null) return null;
      return (
        <figure className="my-6">
          <div className="aspect-video overflow-hidden rounded-surface bg-surface-sunken">
            <iframe
              src={embed}
              title={`Video from ${new URL(embed).hostname}`}
              className="size-full"
              allow="fullscreen; picture-in-picture; encrypted-media"
              sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
              referrerPolicy="strict-origin-when-cross-origin"
              loading="lazy"
            />
          </div>
          {block.caption.length > 0 && (
            <figcaption className="mt-2 text-sm text-ink-secondary">
              <Spans text={block.caption} />
            </figcaption>
          )}
        </figure>
      );
    }
    case "bookmark":
      if (block.url === "" || !/^https:\/\//i.test(block.url)) return null;
      return (
        <a href={block.url} target="_blank" rel="noreferrer nofollow ugc" className="my-4 flex items-center gap-3 rounded-surface px-3.5 py-3 shadow-[inset_0_0_0_1px_var(--hairline)] transition-colors duration-100 hover:bg-tint-hover">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-tint-hover text-ink-secondary">
            <Globe className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium text-ink">{block.title || hostOf(block.url)}</span>
            <span className="block truncate text-sm text-ink-tertiary">{block.url}</span>
          </span>
          <ExternalLink className="size-4 shrink-0 text-ink-secondary" />
        </a>
      );
    default:
      return null;
  }
}
