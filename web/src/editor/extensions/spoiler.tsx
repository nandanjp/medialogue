import { EyeOff } from "lucide-react";
import type { AnyBlock } from "@/lib/document";
import type { Text } from "@/lib/rich-text";
import { BlockList, BlockRow } from "../blocks";
import { BlockText } from "../block-text";
import { Blocks, Spans } from "../document-view";
import { useEditor } from "../editor-state";
import type { BlockExtension, Node, TextNode } from "../kinds";

/*
 * A spoiler: its own line says what it hides, and the blocks inside it are the
 * spoiler. Written open, read closed until pressed. Built only from what the kit
 * exports to extensions, so it doubles as the example of writing one.
 *
 * Stored as { type: "spoiler", text, children }. It hides text in the interface
 * only: whoever stores a document must keep a spoiler's children out of any
 * summary or excerpt shown beside it.
 */

function SpoilerEdit({ block, depth }: { block: Node; depth: number }) {
    const ed = useEditor();
    return (
        <div className="my-1.5 rounded-surface bg-tint-hover/70 py-1 shadow-[inset_0_0_0_1px_var(--hairline)]">
            <BlockRow block={block}>
                <div className="flex items-start gap-2 px-2.5 py-[3px]">
                    <span contentEditable={false} className="flex h-[1.5em] shrink-0 items-center text-ink-tertiary select-none" title="Spoiler: hidden from readers until opened">
                        <EyeOff className="size-4" />
                    </span>
                    <BlockText block={block as TextNode} placeholder="Spoiler — say what it hides, e.g. “The ending”" alwaysShowPlaceholder className="flex-1 font-medium" />
                </div>
            </BlockRow>
            <div className="pr-2.5 pl-8">
                {block.children.length > 0 ? (
                    <BlockList blocks={block.children} depth={depth + 1} />
                ) : (
                    <button type="button" onClick={() => ed.create(block.id, null, { type: "paragraph", text: [] }, { focus: true })} className="px-0.5 py-[3px] text-left text-sm text-ink-tertiary hover:text-ink-secondary">
                        Write what it hides
                    </button>
                )}
            </div>
        </div>
    );
}

function SpoilerView({ block, depth }: { block: AnyBlock; depth: number }) {
    // A View receives any block; this one is always a spoiler's shape.
    const { text = [], children = [] } = block as { text?: Text; children?: AnyBlock[] };
    return (
        <details className="group my-4 rounded-surface bg-tint-hover/70 shadow-[inset_0_0_0_1px_var(--hairline)]">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 font-medium select-none [&::-webkit-details-marker]:hidden">
                <EyeOff className="size-4 shrink-0 text-ink-tertiary" />
                <span className="min-w-0 flex-1">
                    <Spans text={text.length > 0 ? text : [{ text: "Spoiler" }]} />
                </span>
                <span className="text-caption font-normal text-ink-tertiary group-open:hidden">Spoiler · show</span>
                <span className="hidden text-caption font-normal text-ink-tertiary group-open:inline">Hide</span>
            </summary>
            <div className="px-4 pb-3">
                <Blocks blocks={children} depth={depth + 1} />
            </div>
        </details>
    );
}

export const spoilerBlock: BlockExtension<{ text: Text; children?: AnyBlock[] }> = {
    type: "spoiler",
    kinds: [{ key: "spoiler", label: "Spoiler", hint: "Hidden until a reader opens it", icon: EyeOff, make: (text) => ({ type: "spoiler", text }) }],
    shortcuts: { "!! ": "spoiler" },
    // Anything can be hidden; a spoiler inside a spoiler is allowed but rarely wanted.
    holds: () => true,
    toggle: true,
    Edit: SpoilerEdit,
    View: SpoilerView,
};
