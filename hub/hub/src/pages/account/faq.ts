// The account page's questions: the page lists them as its "Questions" section, and the passcode row,
// the passcode sheet, the email sheet, the two-step row and the Remove all local data dialog link to single answers.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;
type Id = 'lockProtects' | 'lockScope' | 'removeLocal' | 'emailChange' | 'endSession' | 'twoStep'
  | 'close' | 'newPassword' | 'lostPhone' | 'lostLaptop' | 'stranger' | 'backupCodes';

export function pageFaq(t: T): { items: FaqItem[]; byId: Record<Id, FaqItem> } {
  const items = [
    { id: 'twoStep', q: t('faq.twoStep.q'), a: t('faq.twoStep.a'), group: t('faq.group.signin') },
    { id: 'endSession', q: t('faq.endSession.q'), a: t('faq.endSession.a'), group: t('faq.group.signin') },
    { id: 'emailChange', q: t('faq.emailChange.q'), a: t('faq.emailChange.a'), group: t('faq.group.signin') },
    { id: 'lockProtects', q: t('faq.lockProtects.q'), a: t('faq.lockProtects.a'), group: t('faq.group.local') },
    { id: 'lockScope', q: t('faq.lockScope.q'), a: t('faq.lockScope.a'), group: t('faq.group.local') },
    { id: 'removeLocal', q: t('faq.removeLocal.q'), a: t('faq.removeLocal.a'), group: t('faq.group.local') },
    { id: 'close', q: t('faq.close.q'), a: t('faq.close.a'), group: t('faq.group.local') },
    { id: 'newPassword', q: t('faq.newPassword.q'), a: t('faq.newPassword.a'), group: t('faq.group.signin') },
    { id: 'lostPhone', q: t('faq.lostPhone.q'), a: t('faq.lostPhone.a'), group: t('faq.group.trouble') },
    { id: 'lostLaptop', q: t('faq.lostLaptop.q'), a: t('faq.lostLaptop.a'), group: t('faq.group.trouble') },
    { id: 'stranger', q: t('faq.stranger.q'), a: t('faq.stranger.a'), group: t('faq.group.trouble') },
    { id: 'backupCodes', q: t('faq.backupCodes.q'), a: t('faq.backupCodes.a'), group: t('faq.group.trouble') },
  ];
  return {
    items,
    byId: {
      twoStep: items[0]!, endSession: items[1]!, emailChange: items[2]!, lockProtects: items[3]!,
      lockScope: items[4]!, removeLocal: items[5]!, close: items[6]!, newPassword: items[7]!,
      lostPhone: items[8]!, lostLaptop: items[9]!, stranger: items[10]!, backupCodes: items[11]!,
    },
  };
}
