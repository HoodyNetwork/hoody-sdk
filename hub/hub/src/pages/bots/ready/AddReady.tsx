// The one button of a ready-made Bot: Add, which opens New Bot at its form. Without a server nothing can be added yet: then the
// way to a server stands there, before anybody answers a question.
import type { ReactNode } from 'react';
import { hostEnv, isFramed } from '@core';
import { Button, noServerYet, useGo, usePageLink, useServerStep, useShellData, useStrings } from '@kit';
import { PLANS_PATH } from '@kit/plansAddress';
import serverWords from '@kit/states/strings.en.json';
import { links } from '../links';
import pageStrings from '../strings.en.json';
import type { ReadyBot } from './catalogue';
import strings from './Ready.strings.en.json';

/** Whether the account has no server and none is on its way. */
export const useNoServer = (): boolean => noServerYet(useServerStep()?.mode);

/** The way to a server, in the words of the Bots page: there stand the offers and how the free server stands. A free server that can be
 *  claimed now: the claim, on top of the plans. `short`: in a window's foot, under the Bot's own name. */
export function ServerFirst({ short = false }: { short?: boolean }) {
  const page = useStrings(pageStrings);
  const words = useStrings(serverWords);
  const go = useGo();
  const claim = useServerStep()?.mode === 'claim';
  const all = useShellData().realmId === 'all';
  const plans = usePageLink('plans') !== null && hostEnv().browserPage === true && !isFramed();
  const to = claim && plans ? `${PLANS_PATH}?setup=1${all ? '' : '&open_realm=all'}` : links.list;
  return <Button variant="primary" iconEnd="arrow-right" onPress={() => go(to)}>{claim ? words('availability.claim') : short ? words('availability.get') : page('list.computerRequired')}</Button>;
}

/** For the head of a page (PageLead): the same button, its short words for a phone, and the sentence seen there too. Null: a server is there
 *  or on its way. */
export function useServerFirst(): { action: ReactNode; short: string; must: true } | null {
  const words = useStrings(serverWords);
  const step = useServerStep()?.mode;
  return noServerYet(step) ? { action: <ServerFirst />, short: words(step === 'claim' ? 'availability.claimShort' : 'availability.get'), must: true } : null;
}

export function AddReady({ bot, short = false }: { bot: ReadyBot; short?: boolean }) {
  const t = useStrings(strings);
  const go = useGo();
  if (useNoServer()) return <ServerFirst short={short} />;
  return <Button variant="primary" icon="plus" aria-label={t('add.title', { name: bot.title })} onPress={() => go(links.newReady(bot.id))}>{t('add')}</Button>;
}
