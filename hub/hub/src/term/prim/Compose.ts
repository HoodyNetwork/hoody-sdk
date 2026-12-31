// Compose: the message editor of a chat composer (kit/agent Composer.term). The engine's multiline editor with the key
// rule a chat needs, which a form's multiline field (FieldInput, Enter = new line) does not have:
//
//   Enter                 send (onSubmit)
//   Alt+Enter, Ctrl+J     new line (every xterm-class terminal tells these from Enter: ESC CR and LF)
//   Shift+Enter           new line where the terminal reports it (kitty keyboard protocol, modifyOtherKeys); elsewhere
//                         the terminal sends a plain CR, indistinguishable from Enter, so it sends: the hint says Alt+Enter
//   Esc, PgUp, PgDn, Tab  never the editor's (the host closes menus, the transcript scrolls, the focus moves)
//   Alt+letter            never the editor's (host chords: Alt+J the Ask dock)
//   Home, End             the editor's while it holds text; on an EMPTY editor they move nothing, so they pass to the host
//                         (the transcript: End jumps to the newest message)
//
// The value is controlled like FieldInput's. Paste arrives whole (bracketed paste) at `onPaste` first: return true to take
// it (a paste of file paths attaches them there) or false to have it inserted. The caret offset is reported, and a
// handle can focus, insert at the caret and place the caret. The box grows with its wrapped lines, minLines..maxLines.
// Text safety: the editor is written to directly, past the React host's text filter, so everything written into it (a
// value the caller sets, a handle insert, a paste) passes editorText (safe.ts) first: a character that could steer the
// terminal is marked or removed, TAB, LF and CR stay. A caller value it changes is put in the editor filtered and the
// filtered text is reported back through onChange, so what is sent is what is shown.
import { createElement, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactElement, type Ref } from 'react';
import { flushSync } from '@opentui/react';
import type { TextareaRenderable } from '@opentui/core';
import type { BoxRenderable } from './otui';
import { useFocusChange, useFocusable, type Key, type KeyHandler } from './focus';
import { engineOffsetOf, unitsOf, type MeasureText } from './Caret';

/** The editor's own offset rule (its width method and tab width): Caret.ts converts with it. */
const measureOf = (n: TextareaRenderable): MeasureText => (s) => n.editBuffer.measureText(s);
import { colour, fill } from './tokens';
import { useSem, type Sem } from './semantics';
import { editorText } from './safe';

export interface ComposeHandle {
  focus(): void;
  blur(): void;
  /** Inserts at the caret (replacing a selection), as typing would. */
  insert(text: string): void;
  /** The caret, as a UTF-16 offset into the value. */
  caret(): number;
  setCaret(offset: number): void;
  readonly focused: boolean;
}

export interface ComposeProps {
  value: string;
  onChange: (value: string) => void;
  /** Enter. */
  onSubmit?: () => void;
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  minLines?: number;
  maxLines?: number;
  /** Keys before the editor's own: return true to take one (it then never edits). */
  onKey?: KeyHandler;
  /** A paste, whole: true = taken here (not inserted). */
  onPaste?: (text: string) => boolean;
  /** The caret moved (UTF-16 offset) in the text the editor holds then: `value` may still be the one before a letter just typed. */
  onCaret?: (offset: number, text: string) => void;
  onFocusChange?: (focused: boolean) => void;
  handle?: Ref<ComposeHandle>;
  sem?: Sem;
}

/** Keys the editor never takes. */
const NOT_EDITOR = new Set(['escape', 'pageup', 'pagedown', 'tab']);

/** The chat key rule, as the engine's textarea bindings (they replace its defaults for these keys). */
const BINDINGS = [
  { name: 'return', action: 'submit' },
  { name: 'kpenter', action: 'submit' },
  { name: 'return', meta: true, action: 'newline' },
  { name: 'return', shift: true, action: 'newline' },
  { name: 'linefeed', action: 'newline' },
  { name: 'j', ctrl: true, action: 'newline' },
] as const;
const ANSI = /\x1b\[[0-?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(\x07|\x1b\\)|\x1b[@-_]/g;

const editors = new WeakSet<object>();
/** Whether Enter `k` sends the message in this editor, so it is a press, not text (Overlay.ts, "Keys that come together"). */
export const enterSends = (editor: object, k: Pick<Key, 'name' | 'shift' | 'meta'>): boolean => editors.has(editor) && (k.name === 'return' || k.name === 'kpenter') && !k.shift && !k.meta;

/** Provides the terminal message editing surface. */
export function Compose(p: ComposeProps): ReactElement {
  const node = useRef<TextareaRenderable | null>(null);
  const routed = useRef<Key | null>(null);
  const live = useRef(p);
  live.current = p;
  const emitted = useRef<string | null>(null);
  /** Letters and Enter in one read: the caller has not drawn the last letters yet. Before Enter goes to anyone they are told and drawn
   *  (live.current is then the new drawing's), and then the caret, which the caller reads against the drawn text: a list the letters
   *  open ("/", "@") is open for that Enter, and what is sent is whole. */
  const tellWhole = (): void => {
    const n = node.current;
    if (!n || n.isDestroyed || live.current.disabled) return;
    const text = n.plainText;
    if (text === live.current.value) return;
    flushSync(() => { emitted.current = text; live.current.onChange(text); });
    if (!n.isDestroyed) flushSync(() => { live.current.onCaret?.(unitsOf(n.plainText, n.cursorOffset, measureOf(n)), n.plainText); });
  };
  const f = useFocusable({
    editor: true,
    disabled: p.disabled,
    auto: p.autoFocus ? 'explicit' : undefined,
    onKey: (k) => {
      routed.current = k;
      if (node.current && enterSends(node.current, k)) tellWhole();
      if (live.current.onKey?.(k) === true) { k.preventDefault(); return true; }
      if (NOT_EDITOR.has(k.name)) return false;
      // Alt+letter is not the editor's (it binds none): the host's chords (Alt+J opens the Ask dock) reach it from a composer.
      if (k.meta && !k.ctrl && /^[a-z]$/.test(k.name)) return false;
      if ((k.name === 'home' || k.name === 'end') && !k.ctrl && !k.meta && !k.shift && (node.current?.plainText ?? '') === '') return false;
      const e = node.current;
      // The focus moved in the store but the engine has not committed it yet: give the engine its focus and the key.
      if (e && !e.isDestroyed && !e.focused) { e.focus(); e.handleKeyPress(k); k.preventDefault(); }
      return true;
    },
  });
  useFocusChange(f.focused, p.onFocusChange);
  const semRef = useSem(p.sem, { role: 'textbox', disabled: p.disabled, focus: f, value: p.value, multiline: true });
  const setRef = useCallback((n: TextareaRenderable | null) => { node.current = n; if (n) editors.add(n); f.ref.current = n as unknown as BoxRenderable; semRef(n); }, [f.ref, semRef]);
  const syncing = useRef(false);
  const [lines, setLines] = useState(Math.max(1, p.minLines ?? 1));
  const fit = useCallback(() => {
    const n = node.current;
    if (!n || n.isDestroyed) return;
    // Every wrapped line of the text, not only those the box shows now: virtualLineCount stops at the box's height, so a
    // one-row box given a long text by the caller (a picked suggestion, a kept draft) said 1 and never grew.
    const total = (n as unknown as { editorView?: { getTotalVirtualLineCount?(): number } }).editorView?.getTotalVirtualLineCount?.();
    const want = Math.min(Math.max(total || n.virtualLineCount || 1, p.minLines ?? 1), p.maxLines ?? 8);
    setLines((l) => (l === want ? l : want));
  }, [p.minLines, p.maxLines]);
  // Controlled: the caller's value goes into the editor when the CALLER changed it (or refused an edit: the value it holds
  // stayed while the editor moved on and was told). Text the person typed that the engine has not reported yet (keys
  // handed over in the same tick as a focus move, before a re-render) is never written over: it is reported instead.
  const synced = useRef(p.value);
  useLayoutEffect(() => {
    const n = node.current;
    if (!n || n.isDestroyed) return;
    const now = n.plainText;
    const callerMoved = p.value !== synced.current;
    synced.current = p.value;
    if (now === p.value) { emitted.current = null; return; }
    if (now === emitted.current && !callerMoved) return;
    if (!callerMoved && now !== emitted.current) { emitted.current = now; live.current.onChange(now); return; }
    const want = editorText(p.value);
    if (now !== want) {
      syncing.current = true;
      try { n.replaceText(want); n.gotoBufferEnd(); } finally { syncing.current = false; }
      fit();
    }
    // The caller holds text the editor may not show (a control or format character): it is told what the editor holds.
    if (want !== p.value) { emitted.current = want; live.current.onChange(want); }
  });
  useEffect(fit, [fit]);
  // A kept draft (text held at mount) is continued at its end, as a browser field is after its value is restored.
  useEffect(() => { const n = node.current; if (n && !n.isDestroyed && p.value) n.gotoBufferEnd(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The engine wraps with the width layout gives it, which comes after mount and changes with the pane: the text is
  // counted again when the editor's width changes (a no-op when the count stands). The engine takes a new width in at
  // its next paint, so the count is read after that.
  const soon = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resized = useCallback(() => {
    if (soon.current !== null) clearTimeout(soon.current);
    soon.current = setTimeout(() => { soon.current = null; fit(); }, 0);
  }, [fit]);
  useEffect(() => () => { if (soon.current !== null) clearTimeout(soon.current); }, []);
  useImperativeHandle(p.handle, () => ({
    focus: f.focus,
    blur: f.blur,
    insert: (text: string) => { const n = node.current; if (n && !n.isDestroyed && !live.current.disabled) n.insertText(editorText(text)); },
    caret: () => { const n = node.current; return n && !n.isDestroyed ? unitsOf(n.plainText, n.cursorOffset, measureOf(n)) : p.value.length; },
    setCaret: (o: number) => { const n = node.current; if (n && !n.isDestroyed) n.cursorOffset = engineOffsetOf(n.plainText, o, measureOf(n)); },
    get focused() { return f.focused; },
  }), [f, p.value.length]);
  const fg = colour(p.disabled ? 'faint' : 'ink');
  const props: Record<string, unknown> = {
    ref: setRef,
    initialValue: p.value,
    focused: f.focused && !p.disabled,
    placeholder: p.placeholder ?? null,
    height: lines,
    wrapMode: 'word',
    keyBindings: BINDINGS,
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 1,
    onSubmit: () => {
      // An Enter that did not come through onKey above: the caller's onSubmit would send the text without its last letters.
      tellWhole();
      if (!live.current.disabled) live.current.onSubmit?.();
    },
    onContentChange: () => {
      const n = node.current;
      if (!n || syncing.current) return;
      const v = n.plainText;
      fit();
      if (v !== live.current.value) { emitted.current = v; live.current.onChange(v); }
    },
    onCursorChange: () => { const n = node.current; if (n) live.current.onCaret?.(unitsOf(n.plainText, n.cursorOffset, measureOf(n)), n.plainText); },
    onPaste: (e: { bytes: Uint8Array; preventDefault(): void }) => {
      if (live.current.disabled) { e.preventDefault(); return; }
      const text = new TextDecoder().decode(e.bytes).replace(ANSI, '');
      // Taken by the caller, or inserted here filtered: the engine's own insert would keep C1 controls and bidi overrides.
      e.preventDefault();
      if (live.current.onPaste?.(text) === true) return;
      const n = node.current;
      const clean = editorText(text);
      if (n && !n.isDestroyed && clean !== '') n.insertText(clean);
    },
    onMouseDown: () => { if (!live.current.disabled) f.focus(); },
    // A key the focus store did not route here (the engine still had this editor focused while the store moved on).
    onKeyDown: (k: Key) => { if (routed.current !== k) k.preventDefault(); },
    // Selected text as a field draws it (FieldInput `colours`): `bg` words on the focus fill.
    ...(fg ? { textColor: fg, focusedTextColor: fg, placeholderColor: colour('faint'), cursorColor: fill('focus'), selectionBg: fill('focus'), selectionFg: colour('bg') } : {}),
  };
  return createElement('box', { flexGrow: 1, flexShrink: 1, minWidth: 1, onSizeChange: resized }, createElement('textarea', props));
}
