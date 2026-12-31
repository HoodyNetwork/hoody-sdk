// How wide a chat may be: one value for every chat, remembered on this device with the other widths (layouts/paneWidth.ts,
// `hub.v3.pane.chat.column`). It is always a maximum: a chat with less room takes the room there is, and the chosen width comes back
// with the room. Written on the root as --conversation-width, which every part of a chat reads (and as --chat-own, for a page whose
// normal width is another one). Nothing chosen: nothing written, the look's own width holds.
import { useSyncExternalStore } from 'react';
import { readPaneWidth, writePaneWidth } from '../../layouts/paneWidth';

export const CHAT_MIN = 480;
/** The normal width (tokens.css --conversation-width). */
export const CHAT_NORMAL = 760;
/** As wide as there is room, on any screen. */
export const CHAT_FULL = 100_000;

/** 0: nothing chosen. Anything else that is stored and is no width reads as 0 too. */
const KEPT = { min: CHAT_MIN, max: CHAT_FULL, def: 0 };
let chosen: number | undefined;
const heard = new Set<() => void>();

function put(): void {
  const root = document.documentElement;
  for (const name of ['--conversation-width', '--chat-own']) {
    if (chosen) root.style.setProperty(name, `${chosen}px`);
    else root.style.removeProperty(name);
  }
}

/** Read once, at the first chat that is drawn, and in force before it is painted. */
function now(): number {
  if (chosen === undefined) {
    chosen = readPaneWidth('chat', 'column', KEPT);
    if (chosen) put();
  }
  return chosen;
}

const hear = (f: () => void) => {
  heard.add(f);
  return () => { heard.delete(f); };
};

/** The chosen width in px, CHAT_FULL, or 0 for the normal one. */
export const useChatWidth = (): number => useSyncExternalStore(hear, now, () => 0);

export function setChatWidth(w: number): void {
  const next = w === 0 ? 0 : Math.round(Math.min(CHAT_FULL, Math.max(CHAT_MIN, w)));
  if (next === now()) return;
  chosen = next;
  put();
  writePaneWidth('chat', 'column', next);
  heard.forEach((f) => f());
}

/** For tests: the stored value is read again. */
export function forgetChatWidth(): void {
  chosen = undefined;
  for (const name of ['--conversation-width', '--chat-own']) document.documentElement.style.removeProperty(name);
}
