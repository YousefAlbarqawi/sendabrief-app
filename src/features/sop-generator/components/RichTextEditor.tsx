"use client";

/**
 * Lightweight dependency-free rich-text editor for step bodies and notes.
 *
 * Deliberately built on contentEditable + document.execCommand rather than
 * pulling in TipTap/Slate/Lexical — the locked "core rich-text" scope
 * (bold/italic/underline, headers, lists, callouts, links, images) is small
 * enough that execCommand covers it reliably in evergreen browsers, and a
 * full editor framework would be a meaningfully heavier dependency for a
 * feature this scoped. If callers hit real reliability issues with
 * execCommand (deprecated but still broadly supported), that's worth
 * revisiting — flagged in the build report, not silently swapped.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  Link as LinkIcon,
  Image as ImageIcon,
  MessageSquareQuote,
  Heading2,
  Heading3,
  Table as TableIcon,
  Video as VideoIcon,
  FileSymlink,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { sanitizeStepHtml } from "@/features/sop-generator/lib/sanitize-html";
import LinkPopover, {
  type LinkPopoverPosition,
  type LinkPopoverSubmit,
} from "@/features/sop-generator/components/LinkPopover";
import SopLinkPicker from "@/features/sop-generator/components/SopLinkPicker";
import type { LinkableSop } from "@/app/actions/search-linkable-sops";
import { SOP_LINK_ATTR, sopLinkFallbackHref } from "@/lib/sop-link-markup";
import { trackSopLinkInserted } from "@/lib/analytics";
import styles from "@/features/sop-detail/components/SopDetail.module.css";

const STEP_IMAGE_BUCKET = "sop-step-images";
const SIGNED_URL_TTL_SECONDS = 60 * 60 * 24 * 365 * 10; // 10 years

// Direct-file video URLs only — no iframe embeds (see sanitize-html.ts).
const VIDEO_URL_PATTERN = /\.(mp4|webm|ogg|mov)(\?.*)?$/i;

/**
 * Enables the "link to another SOP" button. Absent means the editor is
 * running somewhere with no workspace behind it (the public /try flow), where
 * there is nothing to link to.
 */
export interface SopLinkingConfig {
  /** The SOP being edited, so it is kept out of its own picker. Null while creating one. */
  currentSopId: string | null;
  /** Free plan: the button shows but opens the upgrade prompt instead of the picker. */
  locked?: boolean;
  onLockedClick?: () => void;
}

interface RichTextEditorProps {
  html: string;
  onChange: (html: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  /** Include H2/H3 header controls. Only meaningful for longer-form fields
   *  (notes) — a single step is usually one line, so headers inside a step
   *  body add little value and were left off that toolbar by design. */
  allowHeaders?: boolean;
  className?: string;
  minHeight?: string;
  sopLinking?: SopLinkingConfig;
}

const INLINE_FORMAT_TAGS: Record<"bold" | "italic" | "underline", string[]> = {
  bold: ["B", "STRONG"],
  italic: ["I", "EM"],
  underline: ["U"],
};

function isFormatTag(node: Node, tags: string[]): boolean {
  return node.nodeType === Node.ELEMENT_NODE && tags.includes((node as HTMLElement).tagName);
}

// Does `node` (or its first descendant chain) begin with the given inline
// format? Used to test "is the very next thing after the caret a formatted
// run" without caring how deep the format tag is nested.
function startsWithFormat(node: Node, tags: string[]): boolean {
  let n: Node | null = node;
  while (n) {
    if (isFormatTag(n, tags)) return true;
    if (n.nodeType === Node.TEXT_NODE) return false;
    n = n.firstChild;
  }
  return false;
}

// A caret sitting visually right before an inline-formatted run can be
// represented by the browser as *either* offset 0 inside that run, or the
// end of the preceding (unformatted) sibling — both look identical on
// screen but only the first is caught by a naive "offset === 0" check.
// Returns the DOM node to insert new plain text before (as a sibling, never
// as a child of the formatted element — inserting inside it would still
// render bold), or null if the caret isn't at such a boundary.
function findBoundaryInsertionTarget(
  container: HTMLElement,
  command: "bold" | "italic" | "underline"
): Node | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return null;
  const node = sel.anchorNode;
  const offset = sel.anchorOffset;
  if (!node) return null;
  const tags = INLINE_FORMAT_TAGS[command];

  // Case A: caret is at offset 0 *inside* the formatted run itself.
  {
    let walker: Node | null = node;
    if (offset === 0) {
      if (node.nodeType === Node.TEXT_NODE) walker = node.parentNode;
      while (walker && walker !== container) {
        if (isFormatTag(walker, tags)) return walker;
        const parent: Node | null = walker.parentNode;
        if (!parent || parent.firstChild !== walker) break;
        walker = parent;
      }
    }
  }

  // Case B: caret is at the end of a node, and the next node in document
  // order (walking up through ancestors until a sibling exists) starts a
  // formatted run.
  {
    let walker: Node | null = node;
    const atEnd =
      node.nodeType === Node.TEXT_NODE
        ? offset === (node.textContent ?? "").length
        : offset === node.childNodes.length;
    if (atEnd) {
      while (walker && walker !== container) {
        const nextSibling: Node | null = walker.nextSibling;
        if (nextSibling) {
          return startsWithFormat(nextSibling, tags) ? nextSibling : null;
        }
        walker = walker.parentNode;
      }
    }
  }

  return null;
}

// Is the current selection already fully inside a bold/italic/underline
// element? Deliberately not `document.queryCommandState` — that reports
// unreliable/stale state for selections that include non-text content
// (e.g. a single selected image), which is exactly the case that needs a
// real answer here so apply/remove can be decided explicitly rather than
// leaning on execCommand's own (buggy, for that case) toggle heuristic.
function findEnclosingFormatAncestor(
  container: HTMLElement,
  command: "bold" | "italic" | "underline"
): HTMLElement | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  const anchor: Node | null = sel.isCollapsed ? sel.anchorNode : range.commonAncestorContainer;
  if (!anchor) return null;
  const tags = INLINE_FORMAT_TAGS[command];

  let node: Node | null = anchor.nodeType === Node.TEXT_NODE ? anchor.parentNode : anchor;
  while (node && node !== container) {
    if (isFormatTag(node, tags)) return node as HTMLElement;
    node = node.parentNode;
  }
  return null;
}

function unwrapElement(el: HTMLElement): void {
  const parent = el.parentNode;
  if (!parent) return;
  while (el.firstChild) parent.insertBefore(el.firstChild, el);
  parent.removeChild(el);
}

// Nearest <a> ancestor of the caret/selection, bounded by the editor itself.
function findAnchorAtSelection(container: HTMLElement): HTMLAnchorElement | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const start: Node = sel.getRangeAt(0).commonAncestorContainer;
  let node: Node | null = start.nodeType === Node.TEXT_NODE ? start.parentNode : start;
  while (node && node !== container) {
    if (node.nodeType === Node.ELEMENT_NODE && (node as HTMLElement).tagName === "A") {
      return node as HTMLAnchorElement;
    }
    node = node.parentNode;
  }
  return null;
}

const LINK_POPOVER_WIDTH = 296;

// Place the popover just under whatever it is editing (the clicked link, or
// the current selection), in coordinates relative to the editor wrapper, and
// clamp it so a link near the right edge doesn't push it out of the card.
function popoverPositionFor(wrap: HTMLElement, target: HTMLElement | null): LinkPopoverPosition {
  const wrapRect = wrap.getBoundingClientRect();
  let rect: DOMRect | null = target ? target.getBoundingClientRect() : null;
  if (!rect) {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const selRect = sel.getRangeAt(0).getBoundingClientRect();
      // A collapsed caret in an empty block reports an all-zero rect - fall
      // back to the toolbar position rather than pinning to the card corner.
      if (selRect.top !== 0 || selRect.height !== 0) rect = selRect;
    }
  }
  const top = (rect ? rect.bottom - wrapRect.top : 38) + 6;
  const rawLeft = rect ? rect.left - wrapRect.left : 8;
  const maxLeft = Math.max(8, wrap.clientWidth - LINK_POPOVER_WIDTH - 8);
  return { top, left: Math.max(8, Math.min(rawLeft, maxLeft)) };
}

interface LinkEditState {
  position: LinkPopoverPosition;
  initialUrl: string;
  initialText: string;
  allowTextEdit: boolean;
  /** The link being edited, or null when a new one is being inserted. */
  anchor: HTMLAnchorElement | null;
}

interface SopLinkEditState {
  position: LinkPopoverPosition;
  /** The SOP link being retargeted, or null when a new one is being inserted. */
  anchor: HTMLAnchorElement | null;
  editingSopId: string | null;
  editingTitle: string | null;
}

/** Is this anchor a link to another SOP rather than to the web? */
function isSopLinkAnchor(anchor: Element | null): boolean {
  return !!anchor && anchor.hasAttribute(SOP_LINK_ATTR);
}

function sopLinkEditStateFor(
  wrap: HTMLElement,
  anchor: HTMLAnchorElement | null
): SopLinkEditState {
  return {
    position: popoverPositionFor(wrap, anchor),
    anchor,
    editingSopId: anchor?.getAttribute(SOP_LINK_ATTR) ?? null,
    editingTitle: anchor?.textContent ?? null,
  };
}

function insertHtmlAtSelection(html: string): void {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return;
  const range = sel.getRangeAt(0);
  range.deleteContents();
  const fragment = range.createContextualFragment(html);
  const lastNode = fragment.lastChild;
  range.insertNode(fragment);
  if (lastNode) {
    range.setStartAfter(lastNode);
    range.setEndAfter(lastNode);
    sel.removeAllRanges();
    sel.addRange(range);
  }
}

export default function RichTextEditor({
  html,
  onChange,
  placeholder,
  ariaLabel,
  allowHeaders = false,
  className,
  minHeight,
  sopLinking,
}: RichTextEditorProps): JSX.Element {
  const editorRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // The caret/selection as it was before focus moved into the link popover -
  // opening the popover blurs the editor, which collapses the live selection.
  const savedRange = useRef<Range | null>(null);
  const [uploading, setUploading] = useState(false);
  const [toolError, setToolError] = useState<string | null>(null);
  const [linkEdit, setLinkEdit] = useState<LinkEditState | null>(null);
  const [linkActive, setLinkActive] = useState(false);
  const [sopLinkEdit, setSopLinkEdit] = useState<SopLinkEditState | null>(null);
  const lastEmitted = useRef(html);
  const hasMountedDom = useRef(false);

  // Only sync external html -> DOM when it changed from outside this editor
  // (e.g. switching steps), never on every keystroke — that would fight the
  // browser's own cursor position during typing. The DOM node is always
  // freshly empty on mount (e.g. after a collapse/expand unmount-remount),
  // so the very first sync must run unconditionally — otherwise, since
  // lastEmitted starts out equal to html, the guard below would skip it and
  // the editor would render empty despite still holding the real content.
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (!hasMountedDom.current) {
      hasMountedDom.current = true;
      el.innerHTML = html;
      lastEmitted.current = html;
      return;
    }
    if (html !== lastEmitted.current && el.innerHTML !== html) {
      el.innerHTML = html;
    }
  }, [html]);

  const emit = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const clean = sanitizeStepHtml(el.innerHTML);
    lastEmitted.current = clean;
    onChange(clean);
  }, [onChange]);

  // Typing right before an existing bold/italic/underline run otherwise
  // inherits that run's formatting purely from caret adjacency — not from
  // the user actually toggling the format. Detect exactly that boundary and
  // insert the character as a plain-text sibling *before* the formatted
  // element (never inside it, or it would still render styled), bypassing
  // the browser's own insertion entirely so there's no toggle-state
  // ambiguity to fight.
  const handleBeforeInput = useCallback(
    (e: React.FormEvent<HTMLDivElement>) => {
      const el = editorRef.current;
      const ev = e.nativeEvent as InputEvent;
      if (!el || ev.inputType !== "insertText" || !ev.data) return;
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return;

      let target: Node | null = null;
      for (const cmd of ["bold", "italic", "underline"] as const) {
        target = findBoundaryInsertionTarget(el, cmd);
        if (target) break;
      }
      if (!target || !target.parentNode) return;

      e.preventDefault();
      const textNode = document.createTextNode(ev.data);
      target.parentNode.insertBefore(textNode, target);
      const range = document.createRange();
      range.setStartAfter(textNode);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
      emit();
    },
    [emit]
  );

  const exec = useCallback(
    (command: string, value?: string) => {
      editorRef.current?.focus();
      document.execCommand(command, false, value);
      emit();
    },
    [emit]
  );

  // Bold/Italic/Underline toolbar buttons. Deliberately doesn't lean on
  // execCommand's own toggle heuristic for an active selection — that's
  // unreliable for selections that include non-text content (e.g. a single
  // selected image: clicking Bold on it can silently no-op, or get "stuck"
  // reporting the format as on when nothing actually got wrapped). Instead,
  // explicitly check whether the selection is already inside the format
  // (findEnclosingFormatAncestor) and apply or remove it ourselves:
  //  - not active  -> manually wrap the selected content (text OR element,
  //    e.g. an image) in the format tag.
  //  - active      -> manually unwrap it.
  // A real (non-collapsed) selection is a one-off: the caret is walked out
  // to a neutral spot right after the run so continued typing doesn't
  // inherit the format. A collapsed caret (no selection) is a deliberate
  // "start typing in this style" toggle — that's left to native
  // toggle-typing behavior, which stays sticky until unchecked as intended.
  const applyInlineFormat = useCallback(
    (command: "bold" | "italic" | "underline") => {
      const el = editorRef.current;
      if (!el) return;
      el.focus();
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;

      if (sel.isCollapsed) {
        document.execCommand(command, false);
        emit();
        return;
      }

      const activeAncestor = findEnclosingFormatAncestor(el, command);
      if (activeAncestor) {
        unwrapElement(activeAncestor);
      } else {
        const range = sel.getRangeAt(0);
        const tag = command === "bold" ? "b" : command === "italic" ? "i" : "u";
        const wrapper = document.createElement(tag);
        wrapper.appendChild(range.extractContents());
        range.insertNode(wrapper);

        const escapeHatch = document.createTextNode("​");
        wrapper.parentNode?.insertBefore(escapeHatch, wrapper.nextSibling);
        const newRange = document.createRange();
        newRange.setStart(escapeHatch, 1);
        newRange.collapse(true);
        sel.removeAllRanges();
        sel.addRange(newRange);
      }
      emit();
    },
    [emit]
  );

  // execCommand("insertUnorderedList"/"insertOrderedList") only reliably
  // converts the block the selection *ends* in — retro-applying a list to
  // several already-typed lines (each its own top-level text node or <div>,
  // exactly what typing + Enter produces here) silently drops all but the
  // last one. Rather than fight execCommand's inconsistent multi-block
  // handling, build the list directly: wrap every top-level node the
  // selection touches in its own <li>. Falls back to execCommand for a
  // collapsed selection (starting a fresh list at the cursor), which
  // already works fine and is the common "click list button, then type" flow.
  const applyList = useCallback(
    (command: "insertUnorderedList" | "insertOrderedList") => {
      const el = editorRef.current;
      if (!el) return;
      el.focus();
      const sel = window.getSelection();
      const range = sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null;

      if (!range || range.collapsed) {
        document.execCommand(command, false);
        emit();
        return;
      }

      const targets = Array.from(el.childNodes).filter((n) => {
        if (!range.intersectsNode(n)) return false;
        // Whitespace-only text nodes (e.g. left over between block elements
        // from pretty-printed HTML) aren't real lines — including them
        // produces an empty <li> between every real one.
        if (n.nodeType === Node.TEXT_NODE && !(n.textContent ?? "").trim()) return false;
        // Plain typed lines aren't always wrapped in their own <div> — some
        // browsers (Safari in particular) represent line breaks as bare
        // sibling <br> nodes between text nodes instead. A <br> carries no
        // content of its own, so turning it into a target produces an empty
        // <li> between every real line.
        if (n.nodeName === "BR") return false;
        return true;
      });
      if (targets.length === 0) {
        document.execCommand(command, false);
        emit();
        return;
      }

      const list = document.createElement(command === "insertOrderedList" ? "ol" : "ul");
      targets.forEach((node) => {
        const li = document.createElement("li");
        if (node.nodeType === Node.TEXT_NODE) {
          li.textContent = node.textContent ?? "";
        } else {
          li.innerHTML = (node as HTMLElement).innerHTML ?? node.textContent ?? "";
        }
        list.appendChild(li);
      });

      const [first] = targets;
      first.parentNode?.insertBefore(list, first);
      targets.forEach((node) => node.parentNode?.removeChild(node));
      emit();
    },
    [emit]
  );

  const applyCallout = useCallback(() => {
    editorRef.current?.focus();
    const sel = window.getSelection();
    const selectedText = sel && sel.rangeCount > 0 ? sel.toString() : "";
    insertHtmlAtSelection(
      `<div class="${styles.richCallout}">${selectedText || "Callout text…"}</div><p><br></p>`
    );
    emit();
  }, [emit]);

  // Open the link editor for the current selection, or for an existing link
  // the user clicked. Deliberately not execCommand("createLink"): that can
  // only ever set an href on a live selection, so it can't edit or remove an
  // existing link, and it leaves the anchor without target/rel.
  const openLinkEditor = useCallback((anchor?: HTMLAnchorElement | null) => {
    const el = editorRef.current;
    const wrap = wrapRef.current;
    if (!el || !wrap) return;

    const sel = window.getSelection();
    const liveRange = sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
    const insideEditor = !!liveRange && el.contains(liveRange.commonAncestorContainer);
    savedRange.current = insideEditor && liveRange ? liveRange.cloneRange() : null;

    const target = anchor ?? (insideEditor ? findAnchorAtSelection(el) : null);
    const hasSelection = !!(insideEditor && liveRange && !liveRange.collapsed);

    // The caret is inside a SOP link: that link is edited with the SOP picker,
    // never with a URL field, whichever button was pressed to get here.
    if (isSopLinkAnchor(target)) {
      if (!sopLinking) return;
      if (sopLinking.locked) {
        sopLinking.onLockedClick?.();
        return;
      }
      setLinkEdit(null);
      setSopLinkEdit(sopLinkEditStateFor(wrap, target));
      return;
    }

    setLinkEdit({
      position: popoverPositionFor(wrap, target),
      initialUrl: target?.getAttribute("href") ?? "",
      initialText: target ? target.textContent ?? "" : hasSelection ? liveRange.toString() : "",
      // Wrapping a real selection keeps whatever was selected (formatting,
      // an image) as the link body, so a text field there would not be honest.
      allowTextEdit: !!target || !hasSelection,
      anchor: target ?? null,
    });
  }, [sopLinking]);

  const dismissLinkEditor = useCallback(() => {
    savedRange.current = null;
    setLinkEdit(null);
  }, []);

  const handleLinkSubmit = useCallback(
    ({ href, text }: LinkPopoverSubmit) => {
      const el = editorRef.current;
      if (!el || !linkEdit) return;
      el.focus();

      if (linkEdit.anchor) {
        const anchor = linkEdit.anchor;
        anchor.setAttribute("href", href);
        anchor.setAttribute("target", "_blank");
        anchor.setAttribute("rel", "noopener noreferrer nofollow");
        if (text && text !== anchor.textContent) anchor.textContent = text;
      } else {
        const sel = window.getSelection();
        const range = savedRange.current;
        if (!sel || !range) {
          dismissLinkEditor();
          return;
        }
        sel.removeAllRanges();
        sel.addRange(range);

        const anchor = document.createElement("a");
        anchor.setAttribute("href", href);
        anchor.setAttribute("target", "_blank");
        anchor.setAttribute("rel", "noopener noreferrer nofollow");
        if (range.collapsed) anchor.textContent = text || href;
        else anchor.appendChild(range.extractContents());
        range.insertNode(anchor);

        // Same escape hatch as the inline-format buttons: without a plain
        // node after the anchor, continued typing lands inside the link.
        const escapeHatch = document.createTextNode("​");
        anchor.parentNode?.insertBefore(escapeHatch, anchor.nextSibling);
        const after = document.createRange();
        after.setStart(escapeHatch, 1);
        after.collapse(true);
        sel.removeAllRanges();
        sel.addRange(after);
      }

      savedRange.current = null;
      setLinkEdit(null);
      setLinkActive(false);
      emit();
    },
    [dismissLinkEditor, emit, linkEdit]
  );

  const handleLinkRemove = useCallback(() => {
    const anchor = linkEdit?.anchor;
    if (anchor) unwrapElement(anchor);
    savedRange.current = null;
    setLinkEdit(null);
    setLinkActive(false);
    editorRef.current?.focus();
    emit();
  }, [emit, linkEdit]);

  // Opens the SOP picker for the caret, or for an existing SOP link. Separate
  // from the web-link popover on purpose: the two look alike but answer
  // different questions ("which SOP?" versus "which address?"), and mixing
  // them into one dialog is what makes products confuse the two kinds of link.
  const openSopLinkPicker = useCallback(
    (anchor?: HTMLAnchorElement | null) => {
      const el = editorRef.current;
      const wrap = wrapRef.current;
      if (!el || !wrap || !sopLinking) return;

      if (sopLinking.locked) {
        sopLinking.onLockedClick?.();
        return;
      }

      const sel = window.getSelection();
      const liveRange = sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
      const insideEditor = !!liveRange && el.contains(liveRange.commonAncestorContainer);
      savedRange.current = insideEditor && liveRange ? liveRange.cloneRange() : null;

      const existing = anchor ?? (insideEditor ? findAnchorAtSelection(el) : null);
      const target = isSopLinkAnchor(existing) ? existing : null;

      setLinkEdit(null);
      setSopLinkEdit(sopLinkEditStateFor(wrap, target));
    },
    [sopLinking]
  );

  const dismissSopLinkPicker = useCallback(() => {
    savedRange.current = null;
    setSopLinkEdit(null);
  }, []);

  const handleSopPicked = useCallback(
    (picked: LinkableSop) => {
      const el = editorRef.current;
      if (!el || !sopLinkEdit) return;
      el.focus();

      if (sopLinkEdit.anchor) {
        const anchor = sopLinkEdit.anchor;
        anchor.setAttribute(SOP_LINK_ATTR, picked.id);
        anchor.setAttribute("href", sopLinkFallbackHref(picked.id));
        anchor.removeAttribute("target");
        anchor.removeAttribute("rel");
        anchor.textContent = picked.title;
      } else {
        const sel = window.getSelection();
        const range = savedRange.current;
        if (!sel || !range) {
          dismissSopLinkPicker();
          return;
        }
        sel.removeAllRanges();
        sel.addRange(range);

        const anchor = document.createElement("a");
        anchor.setAttribute(SOP_LINK_ATTR, picked.id);
        anchor.setAttribute("href", sopLinkFallbackHref(picked.id));
        // A selection becomes the link text (the author's own wording for the
        // other procedure); an empty caret gets the SOP's real title.
        if (range.collapsed) anchor.textContent = picked.title;
        else anchor.appendChild(range.extractContents());
        range.insertNode(anchor);

        const escapeHatch = document.createTextNode("​");
        anchor.parentNode?.insertBefore(escapeHatch, anchor.nextSibling);
        const after = document.createRange();
        after.setStart(escapeHatch, 1);
        after.collapse(true);
        sel.removeAllRanges();
        sel.addRange(after);
      }

      savedRange.current = null;
      setSopLinkEdit(null);
      trackSopLinkInserted(!!sopLinkEdit.anchor);
      emit();
    },
    [dismissSopLinkPicker, emit, sopLinkEdit]
  );

  const handleSopLinkUnlink = useCallback(() => {
    const anchor = sopLinkEdit?.anchor;
    if (anchor) unwrapElement(anchor);
    savedRange.current = null;
    setSopLinkEdit(null);
    editorRef.current?.focus();
    emit();
  }, [emit, sopLinkEdit]);

  // Clicking a link inside the editor never navigates (contentEditable), so
  // the click is spent on opening its editor instead - the only affordance
  // that makes an existing link's target visible and changeable. Which editor
  // opens is decided by the link's own kind, so a SOP link never presents a
  // URL field and a web link never presents a SOP search.
  const handleEditorClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const el = editorRef.current;
      const anchor = (e.target as HTMLElement).closest?.("a");
      if (el && anchor && el.contains(anchor)) {
        e.preventDefault();
        if (isSopLinkAnchor(anchor)) {
          setLinkActive(false);
          openSopLinkPicker(anchor);
          return;
        }
        setLinkActive(true);
        openLinkEditor(anchor as HTMLAnchorElement);
        return;
      }
      setLinkActive(false);
    },
    [openLinkEditor, openSopLinkPicker]
  );

  const handleEditorKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openLinkEditor();
      }
    },
    [openLinkEditor]
  );

  const refreshLinkActive = useCallback(() => {
    const el = editorRef.current;
    setLinkActive(!!el && !!findAnchorAtSelection(el));
  }, []);

  const insertTable = useCallback(() => {
    setToolError(null);
    editorRef.current?.focus();
    insertHtmlAtSelection(
      `<table class="${styles.richTable}"><tbody>` +
        `<tr><td>&nbsp;</td><td>&nbsp;</td></tr>` +
        `<tr><td>&nbsp;</td><td>&nbsp;</td></tr>` +
        `</tbody></table><p><br></p>`
    );
    emit();
  }, [emit]);

  const insertVideo = useCallback(() => {
    const url = window.prompt("Video file URL (.mp4, .webm, .ogg, or .mov)");
    if (!url) return;
    if (!VIDEO_URL_PATTERN.test(url.trim())) {
      setToolError("That doesn't look like a direct video file link (.mp4, .webm, .ogg, .mov).");
      return;
    }
    setToolError(null);
    editorRef.current?.focus();
    insertHtmlAtSelection(
      `<video controls class="${styles.richVideo}" src="${url.trim()}"></video><p><br></p>`
    );
    emit();
  }, [emit]);

  const applyHeader = useCallback(
    (level: "H2" | "H3") => {
      exec("formatBlock", level);
    },
    [exec]
  );

  const handleImagePick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleImageUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      setToolError(null);
      setUploading(true);
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) throw new Error("Not signed in");

        const ext = file.name.split(".").pop() || "png";
        const path = `${user.id}/${crypto.randomUUID()}.${ext}`;

        const { error: uploadErr } = await supabase.storage
          .from(STEP_IMAGE_BUCKET)
          .upload(path, file, { contentType: file.type, upsert: false });
        if (uploadErr) throw uploadErr;

        const { data: signed, error: signErr } = await supabase.storage
          .from(STEP_IMAGE_BUCKET)
          .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
        if (signErr || !signed) throw signErr ?? new Error("Could not sign image URL");

        editorRef.current?.focus();
        insertHtmlAtSelection(
          `<img src="${signed.signedUrl}" alt="${file.name.replace(/"/g, "")}" class="${styles.richImage}" />`
        );
        emit();
      } catch (err) {
        setToolError(err instanceof Error ? err.message : "Image upload failed");
      } finally {
        setUploading(false);
      }
    },
    [emit]
  );

  return (
    <div ref={wrapRef} className={`${styles.richTextWrap}${className ? ` ${className}` : ""}`}>
      <div className={styles.richToolbar} role="toolbar" aria-label="Formatting">
        <button
          type="button"
          className={styles.richToolBtn}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyInlineFormat("bold")}
          aria-label="Bold"
          title="Bold"
        >
          <Bold size={13} strokeWidth={2.25} />
        </button>
        <button
          type="button"
          className={styles.richToolBtn}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyInlineFormat("italic")}
          aria-label="Italic"
          title="Italic"
        >
          <Italic size={13} strokeWidth={2.25} />
        </button>
        <button
          type="button"
          className={styles.richToolBtn}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyInlineFormat("underline")}
          aria-label="Underline"
          title="Underline"
        >
          <Underline size={13} strokeWidth={2.25} />
        </button>
        {allowHeaders && (
          <>
            <span className={styles.richToolDivider} aria-hidden="true" />
            <button
              type="button"
              className={styles.richToolBtn}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyHeader("H2")}
              aria-label="Heading 2"
              title="Heading 2"
            >
              <Heading2 size={13} strokeWidth={2.25} />
            </button>
            <button
              type="button"
              className={styles.richToolBtn}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyHeader("H3")}
              aria-label="Heading 3"
              title="Heading 3"
            >
              <Heading3 size={13} strokeWidth={2.25} />
            </button>
          </>
        )}
        <span className={styles.richToolDivider} aria-hidden="true" />
        <button
          type="button"
          className={styles.richToolBtn}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyList("insertUnorderedList")}
          aria-label="Bulleted list"
          title="Bulleted list"
        >
          <List size={13} strokeWidth={2.25} />
        </button>
        <button
          type="button"
          className={styles.richToolBtn}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyList("insertOrderedList")}
          aria-label="Numbered list"
          title="Numbered list"
        >
          <ListOrdered size={13} strokeWidth={2.25} />
        </button>
        <span className={styles.richToolDivider} aria-hidden="true" />
        <button
          type="button"
          className={styles.richToolBtn}
          onMouseDown={(e) => e.preventDefault()}
          onClick={applyCallout}
          aria-label="Callout box"
          title="Callout box"
        >
          <MessageSquareQuote size={13} strokeWidth={2.25} />
        </button>
        <button
          type="button"
          className={`${styles.richToolBtn}${linkActive ? ` ${styles.richToolBtnActive}` : ""}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => openLinkEditor()}
          aria-label={linkActive ? "Edit link" : "Link to another site"}
          aria-pressed={linkActive}
          title={linkActive ? "Edit link (Ctrl+K)" : "Link to another site (Ctrl+K)"}
        >
          <LinkIcon size={13} strokeWidth={2.25} />
        </button>
        {sopLinking && (
          <button
            type="button"
            className={styles.richToolBtn}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => openSopLinkPicker()}
            aria-label="Link to another SOP"
            title="Link to another SOP"
          >
            <FileSymlink size={13} strokeWidth={2.25} />
          </button>
        )}
        <button
          type="button"
          className={styles.richToolBtn}
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleImagePick}
          aria-label="Insert image"
          title="Insert image"
          disabled={uploading}
        >
          <ImageIcon size={13} strokeWidth={2.25} />
        </button>
        <button
          type="button"
          className={styles.richToolBtn}
          onMouseDown={(e) => e.preventDefault()}
          onClick={insertVideo}
          aria-label="Insert video"
          title="Insert video (direct file link)"
        >
          <VideoIcon size={13} strokeWidth={2.25} />
        </button>
        <button
          type="button"
          className={styles.richToolBtn}
          onMouseDown={(e) => e.preventDefault()}
          onClick={insertTable}
          aria-label="Insert table"
          title="Insert table"
        >
          <TableIcon size={13} strokeWidth={2.25} />
        </button>
        {uploading && <span className={styles.richToolStatus}>Uploading…</span>}
        {toolError && (
          <span className={`${styles.richToolStatus} ${styles.richToolStatusError}`}>
            {toolError}
          </span>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={handleImageUpload}
          className={styles.richFileInput}
          aria-hidden="true"
          tabIndex={-1}
        />
      </div>
      <div
        ref={editorRef}
        className={styles.richEditable}
        style={minHeight ? { minHeight } : undefined}
        contentEditable
        suppressContentEditableWarning
        onBeforeInput={handleBeforeInput}
        onInput={emit}
        onBlur={emit}
        onClick={handleEditorClick}
        onKeyDown={handleEditorKeyDown}
        onKeyUp={refreshLinkActive}
        data-placeholder={placeholder}
        aria-label={ariaLabel}
        role="textbox"
        aria-multiline="true"
      />
      {linkEdit && (
        <LinkPopover
          position={linkEdit.position}
          initialUrl={linkEdit.initialUrl}
          initialText={linkEdit.initialText}
          allowTextEdit={linkEdit.allowTextEdit}
          editing={!!linkEdit.anchor}
          onSubmit={handleLinkSubmit}
          onRemove={handleLinkRemove}
          onDismiss={dismissLinkEditor}
        />
      )}
      {sopLinkEdit && sopLinking && (
        <SopLinkPicker
          position={sopLinkEdit.position}
          currentSopId={sopLinking.currentSopId}
          editingSopId={sopLinkEdit.editingSopId}
          editingTitle={sopLinkEdit.editingTitle}
          onPick={handleSopPicked}
          onUnlink={handleSopLinkUnlink}
          onDismiss={dismissSopLinkPicker}
        />
      )}
    </div>
  );
}
