// The only file that names OpenTUI's intrinsic elements. Everything else in the Hub builds on the typed components of
// this directory (prim.lint.term.test.ts enforces it), so the engine can change under them.
import { createElement, type ReactElement, type ReactNode } from 'react';
export { createCliRenderer, type CliRenderer, type KeyEvent, type MouseEvent, type BoxRenderable, type ScrollBoxRenderable, TextAttributes } from '@opentui/core';
/** The engine's scroll box class, for `instanceof` (never its name: the shipped bundle is minified and renames classes). */
export { ScrollBoxRenderable as ScrollBoxClass } from '@opentui/core';
export { createRoot, useKeyboard, useRenderer, useTerminalDimensions } from '@opentui/react';
import * as OTReact from '@opentui/react';
import { RGBA, TextRenderable } from '@opentui/core';
import { HOST_TEXT_FILTER } from './safe';
import { plainInk, setPaint } from './tokens';

// Colours that are not RGB values: a 16-palette slot or 256 index keeps its slot (the engine writes 30-37 / 90-97 or
// 38;5;n), 'fg' / 'bg' are the terminal's own colours (39 / 49). `ref` is the slot's reference value (tests, blends).
setPaint((s, ref) => (s === 'fg' ? RGBA.defaultForeground(ref) : s === 'bg' ? RGBA.defaultBackground(ref) : RGBA.fromIndex(s, ref)));

/** Nothing but spaces: the gap between two parts of a row. It keeps its cells when the row is tight and the words beside it
 *  are cut. Without that, a name and its state would run together ("shoe-green.jpg● No lon…").
 *  Kept by a least width, not by refusing to shrink: in a column a gap may still give up its line. */
export const isGap = (s: string): boolean => /^ +$/.test(s);

// Loose text: a string React draws outside any text (a component that returns a bare string into a box: Logs' program
// output, Programs' port rows, AI's Claude status) becomes an engine text of its own (fork patch 0002), whose colour
// was the engine's fixed white: white on the light page, SGR 97 on a light 16-colour terminal. It takes the colour of
// words that name none (plainInk) instead. Hooked on the content setter, which the engine's constructor calls for
// loose text only (an element text gets its words as child nodes, never `content`); it acts once, on the first words,
// and only while the colour is still the engine's own white. otui.looseInk.term.test.tsx fails if the hook stops
// taking. The same rule belongs in the fork's loose-text branch at its next rebuild (src/term/docs/fork.md).
// The hook also keeps the gap between two parts (`{name}{' '}<StatusPill/>` returned by a component): see isGap.
const contentProp = Object.getOwnPropertyDescriptor(TextRenderable.prototype, 'content');
if (contentProp?.set && contentProp.get) {
  const setContent = contentProp.set;
  Object.defineProperty(TextRenderable.prototype, 'content', {
    ...contentProp,
    set(this: TextRenderable & { __inked?: boolean; __gap?: boolean }, v: unknown) {
      setContent.call(this, v);
      const gap = typeof v === 'string' && isGap(v);
      if (gap || this.__gap) this.minWidth = gap ? v.length : 0;
      this.__gap = gap;
      if (this.__inked || typeof v !== 'string' || v === '') return;
      this.__inked = true;
      const ink = plainInk();
      const [r, g, b, a] = this.fg.toInts();
      if (ink !== undefined && r === 255 && g === 255 && b === 255 && a === 255 && this.fg.intent === 'rgb') this.fg = ink;
    },
  });
}

// Output safety (prim/safe.ts): every string the React host hands the engine goes through HOST_TEXT_FILTER. The patched
// OpenTUI build exports setHostTextFilter; until it is installed the loader's fork delta publishes the same setter on a
// global (scripts/term/fork-deltas.ts). Neither = refuse to load: nothing may draw unfiltered.
type SetFilter = (f: typeof HOST_TEXT_FILTER | null) => void;
const setHostTextFilter = ((OTReact as Record<string, unknown>).setHostTextFilter
  ?? (globalThis as Record<symbol, unknown>)[Symbol.for('opentui.react.setHostTextFilter')]) as SetFilter | undefined;
if (typeof setHostTextFilter !== 'function') {
  throw new Error('TERM_UNSAFE_OUTPUT: @opentui/react has no host text filter (load through scripts/term/loader.ts, or install the patched build)');
}
setHostTextFilter(HOST_TEXT_FILTER);

type Tag = 'box' | 'text' | 'span' | 'scrollbox' | 'input' | 'br';
/** Creates a renderer element from its tag and props. */
export function el(tag: Tag, props: Record<string, unknown> | null, ...children: ReactNode[]): ReactElement {
  return createElement(tag as string, props, ...children);
}
