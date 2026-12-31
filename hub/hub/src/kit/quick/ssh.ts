// The window for a server over SSH that is no Hoody computer, asked for from the menu: the menu only asks here; the Board's own window
// (pages/board/quick) is drawn once, beside the page. The kept servers themselves are the account's (core/sshServers).
import type { KeptSsh } from '@core';

/** What the window is for: a new connection, a kept one to open, or a kept one to change. */
export type SshAsk = { readonly how: 'new' } | { readonly how: 'open' | 'change'; readonly kept: KeptSsh };

let asked: (SshAsk & { readonly n: number }) | null = null;
let count = 0;
const heard = new Set<() => void>();
const say = () => { for (const fn of heard) fn(); };
export const sshWindow = {
  subscribe(this: void, fn: () => void): () => void {
    heard.add(fn);
    return () => { heard.delete(fn); };
  },
  asked: () => asked,
  open(ask: SshAsk): void { asked = { ...ask, n: ++count }; say(); },
  close(): void { if (asked) { asked = null; say(); } },
};
