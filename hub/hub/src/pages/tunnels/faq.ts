// The tunnels page's questions: the list lists them as its "Questions" section, and the Setup drawer, the
// reconnecting note and a web address's "Not loading?" link (the detail's tips) link to single answers.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export function pageFaq(t: T): { items: FaqItem[]; byId: Record<'what' | 'twoWays' | 'riskyPorts' | 'fails' | 'notLoading' | 'reconnecting', FaqItem> } {
  const items = [
    { id: 'what', q: t('faq.what.q'), a: t('faq.what.a'), group: t('faq.group.start') },
    { id: 'twoWays', q: t('faq.twoWays.q'), a: t('faq.twoWays.a'), group: t('faq.group.start') },
    { id: 'riskyPorts', q: t('faq.riskyPorts.q'), a: t('faq.riskyPorts.a'), group: t('faq.group.start') },
    { id: 'fails', q: t('faq.fails.q'), a: t('faq.fails.a'), group: t('faq.group.problems') },
    { id: 'notLoading', q: t('faq.notLoading.q'), a: t('faq.notLoading.a'), group: t('faq.group.problems') },
    { id: 'reconnecting', q: t('faq.reconnecting.q'), a: t('faq.reconnecting.a'), group: t('faq.group.problems') },
  ];
  return { items, byId: { what: items[0]!, twoWays: items[1]!, riskyPorts: items[2]!, fails: items[3]!, notLoading: items[4]!, reconnecting: items[5]! } };
}
