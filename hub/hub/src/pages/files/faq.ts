// The Files page's questions: every tab lists them as the page's "Questions" section. They hold the
// background the Mount dialog, the Storage tab and the Use from your PC tab explain in place; consent, security and
// destructive lines stay where they are. Linux without a desktop (davfs2) is explained in the Mount dialog alone.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export type FaqId = 'mountDevice' | 'pcNeeds' | 'pcShare' | 'storageConnect' | 'storageUploadWait' | 'limits';

/** `terminal`: a terminal takes smaller files than a web page does (term/jsx/filePick.ts PICK_MAX_BYTES). `places`: beside the
 *  list of places, where Add a place shows which storage one can connect: that question is left out. */
export function pageFaq(t: T, terminal = false, places = false): { items: FaqItem[]; byId: Record<FaqId, FaqItem> } {
  const items = [
    { id: 'mountDevice', q: t('faq.mountDevice.q'), a: t('faq.mountDevice.a'), group: t('faq.group.pc') },
    { id: 'pcNeeds', q: t('faq.pcNeeds.q'), a: t('faq.pcNeeds.a'), group: t('faq.group.pc') },
    { id: 'pcShare', q: t('faq.pcShare.q'), a: t('faq.pcShare.a'), group: t('faq.group.pc') },
    { id: 'storageConnect', q: t('faq.storageConnect.q'), a: t('faq.storageConnect.a'), group: t('faq.group.storage') },
    { id: 'storageUploadWait', q: t('faq.storageUploadWait.q'), a: t('faq.storageUploadWait.a'), group: t('faq.group.storage') },
    { id: 'limits', q: t('faq.limits.q'), a: terminal ? t('faq.limits.a.terminal') : t('faq.limits.a'), group: t('faq.group.storage') },
  ];
  return {
    items: places ? items.filter((x) => x.id !== 'storageConnect') : items,
    byId: {
      mountDevice: items[0]!, pcNeeds: items[1]!, pcShare: items[2]!,
      storageConnect: items[3]!, storageUploadWait: items[4]!, limits: items[5]!,
    },
  };
}
