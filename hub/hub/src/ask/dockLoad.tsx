// dockLoad.tsx: the Ask dock's panel as its own chunk. The shell draws the dock frame at once; the panel (AskPanel.tsx,
// with the conversation column, the composer and the kit's conversation UI) loads on idle, on intent (shell/askWarm.ts)
// or on first open. Until it arrives the dock shows its frame alone. A failed load says so in an
// error band with Try again (and the shell's "Hub was updated" notice when a deploy removed the
// chunk: shell/staleChunk.ts). Everything the shell reads while the panel is not loaded (the "needs you" dot, the
// running count, Ctrl/⌘J's focus questions) is in dockState.ts; the engines live in registry.ts, never in the panel.
import { useEffect, useRef, useState } from 'react';
import { Band, Button, useStrings } from '@kit';
import { focusAskDock } from '@kit/ask';
import { hostEnv } from '@core';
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
  const [failed, setFailed] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  // Drawn before the chunk was in: the open put focus on the dock itself (it had no control yet).
  const late = useRef(!loaded);
  useEffect(() => {
    if (mod) return;
    let live = true;
    preloadAskPanel().then(
      (m) => { if (live) setMod(m); },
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
      if (dock && document.activeElement === dock) focusAskDock();
    });
  }, [mod]);
  if (mod) return <mod.AskPanel {...props} />;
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
