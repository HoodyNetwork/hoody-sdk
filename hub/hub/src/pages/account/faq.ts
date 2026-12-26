// The account page's questions: the page lists them as its "Questions" section, and the passcode row,
// the passcode sheet, the email sheet, the two-step row and the Remove all local data dialog link to single answers.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;
type Id = 'lockProtects' | 'lockScope' | 'removeLocal' | 'emailChange' | 'endSession' | 'twoStep';

export function pageFaq(t: T): { items: FaqItem[]; byId: Record<Id, FaqItem> } {
  const items = [
    { id: 'twoStep', q: t('faq.twoStep.q'), a: t('faq.twoStep.a'), group: t('faq.group.signin') },
    { id: 'endSession', q: t('faq.endSession.q'), a: t('faq.endSession.a'), group: t('faq.group.signin') },
    { id: 'emailChange', q: t('faq.emailChange.q'), a: t('faq.emailChange.a'), group: t('faq.group.signin') },
    { id: 'lockProtects', q: t('faq.lockProtects.q'), a: t('faq.lockProtects.a'), group: t('faq.group.local') },
    { id: 'lockScope', q: t('faq.lockScope.q'), a: t('faq.lockScope.a'), group: t('faq.group.local') },
    { id: 'removeLocal', q: t('faq.removeLocal.q'), a: t('faq.removeLocal.a'), group: t('faq.group.local') },
  ];
  return {
    items,
    byId: {
      twoStep: items[0]!, endSession: items[1]!, emailChange: items[2]!, lockProtects: items[3]!,
      lockScope: items[4]!, removeLocal: items[5]!,
    },
  };
}
