// dockState.ts: what the shell reads of the Ask dock while neither the dock's panel nor the engines may be loaded: the
// "needs you" dot (useAskWaiting), the Agent button's running count (useAskActivityLabel), and Ctrl/⌘J's focus questions
// (focusAsk, askHasFocus). The panel (AskPanel.tsx, its own chunk: dockLoad.tsx) registers its root and composer here, and
// the registry (registry.ts, in the engine's chunk: engineBoot.ts) binds its reads here when it loads. The web Hub loads
// that chunk before its first render (app/main.tsx), so the shell never draws without them; until it is bound (a
// terminal's shell start, a test that loads no engine) the dot is off and no count is shown, as with no engine at all.
import { useMemo, useSyncExternalStore } from 'react';
import { focusCard, useShellData, useStrings } from '@kit';
import { hostEnv, useChatAttentionRev, useCurrentComputer, type Target } from '@core';
import { snapshot, subscribe } from '@core/shell';
import type { Activity } from './activity';
import type { Slot } from './engine';
import type { activitySource as ActivitySource } from './registry';
import strings from './strings.en.json';

/** Where the panel's chat is: the parts that name its engine. */
export interface AskPlace { account: string; project: string; computer: string; realm: string }

/** The registry's reads the shell needs (registry.ts binds them when it loads). */
export interface AskRegistryReads {
  anyWaiting: (account: string | null) => boolean;
  openGates?: (account: string | null) => string[];
  gateIn?: (at: AskPlace) => string | null;
  activitySource: typeof ActivitySource;
  slotKey: (s: Slot) => string;
  subscribeAll: (l: () => void) => () => void;
  version: () => number;
}
let reads: AskRegistryReads | null = null;
const bound = new Set<() => void>();
/** registry.ts, once, as it loads. */
export function bindAskRegistry(r: AskRegistryReads): void {
  reads = r;
  for (const l of [...bound]) l();
}
const subscribeBound = (l: () => void) => { bound.add(l); return () => { bound.delete(l); }; };
const readsNow = () => reads;
function useReads(): AskRegistryReads | null { return useSyncExternalStore(subscribeBound, readsNow, readsNow); }
// The shell keeps showing the same activity across page visits.
const accountNow = () => snapshot().account;
const realmNow = () => snapshot().realm;
const zero = () => 0;
const noSub = () => () => {};

type T = ReturnType<typeof useStrings<typeof strings>>;

// ---- module state: the mounted panel's root and composer (for focusAsk and askHasFocus) ----
let composerEl: HTMLTextAreaElement | null = null;
let panelEl: HTMLElement | null = null;

/** The panel's root while it is mounted; returns the undo (AskPanel's mount effect). */
export function holdAskPanel(el: HTMLElement | null): () => void {
  panelEl = el;
  return () => {
    if (panelEl === el) panelEl = null;
  };
}
/** The shown conversation's composer; returns the undo (the conversation's effect). */
export function holdAskComposer(el: HTMLTextAreaElement | null): () => void {
  composerEl = el;
  return () => {
    if (composerEl === el) composerEl = null;
  };
}

// The chat whose talk the panel draws now, as `<computer>|<realm>/<sid>` (the menu's own name for it); null without one.
let shownChat: string | null = null;
const shownHears = new Set<() => void>();
const onShownChat = (l: () => void) => { shownHears.add(l); return () => { shownHears.delete(l); }; };
const shownChatNow = () => shownChat;
/** The panel names the chat it draws; returns the undo (an effect of the conversation). */
export function holdDockChat(id: string | null): () => void {
  const put = (next: string | null) => { if (next !== shownChat) { shownChat = next; for (const l of [...shownHears]) l(); } };
  put(id);
  return () => { if (shownChat === id) put(null); };
}
export const useDockChat = (): string | null => useSyncExternalStore(onShownChat, shownChatNow, shownChatNow);

/** Focus the Ask dock: an open card that can be answered (kit focusCard: its answer field, else the card itself, never
 *  Allow once, so a typed "yes, but" allows nothing), else the composer. False when the panel is not mounted. */
export function focusAsk(): boolean {
  // A plain list: the terminal's own selector reader (term/jsx/element.ts) knows no :is().
  const card = panelEl?.querySelector<HTMLElement>('[data-ask-gate] button:not([disabled]), [data-ask-gate] textarea:not([disabled]), [data-ask-gate] input:not([disabled])')?.closest<HTMLElement>('[data-ask-gate]');
  if (card) { focusCard(card, 'field', true); return true; }
  if (!composerEl) return false;
  composerEl.focus({ preventScroll: false });
  return true;
}
/** Whether focus is inside the Ask panel now (Ctrl/⌘J toggles between dock and page). */
export function askHasFocus(): boolean { return !!panelEl && hostEnv().browserPage === true && panelEl.contains(document.activeElement); }

/** True while any conversation of the shown account waits for the person: the "needs you" dot. */
export function useAskWaiting(): boolean {
  const r = useReads();
  // The shell's chat-attention observer: gates in chats nobody is looking at (core).
  const seen = useChatAttentionRev();
  const account = useSyncExternalStore(subscribe, accountNow, accountNow);
  // The answer itself is followed, not the engines' count: that one rises with every piece of a reply, and the menu and the
  // top bar would be drawn again with each.
  const now = () => (r ? waitingNow(r, account, seen) : false);
  return useSyncExternalStore(r?.subscribeAll ?? noSub, now, now);
}
/** anyWaiting reads the stored conversations: asked once per change, however many parts of the shell show the dot. */
let waitingRead: { r: AskRegistryReads; version: number; account: string | null; seen: number; is: boolean } | null = null;
function waitingNow(r: AskRegistryReads, account: string | null, seen: number): boolean {
  const version = r.version(), was = waitingRead;
  if (was && was.r === r && was.version === version && was.account === account && was.seen === seen) return was.is;
  const is = r.anyWaiting(account);
  waitingRead = { r, version, account, seen, is };
  return is;
}

/** The open chats that wait for the person now, each as `<computer>|<realm>/<sid>`: every list of chats adds them to what it read
 *  (registry openGates). The same set until one comes or goes. */
export function useOpenGates(): ReadonlySet<string> {
  const r = useReads();
  const now = () => r?.openGates?.(accountNow()).join('\n') ?? '';
  const keys = useSyncExternalStore(r?.subscribeAll ?? noSub, now, now);
  return useMemo(() => new Set(keys ? keys.split('\n') : []), [keys]);
}

/** The panel's own chat in this place when it waits for the person, as `<realm>/<sid>` (registry gateIn); null when it does not. */
export function usePanelGate(at: AskPlace | null): string | null {
  const r = useReads();
  const now = () => (at ? r?.gateIn?.(at) ?? null : null);
  return useSyncExternalStore(r?.subscribeAll ?? noSub, now, now);
}

/** The panel's computer: the slot its engine is keyed by, and the target its agent is reached at; null without one. */
function useCurrentSlot(): { slot: Slot; target: Target } | null {
  const account = useSyncExternalStore(subscribe, accountNow, accountNow);
  const realm = useSyncExternalStore(subscribe, realmNow, realmNow);
  const shell = useShellData();
  const target = useCurrentComputer();
  const comp = shell.computers.find((c) => c.id === (target?.container.id ?? shell.computerId));
  if (!account || !target) return null;
  return { slot: { account, project: target.project.id, computer: target.container.id, realm, name: comp?.name ?? '', server: target.container.server_name }, target };
}

function useActivitySource(r: AskRegistryReads | null) {
  const cur = useCurrentSlot();
  const key = cur && r ? r.slotKey(cur.slot) : '';
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the slot key and routing server identify the source
  return useMemo(() => (cur && r ? r.activitySource(cur.slot, cur.target) : null), [r, key, cur?.slot.server]);
}

const unknownActivity = () => null;
/** Follow the running count for the panel's computer. An unknown count stays hidden. */
export function useAskActivityWith(r: AskRegistryReads | null): Activity | null {
  const src = useActivitySource(r);
  return useSyncExternalStore(src?.subscribe ?? noSub, src?.get ?? unknownActivity, unknownActivity);
}

/** Follow the latest phase of each conversation in Recent, retaining it between reads. */
export function useAskPhasesWith(r: AskRegistryReads | null): Readonly<Record<string, string>> | null {
  const src = useActivitySource(r);
  return useSyncExternalStore(src?.subscribe ?? noSub, src?.phases ?? unknownActivity, unknownActivity);
}

/** The count in words for an aria label: "2 conversations running, 1 needs you"; '' when none runs or not known. */
export function activityLabel(a: Activity | null, t: T): string {
  if (!a || !a.running) return '';
  const run = t('ask.activity', { count: a.running });
  return a.waiting ? t('ask.activityWaiting', { running: run, count: a.waiting }) : run;
}
/** The shell's activity count and its accessible label. */
export function useAskActivityLabel(): { activity: Activity | null; label: string } {
  const t = useStrings(strings);
  const activity = useAskActivityWith(useReads());
  return { activity, label: activityLabel(activity, t) };
}
