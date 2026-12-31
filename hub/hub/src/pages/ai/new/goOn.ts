// A message written and sent in the box of a folder's page: New chat takes it over and sends it by itself, once. In memory only and for a
// short time, so neither a link nor a reload ever sends anything, and only for the very message, computer, realm and folder it was pressed
// for: where something else stands in New chat, or it has to ask first, the message waits there for the person's own Send.
import { onBump } from '@core';

/** How long New chat may take to be ready. */
const GOES_MS = 20_000;

/** Where the message was sent: the computer, the realm and the folder of that page. */
export interface SentAt { cid: string; realm: string; folder: string }
let pressed: (SentAt & { words: string; until: number }) | null = null;
onBump(() => { pressed = null; });

export function sendInNewChat(at: SentAt, words: string, now = Date.now()): void {
  pressed = { cid: at.cid, realm: at.realm, folder: at.folder, words: words.trim(), until: now + GOES_MS };
}

/** The person changes something in New chat first: from here on only their own Send starts it. */
export function dropSent(): void { pressed = null; }

/** Whether this message was sent in the folder's box already. True once. */
export function takeSent(at: SentAt, words: string, now = Date.now()): boolean {
  const p = pressed;
  if (!p) return false;
  if (now > p.until) { pressed = null; return false; }
  if (p.cid !== at.cid || p.realm !== at.realm || p.folder !== at.folder || p.words !== words.trim()) return false;
  pressed = null;
  return true;
}
