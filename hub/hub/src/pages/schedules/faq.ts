// The Schedules page's questions, behind the "?" of its head.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export function pageFaq(t: T): { items: FaqItem[]; byId: Record<'clock' | 'loop' | 'readOnly' | 'cost' | 'often' | 'off' | 'failed' | 'tryNow' | 'notFound' | 'overlap', FaqItem> } {
  const items = [
    { id: 'clock', q: t('faq.clock.q'), a: t('faq.clock.a'), group: t('faq.group.plan') },
    { id: 'loop', q: t('faq.loop.q'), a: t('faq.loop.a'), group: t('faq.group.plan') },
    { id: 'readOnly', q: t('faq.readOnly.q'), a: t('faq.readOnly.a'), group: t('faq.group.plan') },
    { id: 'cost', q: t('faq.cost.q'), a: t('faq.cost.a'), group: t('faq.group.plan') },
    { id: 'often', q: t('faq.often.q'), a: t('faq.often.a'), group: t('faq.group.plan') },
    { id: 'off', q: t('faq.off.q'), a: t('faq.off.a'), group: t('faq.group.trouble') },
    { id: 'failed', q: t('faq.failed.q'), a: t('faq.failed.a'), group: t('faq.group.trouble') },
    { id: 'tryNow', q: t('faq.tryNow.q'), a: t('faq.tryNow.a'), group: t('faq.group.trouble') },
    { id: 'notFound', q: t('faq.notFound.q'), a: t('faq.notFound.a'), group: t('faq.group.trouble') },
    { id: 'overlap', q: t('faq.overlap.q'), a: t('faq.overlap.a'), group: t('faq.group.trouble') },
  ];
  return { items, byId: { clock: items[0]!, loop: items[1]!, readOnly: items[2]!, cost: items[3]!, often: items[4]!, off: items[5]!, failed: items[6]!, tryNow: items[7]!, notFound: items[8]!, overlap: items[9]! } };
}
