// The Board's questions, behind the "?" of its head: its tiles, and the Boards themselves. What a closed tile leaves running, where
// Boards are kept and how the keyboard comes back are said elsewhere only in passing (a toast, the start screen, the open tile's head).
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export function pageFaq(t: T): { items: FaqItem[] } {
  return {
    items: [
      { id: 'what', q: t('faq.what.q'), a: t('faq.what.a'), group: t('faq.group.tiles') },
      { id: 'closeTile', q: t('faq.closeTile.q'), a: t('faq.closeTile.a'), group: t('faq.group.tiles') },
      { id: 'leaveTile', q: t('faq.leaveTile.q'), a: t('faq.leaveTile.a'), group: t('faq.group.tiles') },
      { id: 'myApp', q: t('faq.myApp.q'), a: t('faq.myApp.a'), group: t('faq.group.tiles') },
      { id: 'howMany', q: t('faq.howMany.q'), a: t('faq.howMany.a'), group: t('faq.group.tiles') },
      { id: 'approval', q: t('faq.approval.q'), a: t('faq.approval.a'), group: t('faq.group.tiles') },
      { id: 'whereKept', q: t('faq.whereKept.q'), a: t('faq.whereKept.a'), group: t('faq.group.boards') },
      { id: 'share', q: t('faq.share.q'), a: t('faq.share.a'), group: t('faq.group.boards') },
      { id: 'lost', q: t('faq.lost.q'), a: t('faq.lost.a'), group: t('faq.group.boards') },
      { id: 'phone', q: t('faq.phone.q'), a: t('faq.phone.a'), group: t('faq.group.boards') },
    ],
  };
}
