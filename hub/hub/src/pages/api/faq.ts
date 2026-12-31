// The API page's questions, behind the "?" of its head.
import type { FaqItem, Translate } from '@kit';
import { links } from '../keys/links';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export function pageFaq(t: T): { items: FaqItem[] } {
  return {
    items: [
      { id: 'find', q: t('faq.find.q'), a: t('faq.find.a'), group: t('faq.group.start') },
      { id: 'sdk', q: t('faq.sdk.q'), a: t('faq.sdk.a'), group: t('faq.group.start') },
      { id: 'cli', q: t('faq.cli.q'), a: t('faq.cli.a'), group: t('faq.group.start') },
      { id: 'key', q: t('faq.key.q'), a: t('faq.key.a'), group: t('faq.group.keys') },
      { id: 'stop', q: t('faq.stop.q'), a: t('faq.stop.a'), action: { label: t('faq.stop.link'), href: links.list }, group: t('faq.group.keys') },
      { id: 'inPage', q: t('faq.inPage.q'), a: t('faq.inPage.a'), group: t('faq.group.keys') },
      { id: 'refused', q: t('faq.refused.q'), a: t('faq.refused.a'), group: t('faq.group.trouble') },
      { id: 'cost', q: t('faq.cost.q'), a: t('faq.cost.a'), group: t('faq.group.trouble') },
      { id: 'tooMany', q: t('faq.tooMany.q'), a: t('faq.tooMany.a'), group: t('faq.group.trouble') },
      { id: 'again', q: t('faq.again.q'), a: t('faq.again.a'), group: t('faq.group.trouble') },
    ],
  };
}
