// The bots page's status tones, the bridge from a Change to the kit's outcome shape and the computer's page links
// (split out of Bits.tsx so the terminal build shares them; Bits.tsx re-exports them).
import { followPageLink, useGo, usePageLink, type OutcomeLike, type RowActionEntry, type Tone } from '@kit';
import { useCallback } from 'react';
import { computerSel } from '@core';
import { links as computerLinks } from '../../computers/links';
import { useLogsEntry } from '../../logs/links';
import type { BotLink, BotStatus, Change, Computer } from '../data';
import { botLinks } from '../links';

/** "Waiting for you" is the only accent pill on the page. */
export const STATUS_TONE: Record<BotStatus, Tone> = { waiting: 'accent', working: 'ok', queued: 'info', paused: 'neutral', idle: 'neutral' };

/** A Change's outcome for a dialog: only what still needs the person (a done one is not repeated). */
export function dialogOutcome<T, V>(change: Change<T, V>): OutcomeLike | undefined {
  const o = outcomeOf(change);
  return o && o.kind !== 'done' ? o : undefined;
}

/** A Change as the kit's OutcomeLike; undefined while nothing has been sent. */
export function outcomeOf(change: Pick<Change<unknown, never>, 'outcome' | 'code'>): OutcomeLike | undefined {
  if (change.outcome === 'idle' || change.outcome === 'running' || change.outcome === 'done') return change.outcome === 'done' ? { kind: 'done' } : undefined;
  return { kind: change.outcome, code: change.code };
}

/**
 * Where a Bot's computer lives elsewhere in the Hub, through the shell's page links: Open computer (this computer on
 * Computers). A Hub link goes by the router, and a page this load hides (a null link) gives no function at all, so the
 * menus show no entry for it (there is no classic Hub link).
 */
export function useComputerGoes(): (computer: Computer | undefined) => { openComputer?: () => void } {
  const computersLink = usePageLink('computers');
  const go = useGo();
  return useCallback(
    (computer) => {
      if (!computer) return {};
      const handle = computerSel(computer);
      return {
        ...(computersLink ? { openComputer: () => (computersLink.kind === 'hub' ? go(computerLinks.item(handle)) : followPageLink(computersLink, go)) } : {}),
      };
    },
    [computersLink, go],
  );
}

/** A Bot's "Logs": the calls to its own web address, with the way back to it. One without an address has none and says so; while its
 *  address is not read yet, the calls to every Bot of its computer. */
export function useBotLogs(): (computer: Computer | undefined, key: string, link: Pick<BotLink, 'id' | 'url'> | null | undefined) => RowActionEntry[] {
  const entry = useLogsEntry();
  return useCallback((computer, key, link) => {
    if (!computer) return [];
    if (link === null) return entry({ none: 'bot' });
    const at = { computer: computerSel(computer), from: botLinks.item(key) };
    const host = link ? /^https?:\/\/([^/:?#]+)/i.exec(link.url)?.[1] : undefined;
    return entry(link?.id ? { ...at, bot: link.id, ...(host ? { host } : {}), window: '24h' } : { ...at, source: 'bots' });
  }, [entry]);
}
