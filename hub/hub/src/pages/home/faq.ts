// The Overview's questions, behind the "?" of the web page; the free-server check's phone step links to the one about the phone. A
// terminal has that one alone, on that step (view.tsx).
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;
type Id = 'first' | 'botOrAgent' | 'closed' | 'waiting' | 'watch' | 'cost' | 'dataGoes' | 'without' | 'goBack' | 'whyPhone';

export function pageFaq(t: T): { items: FaqItem[]; byId: Record<Id, FaqItem> } {
  const items = [
    { id: 'first', q: t('faq.first.q'), a: t('faq.first.a'), group: t('faq.group.start') },
    { id: 'botOrAgent', q: t('faq.botOrAgent.q'), a: t('faq.botOrAgent.a'), group: t('faq.group.start') },
    { id: 'closed', q: t('faq.closed.q'), a: t('faq.closed.a'), group: t('faq.group.work') },
    { id: 'waiting', q: t('faq.waiting.q'), a: t('faq.waiting.a'), group: t('faq.group.work') },
    { id: 'watch', q: t('faq.watch.q'), a: t('faq.watch.a'), group: t('faq.group.work') },
    { id: 'cost', q: t('faq.cost.q'), a: t('faq.cost.a'), group: t('faq.group.safe') },
    { id: 'dataGoes', q: t('faq.dataGoes.q'), a: t('faq.dataGoes.a'), group: t('faq.group.safe') },
    { id: 'without', q: t('faq.without.q'), a: t('faq.without.a'), group: t('faq.group.safe') },
    { id: 'goBack', q: t('faq.goBack.q'), a: t('faq.goBack.a'), group: t('faq.group.safe') },
    { id: 'whyPhone', q: t('faq.whyPhone.q'), a: t('faq.whyPhone.a'), group: t('faq.group.safe') },
  ];
  return {
    items,
    byId: {
      first: items[0]!, botOrAgent: items[1]!, closed: items[2]!, waiting: items[3]!, watch: items[4]!,
      cost: items[5]!, dataGoes: items[6]!, without: items[7]!, goBack: items[8]!, whyPhone: items[9]!,
    },
  };
}
