// The Feed's questions, behind the "?" of its head.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export function pageFaq(t: T): { items: FaqItem[] } {
  return {
    items: [
      { id: 'what', q: t('faq.what.q'), a: t('faq.what.a'), group: t('faq.group.use') },
      { id: 'skip', q: t('faq.skip.q'), a: t('faq.skip.a'), group: t('faq.group.use') },
      { id: 'change', q: t('faq.change.q'), a: t('faq.change.a'), group: t('faq.group.use') },
      { id: 'better', q: t('faq.better.q'), a: t('faq.better.a'), group: t('faq.group.use') },
      { id: 'undo', q: t('faq.undo.q'), a: t('faq.undo.a'), group: t('faq.group.use') },
      { id: 'files', q: t('faq.files.q'), a: t('faq.files.who'), group: t('faq.group.made') },
      { id: 'where', q: t('faq.where.q'), a: t('faq.where.a'), group: t('faq.group.made') },
      { id: 'cost', q: t('faq.cost.q'), a: t('faq.cost.a'), group: t('faq.group.safe') },
      { id: 'reads', q: t('faq.reads.q'), a: t('faq.reads.a'), group: t('faq.group.safe') },
      { id: 'stop', q: t('faq.stop.q'), a: t('faq.stop.a'), group: t('faq.group.safe') },
    ],
  };
}
