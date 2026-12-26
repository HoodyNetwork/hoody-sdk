// The one "Make with AI" entry: a setting row whose button opens the designer panel in place. It draws nothing unless
// the compile-time flag __HUB_DESIGNER__ is on; every production build sets it false, so the check folds to
// `return null`, the dead rest drops, and the panel's dynamic import (its only path into the bundle) is never emitted.
// The flag is read at render, not at load, so a Vitest suite can turn it on with vi.stubGlobal. designer/bundle.test.ts
// builds the web Hub and checks its output for the designer's markers.
// The kit barrel takes the entry and the wiring from here only: the terminal Hub loads Entry.term.tsx in its place
// (inert), so neither the panel nor the wiring is in its module graph.
import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from 'react';
import { Button } from '../../controls/Button';
import { SettingRow } from '../../forms/SettingRow';
import { Spinner } from '../../states/Spinner';
import { useStrings } from '../../strings';
import type { DesignerPanelProps } from './Panel';
import type { DesignerSession } from './session';
import panelStrings from './panel.strings.en.json';

export { designerWiring } from './wiring';

/** What the panel needs from the Hub: a fresh session per opening, and the preview and keep steps. */
export interface DesignerWiring {
  open: () => DesignerSession;
  preview: DesignerPanelProps['preview'];
  keep: DesignerPanelProps['keep'];
}

let panel: ComponentType<DesignerPanelProps> | null = null;
/** The panel, loaded on first use (never at module load). */
function lazyPanel(): ComponentType<DesignerPanelProps> {
  panel ??= lazy(() => import('./Panel').then((m) => ({ default: m.DesignerPanel })));
  return panel;
}

/** The Settings → Theme row that opens the designer; null while the build flag is off. The Account page passes
 *  designerWiring() (wiring.ts); `wiring` null: the row shows with its button off. Tests pass a fake. `onAiSettings`:
 *  opens the page where a model is connected (the kit knows no page's address); without it the panel only names it.
 *  `chatHref`: the address of the agent's chat, which is a page's too; without it the panel shows no link to it. */
export function ThemeDesignerEntry({ wiring = null, onAiSettings, chatHref, openNow, onOpened }: { wiring?: DesignerWiring | null } & Ways) {
  if (!__HUB_DESIGNER__) return null;
  return <EntryRow wiring={wiring} onAiSettings={onAiSettings} chatHref={chatHref} openNow={openNow} onOpened={onOpened} />;
}

type Ways = Pick<DesignerPanelProps, 'onAiSettings' | 'chatHref'> & {
  /** The person pressed "New dashboard" elsewhere: the panel opens without a second press, once; `onOpened` then takes the
   *  wish out of the address, so neither Back nor a reload opens it again. */
  openNow?: boolean;
  onOpened?: () => void;
};

function EntryRow({ wiring, onAiSettings, chatHref, openNow = false, onOpened }: { wiring: DesignerWiring | null } & Ways) {
  const t = useStrings(panelStrings);
  const [session, setSession] = useState<DesignerSession | null>(null);
  const answered = useRef(false);
  useEffect(() => {
    if (!openNow) { answered.current = false; return; }
    if (answered.current || !wiring) return;
    answered.current = true;
    if (!session) setSession(wiring.open());
    onOpened?.();
  }, [openNow, wiring, onOpened, session]);
  // The entry owns the session it opened: leaving the page (or replacing it) closes it even when the panel never
  // mounted, e.g. while the panel's code is still loading. A second close (the panel's own) does nothing. The close
  // waits a microtask and is skipped when the same session is back by then (StrictMode's synchronous dev remount).
  const owned = useRef<DesignerSession | null>(null);
  useEffect(() => {
    if (!session) return undefined;
    owned.current = session;
    return () => {
      owned.current = null;
      queueMicrotask(() => { if (owned.current !== session) session.close(); });
    };
  }, [session]);
  // The panel stands in the row's place, so closing it takes the focused button away: focus goes back to the opener.
  const wasClosed = useRef(false);
  useEffect(() => {
    if (session || !wasClosed.current) return;
    wasClosed.current = false;
    document.querySelector<HTMLElement>('[data-designer-entry]')?.focus();
  }, [session]);
  if (session && wiring) {
    const Panel = lazyPanel();
    return (
      <Suspense fallback={<Spinner />}>
        <Panel session={session} preview={wiring.preview} keep={wiring.keep} onAiSettings={onAiSettings} chatHref={chatHref} onClose={() => { wasClosed.current = true; setSession(null); }} />
      </Suspense>
    );
  }
  return (
    <SettingRow label={t('entry.label')} help={wiring ? t('entry.help') : t('entry.notReady')}>
      <Button isDisabled={!wiring} onPress={() => { if (wiring) setSession(wiring.open()); }} data-designer-entry="">
        {t('entry.open')}
      </Button>
    </SettingRow>
  );
}
