// What the AI panel shows: a new chat (the dock's own engine), the list of chats, one of them, or a Bot (`href`: its address). Kept for as long as the tab is
// open, so closing the panel or walking to another page never loses the place; another account or realm starts anew.
import { useSyncExternalStore } from 'react';
import { onBump } from '@core';
import { panelAsked } from '@kit/ask.web';

export interface PanelChatRef { sid: string; computer: string; realm: string; id?: string }
export type PanelView = { k: 'new'; fresh?: number } | { k: 'list' } | { k: 'chat'; chat: PanelChatRef; from?: PanelFrom } | { k: 'bot'; href: string };
/** A chat of the panel's own, taken over by the AI page's part with the words not sent yet; `menu`: its menu was pressed, and opens. */
export interface PanelFrom { words: string; menu?: true }

const NEW: PanelView = { k: 'new' };
let view: PanelView | null = null;
let watched = false;
const listeners = new Set<() => void>();

function first(): PanelView {
  const asked = panelAsked();
  if (asked === 'list') return { k: 'list' };
  return asked && asked !== 'new' ? { k: 'chat', chat: { sid: asked, computer: '', realm: '' } } : NEW;
}

function cur(): PanelView {
  if (!watched) {
    watched = true;
    onBump(() => { if (view) setPanelView(NEW); });
  }
  return (view ??= first());
}

export function setPanelView(next: PanelView): void {
  view = next;
  for (const l of listeners) l();
}

const subscribe = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export function usePanelView(): PanelView {
  return useSyncExternalStore(subscribe, cur, cur);
}
