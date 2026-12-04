import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Block } from "../../../src/reviews/model.ts";
import { contains, flat, insert, locate, remove, update } from "./tree.ts";
import { setCaret } from "./dom.ts";
import { hasText, toBlocks, toNodes, type Draft, type Node } from "./kinds.ts";

type FocusAt = number | "end";
type Drop = { id: number; side: "before" | "after" };

/** Which review this is the body of: it decides where saves go. */
export type DocumentOwner = { kind: "tv" | "movie"; id: number; season: number | null };

type Editor = {
  owner: DocumentOwner;
  blocks: Node[];
  /** Bumped when a block's text is replaced from outside its own element. */
  rev: (id: number) => number;
  /** Changes a block locally and saves the document: after a pause when typing, else soon. */
  edit: (id: number, fn: (node: Node) => Node, opts?: { typing?: boolean; rewrite?: boolean }) => void;
  create: (parentId: number | null, afterId: number | null, draft: Draft, opts?: { focus?: boolean }) => number;
  remove: (id: number) => void;
  move: (id: number, parentId: number | null, afterId: number | null) => void;
  focus: (id: number, at?: FocusAt) => void;
  /**
   * The block picked as a whole — a picture, video, link card or divider, which
   * have no caret of their own. While one is, Backspace or Delete removes it,
   * Enter starts a line below it and the arrows move on, as in Notion.
   */
  selected: number | null;
  select: (id: number | null) => void;
  drag: { id: number | null; drop: Drop | null; start: (id: number) => void; over: (drop: Drop | null) => void; end: () => void };
};

const Ctx = createContext<Editor | null>(null);

export function useEditor(): Editor {
  const editor = useContext(Ctx);
  if (!editor) throw new Error("useEditor outside DocumentProvider");
  return editor;
}

const TYPING_DELAY_MS = 700;
const CHANGE_DELAY_MS = 150;
/** A browser sends a keepalive request only up to 64 KB, so a bigger last save is not attempted on close. */
const KEEPALIVE_LIMIT = 60_000;

/** New blocks are numbered here, above any the document already has, so one can be focused before it is saved. */
const nextId = (nodes: Node[]): number => nodes.reduce((max, n) => Math.max(max, n.id, nextId(n.children) - 1), 0) + 1;

export type SaveState = { kind: "saved" } | { kind: "saving" } | { kind: "failed"; message: string } | { kind: "conflict"; blocks: Block[]; revision: number };

/**
 * Holds a document's tree and keeps the server in step with it. Edits apply
 * locally first and the whole document is saved after a pause, one save at a
 * time, each naming the revision it was made on. A save refused because someone
 * else saved first stops the saving: the page says so and offers their version,
 * rather than overwriting it (ADR-0008).
 */
export function DocumentProvider({
  owner,
  initial,
  revision,
  onState,
  children,
}: {
  owner: DocumentOwner;
  initial: Block[];
  revision: number;
  onState: (state: SaveState) => void;
  children: ReactNode;
}) {
  const [blocks, setBlocks] = useState(() => toNodes(initial));
  const [revs, setRevs] = useState<Record<number, number>>({});
  const [dragId, setDragId] = useState<number | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const [pendingFocus, setPendingFocus] = useState<{ id: number; at: FocusAt } | null>(null);
  const [selected, setSelected] = useState<number | null>(null);

  const tree = useRef(blocks);
  const counter = useRef(nextId(blocks));
  const saved = useRef(revision);
  const dirty = useRef(false);
  const sending = useRef(false);
  const stopped = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const url = `/api/reviews/${owner.kind}/${owner.id}/review/body${owner.season === null ? "" : `?season=${owner.season}`}`;

  const send = useCallback(
    async (keepalive = false) => {
      clearTimeout(timer.current);
      if (sending.current || stopped.current || !dirty.current) return;
      const body = JSON.stringify({ blocks: toBlocks(tree.current), revision: saved.current });
      if (keepalive && body.length > KEEPALIVE_LIMIT) return;
      sending.current = true;
      dirty.current = false;
      onState({ kind: "saving" });
      try {
        const res = await fetch(url, { method: "PUT", keepalive, headers: { "content-type": "application/json" }, body });
        const answer = (await res.json().catch(() => ({}))) as { blocks?: Block[]; revision?: number; error?: string };
        if (res.status === 409) {
          stopped.current = true;
          onState({ kind: "conflict", blocks: answer.blocks ?? [], revision: answer.revision ?? 0 });
          return;
        }
        if (!res.ok) throw new Error(answer.error ?? res.statusText);
        saved.current = answer.revision ?? saved.current + 1;
        onState({ kind: "saved" });
      } catch (err) {
        // Kept dirty, so the next edit tries again with everything.
        dirty.current = true;
        onState({ kind: "failed", message: err instanceof Error ? err.message : String(err) });
      } finally {
        sending.current = false;
      }
      // Anything typed while that save was in flight goes next.
      if (dirty.current && !stopped.current) timer.current = setTimeout(() => void send(), CHANGE_DELAY_MS);
    },
    [url, onState],
  );

  const schedule = useCallback(
    (delay: number) => {
      dirty.current = true;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void send(), delay);
    },
    [send],
  );

  // Typing that has not been saved yet must not be lost to a closed tab or a new page.
  useEffect(() => {
    const flush = () => void send(true);
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [send]);

  useEffect(() => {
    if (!pendingFocus) return;
    const el = document.querySelector<HTMLElement>(`[data-text="${pendingFocus.id}"]`);
    if (el) setCaret(el, pendingFocus.at);
    setPendingFocus(null);
  }, [pendingFocus]);

  const commit = useCallback((next: Node[]) => {
    tree.current = next;
    setBlocks(next);
  }, []);

  /** Puts the caret in a block with text, or selects one without. */
  const land = useCallback((node: Node, at: FocusAt) => {
    if (hasText(node)) {
      setSelected(null);
      setPendingFocus({ id: node.id, at });
    } else setSelected(node.id);
  }, []);

  // The keys of a selected block. On the window, because a selected block holds
  // no caret: the text that had one is blurred, so typing cannot edit it unseen.
  useEffect(() => {
    if (selected === null) return;
    (document.activeElement as HTMLElement | null)?.blur?.();
    const onKey = (e: KeyboardEvent) => {
      // The target is an element when focus is somewhere, the window or document otherwise.
      if (e.target instanceof Element && e.target.closest("input, textarea, [contenteditable=true]")) return;
      const order = flat(tree.current);
      const index = order.findIndex((n) => n.id === selected);
      const node = order[index];
      if (node === undefined) return setSelected(null);
      const place = locate(tree.current, selected)!;

      if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        const before = order[index - 1];
        const after = order.slice(index + 1).find((n) => !contains(node, n.id));
        commit(remove(tree.current, selected));
        schedule(CHANGE_DELAY_MS);
        setSelected(null);
        // Where the caret goes next: the block above, else below, else a fresh line.
        if (before !== undefined) land(before, "end");
        else if (after !== undefined) land(after, 0);
        else {
          const id = counter.current++;
          commit(insert(tree.current, null, null, { type: "paragraph", text: [], id, children: [] } as Node));
          schedule(CHANGE_DELAY_MS);
          setPendingFocus({ id, at: 0 });
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        const id = counter.current++;
        commit(insert(tree.current, place.parent?.id ?? null, selected, { type: "paragraph", text: [], id, children: [] } as Node));
        schedule(CHANGE_DELAY_MS);
        setSelected(null);
        setPendingFocus({ id, at: 0 });
      } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        const to = order[index + (e.key === "ArrowUp" ? -1 : 1)];
        if (to === undefined) return;
        e.preventDefault();
        land(to, e.key === "ArrowUp" ? "end" : 0);
      } else if (e.key === "Escape") setSelected(null);
    };
    // A press anywhere but on the selected block lets it go.
    const onDown = (e: PointerEvent) => {
      if (!(e.target instanceof Element && e.target.closest(`[data-block="${selected}"]`))) setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [selected, commit, land]); // eslint-disable-line react-hooks/exhaustive-deps

  const editor = useMemo<Editor>(
    () => ({
      owner,
      blocks,
      rev: (id) => revs[id] ?? 0,
      edit: (id, fn, opts) => {
        commit(update(tree.current, id, fn));
        if (opts?.rewrite) setRevs((r) => ({ ...r, [id]: (r[id] ?? 0) + 1 }));
        schedule(opts?.typing ? TYPING_DELAY_MS : CHANGE_DELAY_MS);
      },
      create: (parentId, afterId, draft, opts) => {
        const id = counter.current++;
        commit(insert(tree.current, parentId, afterId, { ...draft, id, children: [] } as Node));
        if (opts?.focus && "text" in draft) setPendingFocus({ id, at: 0 });
        schedule(CHANGE_DELAY_MS);
        return id;
      },
      remove: (id) => {
        commit(remove(tree.current, id));
        schedule(CHANGE_DELAY_MS);
      },
      move: (id, parentId, afterId) => {
        const place = locate(tree.current, id);
        if (!place || id === afterId || id === parentId || contains(place.node, parentId ?? -1)) return;
        commit(insert(remove(tree.current, id), parentId, afterId, place.node));
        schedule(CHANGE_DELAY_MS);
      },
      focus: (id, at = "end") => {
        setSelected(null);
        setPendingFocus({ id, at });
      },
      selected,
      select: setSelected,
      drag: {
        id: dragId,
        drop,
        start: setDragId,
        over: setDrop,
        end: () => {
          setDragId(null);
          setDrop(null);
        },
      },
    }),
    [owner, blocks, revs, dragId, drop, commit, schedule, selected],
  );

  return <Ctx.Provider value={editor}>{children}</Ctx.Provider>;
}
