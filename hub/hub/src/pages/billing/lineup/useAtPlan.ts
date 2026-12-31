// Plans at one plan (`#plan-<version or family id>`): where "Get a server" and an order close to, so the keyboard stands on the plan they
// were about. A window still on its way out would take the focus back, so it waits until none is open.
import { useLocationHash } from '@kit';
import { useEffect } from 'react';
import { PLAN_ANCHOR } from '../getserver/offers.pure';

const WAIT_MS = 2_000;

export function useAtPlan(cards: readonly { id: string; family: string }[]): void {
  const anchor = useLocationHash() ?? '';
  const asked = anchor.startsWith(PLAN_ANCHOR) ? decodeURIComponent(anchor.slice(PLAN_ANCHOR.length)) : null;
  const id = asked === null ? null : (cards.find((c) => c.id === asked) ?? cards.find((c) => c.family === asked))?.id ?? null;
  useEffect(() => {
    if (id === null) return;
    const until = Date.now() + WAIT_MS;
    let timer = 0;
    const land = () => {
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) {
        if (Date.now() < until) timer = window.setTimeout(land, 50);
        return;
      }
      const card = [...document.querySelectorAll<HTMLElement>('[data-plan-id]')].find((x) => x.dataset.planId === id);
      if (!card) return;
      card.tabIndex = -1;
      card.scrollIntoView({ block: 'nearest' });
      card.focus({ preventScroll: true });
    };
    timer = window.setTimeout(land, 0);
    return () => window.clearTimeout(timer);
  }, [id]);
}
