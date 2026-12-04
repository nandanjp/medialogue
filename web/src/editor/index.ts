export { DocumentEditor, type CheckLink, type UploadImage } from "./document-editor";
export { DocumentView, Blocks, Spans } from "./document-view";
export { spoilerBlock } from "./extensions/spoiler";
// What an app needs to write its own block (see BlockExtension and extensions/spoiler).
export { BlockList, BlockRow, Caption } from "./blocks";
export { BlockText } from "./block-text";
export { useEditor } from "./editor-state";
export { schemaFor, type AnyExtension, type BlockExtension, type BlockKind, type Node, type TextNode } from "./kinds";
export type { AnyBlock, Block, CustomBlock } from "@/lib/document";
