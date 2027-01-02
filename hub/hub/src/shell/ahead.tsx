// What a link leads to is loaded while the person still points at it: its page's view, and what that page says it reads first
// (`Ahead`, a component its view carries), so that the press shows the content and no waiting shapes. One listener for every link of
// the Hub, wherever it stands. Resting on it, focusing it or a press that starts counts; passing over it does not. Nothing is drawn.
import { Component, useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { hostEnv, useCore } from '@core';
import { isLocked, useLocked } from '@core/shell';
import { forgetChatPlaces } from '@kit/agent/chatPlace';
import { FIRST_PAGE } from '@kit/firstPage';
import type { PageManifest } from '@kit/page';
import { PLANS_PATH } from '@kit/plansAddress';
import { pageOfHash } from '@app/pageOfHash';
import { useShellData } from './context';
import { loadedView, preloadPage, framedRefused, saveData } from './preload';

/** What a page's view may carry: reads what this address shows first, through the page's own hooks. */
export type AheadPart = ComponentType<{ hash: string }>;

/** How long the pointer rests on a link before it counts. */
export const REST_MS = 65;
/** How long the reads are kept going with nobody on that page. */
export const KEEP_MS = 5000;

/** A read ahead that fails is the page's to show, at the visit. */
class Quiet extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() { return this.state.failed ? null : this.props.children; }
}

const hashOf = (e: Event): string => {
  const link = e.target instanceof Element ? e.target.closest('a[href^="#/"]') : null;
  return link?.getAttribute('href') ?? '';
};

/** Whoever has no computer is on the way from the first page to the plans (pages/home, useLandOnPlans): that page's files come while the
 *  first page still asks whether there is a server, not after it. Not where data is saved: there only a visit loads a page. */
export function PlansAhead({ pages }: { pages: readonly PageManifest[] }) {
  const { computers, computersRead, computersMore } = useShellData();
  const core = useCore(), locked = useLocked();
  const none = !!core.account && !core.loggingOut && !locked && !computersRead && !computersMore && computers.length === 0;
  useEffect(() => {
    if (!none || hostEnv().browserPage !== true || saveData() || pageOfHash(pages, window.location.hash)?.id !== FIRST_PAGE) return;
    const plans = pages.find((p) => p.path === PLANS_PATH);
    if (plans && !framedRefused(plans)) preloadPage(plans);
  }, [none, pages]);
  return null;
}

export function LinkAhead({ pages }: { pages: readonly PageManifest[] }) {
  const [now, setNow] = useState<{ hash: string; Part: AheadPart } | null>(null);
  const core = useCore(), locked = useLocked(), account = core.account;
  // Nothing is read for a session that is locked, signed out or on its way out.
  const open = !!account && !core.loggingOut && !locked;
  // Where the reader was in each chat is one account's.
  useEffect(() => forgetChatPlaces, [account]);
  useEffect(() => {
    if (!open || hostEnv().browserPage !== true) return undefined;
    let rest: ReturnType<typeof setTimeout> | undefined, keep: ReturnType<typeof setTimeout> | undefined, at = '', live = true;
    const go = (hash: string) => {
      const page = pageOfHash(pages, hash);
      if (!page || framedRefused(page) || isLocked() || hash === window.location.hash) return;
      preloadPage(page);
      void loadedView(page).then((view) => {
        const Part = (view as { Ahead?: AheadPart } | undefined)?.Ahead;
        if (!live || at !== hash || !Part) return;
        setNow({ hash, Part });
        clearTimeout(keep);
        keep = setTimeout(() => setNow(null), KEEP_MS);
      });
    };
    const over = (e: Event) => {
      const hash = hashOf(e);
      if (hash === at) return;
      clearTimeout(rest);
      at = hash;
      if (hash) rest = setTimeout(() => go(hash), REST_MS);
    };
    const press = (e: Event) => {
      const hash = hashOf(e);
      if (!hash) return;
      clearTimeout(rest);
      at = hash;
      go(hash);
    };
    document.addEventListener('pointerover', over, { passive: true });
    document.addEventListener('focusin', over);
    document.addEventListener('pointerdown', press, { passive: true, capture: true });
    return () => {
      live = false;
      setNow(null);
      clearTimeout(rest);
      clearTimeout(keep);
      document.removeEventListener('pointerover', over);
      document.removeEventListener('focusin', over);
      document.removeEventListener('pointerdown', press, { capture: true });
    };
  }, [pages, open]);
  return open && now &&<Quiet key={now.hash}><now.Part hash={now.hash} /></Quiet>;
}
