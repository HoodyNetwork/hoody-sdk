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

/** The registry's reads the shell needs (registry.ts binds them when it loads). */
export interface AskRegistryReads {
  anyWaiting: (account: string | null) => boolean;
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
  // Re-renders when any engine changes (registry useEnginesVersion).
  useSyncExternalStore(r?.subscribeAll ?? noSub, r?.version ?? zero, r?.version ?? zero);
  // The shell's chat-attention observer: gates in chats nobody is looking at (core).
  useChatAttentionRev();
  const account = useSyncExternalStore(subscribe, accountNow, accountNow);
  return r ? r.anyWaiting(account) : false;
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
