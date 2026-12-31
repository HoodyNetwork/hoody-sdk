// A realm as a thing's card: how many computers and Bots it has, and the ways to it. All of it was read by the shell already, so
// naming a realm never sends a request; a number that may still grow is left out.
import { useCallback } from 'react';
import { useShellData } from '../../shell/context';
import { usePageLink } from '../../shell/pageLinks';
import { formatNumber } from '../format';
import { useStrings } from '../strings';
import strings from './strings.en.json';
import type { ThingCardProps } from './Thing';

/** The card of a listed realm; undefined for one the shell does not hold. */
export function useRealmThing(): (id: string | undefined) => ThingCardProps | undefined {
  const t = useStrings(strings);
  const { realms, menuBots, counting, botsWaitingAtLeast } = useShellData();
  const page = usePageLink('realms');
  return useCallback((id) => {
    const r = id ? realms.find((x) => x.id === id) : undefined;
    if (!r) return undefined;
    const bots = counting || botsWaitingAtLeast ? 0 : (menuBots ?? []).filter((b) => b.realm === r.id).length;
    // Its name alone is no news: no card.
    if (typeof r.computers !== 'number' && !bots) return undefined;
    return {
      kind: 'realm', name: r.name, colour: r.color,
      facts: [
        typeof r.computers === 'number' ? { label: t('fact.computers'), value: formatNumber(r.computers), sign: 'computer' } : null,
        bots ? { label: t('fact.bots'), value: formatNumber(bots), sign: 'bot' } : null,
      ],
      actions: page ? [{ label: t('openRealm'), sign: 'office', href: `${page.href}/${encodeURIComponent(r.id)}` }] : [],
    };
  }, [t, realms, menuBots, counting, botsWaitingAtLeast, page]);
}
