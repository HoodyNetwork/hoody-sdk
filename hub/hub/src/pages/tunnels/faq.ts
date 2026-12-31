// The tunnels page's questions: the list lists them as its "Questions" section, and the Setup drawer, the
// reconnecting note and a web address's "Not loading?" link (the detail's tips) link to single answers.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export function pageFaq(t: T): { items: FaqItem[]; byId: Record<'what' | 'twoWays' | 'riskyPorts' | 'fails' | 'notLoading' | 'reconnecting' | 'other' | 'webhooks' | 'sameAddress' | 'laptopOpen' | 'howMany' | 'asleep', FaqItem> } {
  const items = [
    { id: 'what', q: t('faq.what.q'), a: t('faq.what.a'), group: t('faq.group.start') },
    { id: 'twoWays', q: t('faq.twoWays.q'), a: t('faq.twoWays.a'), group: t('faq.group.start') },
    { id: 'other', q: t('faq.other.q'), a: t('faq.other.a'), group: t('faq.group.start') },
    { id: 'riskyPorts', q: t('faq.riskyPorts.q'), a: t('faq.riskyPorts.a'), group: t('faq.group.safe') },
    { id: 'fails', q: t('faq.fails.q'), a: t('faq.fails.a'), group: t('faq.group.problems') },
    { id: 'notLoading', q: t('faq.notLoading.q'), a: t('faq.notLoading.a'), group: t('faq.group.problems') },
    { id: 'reconnecting', q: t('faq.reconnecting.q'), a: t('faq.reconnecting.a'), group: t('faq.group.problems') },
    { id: 'webhooks', q: t('faq.webhooks.q'), a: t('faq.webhooks.a'), group: t('faq.group.start') },
    { id: 'sameAddress', q: t('faq.sameAddress.q'), a: t('faq.sameAddress.a'), group: t('faq.group.start') },
    { id: 'laptopOpen', q: t('faq.laptopOpen.q'), a: t('faq.laptopOpen.a'), group: t('faq.group.safe') },
    { id: 'howMany', q: t('faq.howMany.q'), a: t('faq.howMany.a'), group: t('faq.group.safe') },
    { id: 'asleep', q: t('faq.asleep.q'), a: t('faq.asleep.a'), group: t('faq.group.problems') },
  ];
  return { items, byId: { what: items[0]!, twoWays: items[1]!, other: items[2]!, riskyPorts: items[3]!, fails: items[4]!, notLoading: items[5]!, reconnecting: items[6]!, webhooks: items[7]!, sameAddress: items[8]!, laptopOpen: items[9]!, howMany: items[10]!, asleep: items[11]! } };
}
