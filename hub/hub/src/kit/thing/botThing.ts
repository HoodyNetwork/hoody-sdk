// A Bot as a thing's card: whether it needs somebody or works, what it is for or asks, its computer and when it last did something.
// All of it comes from the shell's one reading of the Bots, so naming a Bot never sends a request.
import { createElement, useCallback } from 'react';
import { useShellData } from '../../shell/context';
import { botHref } from '../../shell/menuWork';
import { usePageLink } from '../../shell/pageLinks';
import { ComputerMark } from '../data/ComputerMark';
import { formatRelative } from '../format';
import { usePagesOf } from '../pick/usePagesOf';
import { useStrings } from '../strings';
import strings from './strings.en.json';
import type { ThingCardProps } from './Thing';

/** The card of a Bot by its key; undefined for one that no computer has named yet. */
export function useBotThing(): (key: string | undefined) => ThingCardProps | undefined {
  const t = useStrings(strings);
  const { menuBots, computers, realmId } = useShellData();
  const page = usePageLink('bots');
  const pages = usePagesOf();
  return useCallback((key) => {
    const b = key ? menuBots?.find((x) => x.key === key) : undefined;
    if (!b) return undefined;
    const its = computers.find((c) => c.id === b.computer);
    const on = its?.name || b.computerName;
    const href = page && botHref(page.href, b.key, b.realm, realmId);
    return {
      kind: 'bot', name: b.name,
      state: b.waiting ? { tone: 'needs', label: t('bot.needs') } : b.running ? { tone: 'working', label: t('bot.works') } : { tone: 'rest', label: t('bot.rests') },
      line: b.ask || b.role || undefined,
      facts: [
        on ? { label: t('computer'), value: on, href: pages.computer({ id: b.computer, name: on }), sign: its?.color ? createElement(ComputerMark, { color: its.color }) : 'computer' } : null,
        b.at === null ? null : { label: t('fact.last'), value: formatRelative(b.at), sign: 'clock' },
      ],
      actions: href ? [{ label: t('openBot'), sign: 'chat', href }, { label: t('place.settings'), sign: 'settings', href: `${href}&settings=model` }] : [],
    };
  }, [t, menuBots, computers, realmId, page, pages]);
}
