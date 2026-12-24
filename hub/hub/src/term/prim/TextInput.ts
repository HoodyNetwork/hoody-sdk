// TextInput: one line of editable text. It edits only while it has the focus.
import { useMemo, useRef, type ReactElement } from 'react';
import { el } from './otui';
import { useFocusChange, useFocusable, type Focusable, type KeyHandler } from './focus';
import { colour, fill } from './tokens';
import { mergeRefs, useSem, type Sem } from './semantics';
import { enginePaste, NOT_EDITING, type PasteEvent } from './FieldInput';

/** The engine's input, as this file uses it (its paste). */
type EngineEditor = { insertText(text: string): void; isDestroyed: boolean };

export interface TextInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit?: (value: string) => void;
  placeholder?: string;
  width?: number | `${number}%`;
  grow?: number;
  disabled?: boolean;
  autoFocus?: boolean;
  /** Sees each key first; true = taken (the input does not get it). Tab never reaches it. */
  onKey?: KeyHandler;
  /** Called when the focus arrives (true) or leaves (false). */
  onFocusChange?: (focused: boolean) => void;
  sem?: Sem;
  /** Receives the focus handle. */
  handle?: { current: Focusable | null };
}

/** Renders a terminal text editor for a control. */
export function TextInput(p: TextInputProps): ReactElement {
  // The engine input, for its paste.
  const node = useRef<EngineEditor | null>(null);
  // Printable keys and editing keys are the input's own; Tab still moves the focus (FocusRoot sees it first).
  const f = useFocusable({ editor: true, disabled: p.disabled, auto: p.autoFocus ? 'explicit' : undefined, onKey: (k) => p.onKey?.(k) === true || !NOT_EDITING.has(k.name) });
  if (p.handle) p.handle.current = f;
  useFocusChange(f.focused, p.onFocusChange);
  const semRef = useSem(p.sem, { role: 'textbox', disabled: p.disabled, focus: f, value: p.value });
  const ref = useMemo(() => mergeRefs(f.ref, semRef, (n: unknown) => {
    // Only the engine input (a disabled TextInput draws a box, which is no editor).
    node.current = n && typeof (n as { insertText?: unknown }).insertText === 'function' ? n as EngineEditor : null;
  }), [f.ref, semRef]);
  const props: Record<string, unknown> = {
    ref, value: p.value, focused: f.focused && !p.disabled, placeholder: p.placeholder ?? '',
    // Disabled = inert at every boundary: no focus by click, no edit, no paste, no callback.
    onInput: (v: string) => { if (!p.disabled) p.onChange(v); else return; },
    onSubmit: (v: string) => { if (!p.disabled) p.onSubmit?.(v); },
    onMouseDown: () => { if (!p.disabled) f.focus(); },
    // A paste is inserted as editorText makes it (no C1 controls, bidi overrides or escapes), never the raw bytes.
    onPaste: (e: PasteEvent) => { if (p.disabled) e.preventDefault(); else enginePaste(node.current, e); },
    flexShrink: 1,
  };
  if (p.width !== undefined) props.width = p.width;
  if (p.grow !== undefined) props.flexGrow = p.grow; else if (p.width === undefined) props.width = 24;
  // Disabled: no engine input at all (the engine focuses and edits an input on its own click), only its text.
  if (p.disabled) {
    const w: Record<string, unknown> = { ref, flexShrink: 1, height: 1 };
    if (p.width !== undefined) w.width = p.width; else if (p.grow !== undefined) w.flexGrow = p.grow; else w.width = 24;
    return el('box', w, el('text', { fg: colour('faint') }, p.value || p.placeholder || ''));
  }
  const fg = colour('ink');
  if (fg) Object.assign(props, { textColor: fg, focusedTextColor: fg, placeholderColor: colour('faint'), cursorColor: fill('focus') });
  return el('input', props);
}
