// dockLoad.tsx: the Ask dock's panel as its own chunk. The shell draws the dock frame at once; the panel (AskPanel.tsx,
// with the conversation column, the composer and the kit's conversation UI) loads on idle, on intent (shell/askWarm.ts)
// or on first open. Until it arrives the dock shows its frame alone. A failed load says so in an
// error band with Try again (and the shell's "Hub was updated" notice when a deploy removed the
// chunk: shell/staleChunk.ts). Everything the shell reads while the panel is not loaded (the "needs you" dot, the
// running count, Ctrl/⌘J's focus questions) is in dockState.ts; the engines live in registry.ts, never in the panel.
import { useEffect, useRef, useState } from 'react';
import { Band, Button, useStrings } from '@kit';
import { focusAskDock, openAskDock, useAskDock } from '@kit/ask';
import { hostEnv } from '@core';
import { inTime } from '@shell/staleChunk';
import { useOnContextSwitch } from '@shell/switch';
import { holdTyping, typeHere, type HeldTyping } from '@shell/typedAhead';
import { PanelGuard } from './PanelGuard';
import { setPanelView } from './panelView';
import type * as Panel from './AskPanel';
import type { AskPanelProps } from './AskPanel';
import strings from './strings.en.json';

type PanelModule = typeof Panel;

let loaded: PanelModule | null = null;
let loading: Promise<PanelModule> | null = null;

/** Loads the panel's chunk once (a failed load may be tried again). */
export function preloadAskPanel(): Promise<PanelModule> {
  return (loading ??= import('./AskPanel').then(
    (m) => (loaded = m),
    (e: unknown) => {
      loading = null;
      throw e;
    },
  ));
}

function AskPanelLoader(props: AskPanelProps) {
  const [mod, setMod] = useState<PanelModule | null>(() => loaded);
  const t = useStrings(strings);
  const { close } = useAskDock();
  const [failed, setFailed] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  // Drawn before the chunk was in: the open put focus on the dock itself (it had no control yet).
  const late = useRef(!loaded);
  // What is typed until the composer stands is kept (shell/typedAhead.ts): the open puts the focus on the dock itself, and a
  // text field out of sight takes it over there. The focus moved elsewhere drops the text.
  const held = useRef<HeldTyping | null>(null);
  useEffect(() => {
    // Asked first: a terminal has no document.
    if (mod || failed || hostEnv().browserPage !== true) return;
    const dock = document.querySelector<HTMLElement>('[data-hub-dock]');
    if (!dock) return;
    const hold = () => {
      if (document.activeElement !== dock || held.current) return;
      const mine: HeldTyping = holdTyping(dock.getAttribute('aria-label') ?? '', { into: dock, leave: () => {
        if (held.current !== mine) return;
        held.current = null;
        mine.drop();
      } });
      held.current = mine;
    };
    hold();
    dock.addEventListener('focusin', hold);
    return () => dock.removeEventListener('focusin', hold);
  }, [mod, failed]);
  const letGo = () => {
    const mine = held.current;
    held.current = null;
    return mine;
  };
  useEffect(() => () => letGo()?.drop(), []);
  // What was typed before a failed load waits as the panel's draft: Try again brings it back. Typed in between and failed
  // again, it goes on a new line below.
  const waiting = useRef('');
  // Words typed under one account or realm never reach the next (the shell drops the draft: AppShell.tsx).
  useOnContextSwitch(() => {
    waiting.current = '';
    letGo()?.drop();
  });
  useEffect(() => {
    if (!failed) return;
    const typed = letGo()?.release() ?? '';
    if (typed === '') return;
    const text = waiting.current === '' ? typed : `${waiting.current}\n${typed}`;
    waiting.current = text;
    document.querySelector<HTMLElement>('[data-hub-dock]')?.focus({ preventScroll: true });
    openAskDock(text);
  }, [failed]);
  useEffect(() => {
    if (mod) return;
    let live = true;
    inTime(preloadAskPanel()).then(
      async (m) => {
        await held.current?.settled();
        if (live) setMod(m);
      },
      (e: unknown) => { if (live) setFailed(e ?? new Error('ask panel')); },
    );
    return () => { live = false; };
  }, [mod, attempt]);
  // The panel came after the open: focus goes where an open puts it (an open card, else the composer) when it still rests on
  // the dock itself, never when the person moved it, and never for a dock restored open at load (focus is not in the dock).
  useEffect(() => {
    if (!mod || !late.current) return;
    late.current = false;
    if (hostEnv().browserPage !== true) return;
    requestAnimationFrame(() => {
      const dock = document.querySelector<HTMLElement>('[data-hub-dock]');
      const mine = letGo();
      if (!mine) {
        if (dock && document.activeElement === dock) focusAskDock();
        return;
      }
      const text = mine.release();
      focusAskDock();
      if (text === '') return;
      // A card that waits for an answer takes the focus before the composer: words typed blind are no answer to it. They go
      // into the same chat's message field, so the card stays in view; without one they wait as a draft.
      if (document.activeElement?.closest('[data-ask-gate]')) {
        [...(dock?.querySelectorAll<HTMLTextAreaElement>('textarea:not([disabled])') ?? [])].find((f) => !f.closest('[data-ask-gate]'))?.focus();
        if (document.activeElement?.closest('[data-ask-gate]')) { openAskDock(text); return; }
      }
      if (!typeHere(text)) openAskDock(text);
    });
  }, [mod]);
  // Closed on a fault, it opens again on the message box, where the words typed so far stand, never on the part that failed.
  if (mod) return <PanelGuard onRetry={mod.freshFaces} onClose={() => { setPanelView({ k: 'new' }); close(); }}><mod.AskPanel {...props} /></PanelGuard>;
  // Leave the frame in place while loading. A failed load offers details and Try again.
  if (!failed) return null;
  return (
    <Band tone="danger" error={failed} actions={<Button size="sm" variant="secondary" onPress={() => { setFailed(null); setAttempt((n) => n + 1); }}>{t('ask.tryAgain')}</Button>} />
  );
}

/** The dock's panel (AskPanel.tsx), loaded on first draw. `preload` starts the load early (absent on a stand-in panel). */
export const AskPanel: ((props: AskPanelProps) => ReturnType<typeof AskPanelLoader>) & { preload?: () => Promise<void> } = Object.assign(AskPanelLoader, {
  preload: (): Promise<void> => preloadAskPanel().then(() => undefined),
});
