// Whether a Bot link's address answers yet, from the API's own check of the link (useLinkAddress): "getting ready"
// while the name spreads, "live" for a short while after (someone who opened it early may need to try again), then
// "ready" for as long as the API says it answers (the Link tab's lasting "Online" status; no line of its own), and
// "blocked" when it needs Hoody support. When the API cannot say (unknown, or no address to publish), or the link is
// off, private or not serving, the caller's own fallback shows instead (the note from the link's created time). Once
// the API says the address answers, no guess from the created time is shown.
import { useEffect, useState, type ReactNode } from 'react';
import { Band, useStrings } from '@kit';
import { useAddressLine, type BotLink, type LinkAddress } from '../data';
import { JUST_LIVE_MS, justLive } from '../logic';
import strings from '../strings.en.json';

/** Unified address readiness state consumed inside the Link setup card. 'ready': the address answers and the link's
 *  publication is done, past the "live" window (no text: only the lasting status says it). */
export interface LinkReadyState {
  kind: 'pending' | 'stalled' | 'failed' | 'live' | 'ready' | 'fresh' | null;
  text: string | null;
}

/** justLive that re-renders when the two minutes end, so the "live" line goes away by itself. */
function useJustLive(a: LinkAddress): boolean {
  const [n, tick] = useState(0);
  const live = justLive(a);
  useEffect(() => {
    if (!live || a.readyAt === null) return;
    const timer = setTimeout(() => tick((n) => n + 1), Math.max(0, Date.parse(a.readyAt) + JUST_LIVE_MS - Date.now()) + 20);
    return () => clearTimeout(timer);
  }, [live, a.readyAt, n]);
  return live;
}

/** Compute the link's address readiness state and message so LinkSetup renders one coherent state inside the card. */
export function useLinkReadyState(link: BotLink | null, botKey = '', botUid?: string, held = false, freshCreated = false): LinkReadyState {
  const t = useStrings(strings);
  const fallback: LinkReadyState = freshCreated ? { kind: 'fresh', text: t('link.freshNote') } : { kind: null, text: null };
  const dummy = link ?? ({ id: '', status: 'disabled', ownerEnabled: false, visitors: false } as unknown as BotLink);
  const { show, address, applied, failed, known, fresh } = useAddressLine(dummy, botKey, botUid, held || link === null);
  const live = useJustLive(address);
  if (!link || !show) return link ? fallback : { kind: null, text: null };
  if (address.state === 'pending') {
    if (failed) return { kind: 'stalled', text: t('link.address.stalled') };
    if (!known || !fresh) return fallback;
    return { kind: 'pending', text: t('link.address.pending') };
  }
  if (address.state === 'failed') return { kind: 'failed', text: t('link.address.failed') };
  if (live && applied && fresh) return { kind: 'live', text: t('link.address.live') };
  // Answers, and the change that opened the link has reached its server: working, for as long as the newest read says so.
  // Ready while the publication is still on its way or failed is no evidence that visitors get through: no claim.
  if (address.state === 'ready') return applied && !failed ? { kind: 'ready', text: null } : { kind: null, text: null };
  return fallback;
}

/** Standalone band view of a link's address readiness state. */
export function LinkReady({ link, botKey = '', botUid, held = false, fallback = null }: { link: BotLink; botKey?: string; botUid?: string; held?: boolean; fallback?: ReactNode }) {
  const state = useLinkReadyState(link, botKey, botUid, held, false);
  if (state.kind === null || !state.text) return <>{fallback}</>;
  if (state.kind === 'stalled' || state.kind === 'failed') {
    return (
      <Band size="table" tone="warn" /* noDetails: the link's address state as the API reports it; the words say what to do */>
        {state.text}
      </Band>
    );
  }
  if (state.kind === 'pending') {
    return (
      <Band size="table" icon="hourglass" /* noDetails: the link's address state as the API reports it, not a rejection */>
        {state.text}
      </Band>
    );
  }
  if (state.kind === 'live') {
    return (
      <Band size="table" tone="ok" icon="check-circle" /* noDetails: the link's address state as the API reports it, not a rejection */>
        {state.text}
      </Band>
    );
  }
  return <>{fallback}</>;
}
