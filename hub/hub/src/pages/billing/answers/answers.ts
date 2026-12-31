// What somebody asks before buying, in the order a buyer thinks: the card at the end of Plans shows all of it, and the "?" of the page
// lists the questions that stand only here beside its own. Three short sentences at most, and one link to the place where it helps.
// Only what the docs, the terms (hoody.com/terms-of-service, 13.4 for refunds) and the API say.
import type { FaqItem, Translate } from '@kit';
import { links as ai } from '../../ai/links';
import { links as computers } from '../../computers/links';
import { links as domains } from '../../domains/links';
import { links } from '../links';
import { DOCS, SITE } from '../plans-compare-logic';
import type billing from '../strings.en.json';
import type strings from './strings.en.json';

type T = Translate<typeof billing>;
type W = Translate<typeof strings>;

export interface AnswerGroup {
  id: 'before' | 'free' | 'pay' | 'safe';
  title: string;
  items: readonly FaqItem[];
}

/** `funds`: where Add funds opens, over this page and back to it. */
export function answerGroups(t: T, w: W, funds: string): AnswerGroup[] {
  const own = (id: 'easy' | 'linux' | 'whatServer' | 'domain' | 'ownAi' | 'keepsRunning' | 'whereServers' | 'whoFree' | 'cost' | 'refund' | 'whoOpens' | 'backups' | 'export', href: string): FaqItem =>
    ({ id, q: w(`${id}.q`), a: w(`${id}.a`), action: { label: w(`${id}.go`), href } });
  const shared = (id: string, q: string, key: 'fits' | 'run' | 'limits' | 'keep' | 'pay' | 'change' | 'cancel' | 'data', href: string): FaqItem =>
    ({ id, q, a: w(`${key}.a`), action: { label: w(`${key}.go`), href } });
  return [
    { id: 'before', title: w('group.before'), items: [
      own('easy', computers.create),
      own('linux', ai.newChat),
      own('whatServer', computers.list),
      shared('planShared', w('fits.q'), 'fits', COMPARE),
      shared('planRun', t('faq.planRun.q'), 'run', computers.create),
      own('domain', domains.own),
      own('ownAi', ai.section('accounts')),
      own('keepsRunning', computers.list),
    ] },
    { id: 'free', title: w('group.free'), items: [
      shared('planFree', t('faq.planFree.q'), 'limits', COMPARE),
      own('whoFree', links.plans),
      shared('freeServer', t('faq.freeServer.q'), 'keep', links.plans),
    ] },
    { id: 'pay', title: w('group.pay'), items: [
      shared('planPay', t('faq.planPay.q'), 'pay', funds),
      own('cost', COMPARE),
      shared('upgrade', w('change.q'), 'change', computers.servers),
      shared('autoRenew', w('cancel.q'), 'cancel', links.subscriptions),
      own('refund', SITE.terms),
    ] },
    { id: 'safe', title: w('group.safe'), items: [
      shared('planData', t('faq.planData.q'), 'data', DOCS.security),
      own('whoOpens', computers.list),
      own('backups', 'https://docs.hoody.com/computers/laptop-files/'),
      own('export', 'https://docs.hoody.com/computers/laptop-files/'),
      own('whereServers', links.machines),
    ] },
  ];
}

/** The comparison on the same page (parts/included). */
const COMPARE = links.plans.replace(/#.*$/, '#compare');

/** The questions the page's "?" does not have by itself. */
export const ONLY_HERE: readonly string[] = ['easy', 'linux', 'whatServer', 'domain', 'ownAi', 'keepsRunning', 'whoFree', 'cost', 'refund', 'whoOpens', 'backups', 'export', 'whereServers'];

/** Those questions for the "?" of Plans, under its own headings. */
export const moreForPanel = (t: T, w: W, funds: string): FaqItem[] =>
  answerGroups(t, w, funds).flatMap((g) => g.items.filter((i) => ONLY_HERE.includes(i.id)).map((i) => ({ ...i, group: t(g.id === 'pay' ? 'faq.group.pay' : g.id === 'safe' ? 'faq.group.trust' : 'faq.group.plans') })));
