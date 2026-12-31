// The Apps page's questions, behind the "?" of its head: where an app opens, how long it stays, a second copy, and what an
// install from GitHub does. The same facts stand where one acts (the tile's hints, an app's own view, the installer).
import type { FaqItem, Translate } from '@kit';
import type strings from './shelf/strings.en.json';

type T = Translate<typeof strings>;

export function pageFaq(t: T): { items: FaqItem[] } {
  const items = [
    { id: 'where', q: t('faq.where.q'), a: t('faq.where.a'), group: t('faq.group.open') },
    { id: 'install', q: t('faq.install.q'), a: t('faq.install.a'), group: t('faq.group.open') },
    { id: 'stays', q: t('faq.stays.q'), a: t('faq.stays.a'), group: t('faq.group.open') },
    { id: 'close', q: t('faq.close.q'), a: t('faq.close.a'), group: t('faq.group.open') },
    { id: 'twice', q: t('faq.twice.q'), a: t('faq.twice.a'), group: t('faq.group.open') },
    { id: 'slow', q: t('faq.slow.q'), a: t('faq.slow.a'), group: t('faq.group.open') },
    { id: 'github', q: t('faq.github.q'), a: t('faq.github.a'), group: t('faq.group.safe') },
    { id: 'who', q: t('faq.who.q'), a: t('faq.who.a'), group: t('faq.group.safe') },
    { id: 'cost', q: t('faq.cost.q'), a: t('faq.cost.a'), group: t('faq.group.safe') },
  ];
  return { items };
}
