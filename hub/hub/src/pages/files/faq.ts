// The Files page's questions: every tab lists them as the page's "Questions" section. They hold the
// background the Mount dialog, the Storage tab and the Use from your PC tab explain in place; consent, security and
// destructive lines stay where they are. Linux without a desktop (davfs2) is explained in the Mount dialog alone.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export type FaqId = 'mountDevice' | 'pcNeeds' | 'pcShare' | 'storageConnect' | 'storageUploadWait' | 'limits'
  | 'older' | 'deleted' | 'sameName' | 'who' | 'full';

/** `terminal`: a terminal takes smaller files than a web page does (term/jsx/filePick.ts PICK_MAX_BYTES). `places`: beside the
 *  list of places, where the way to a new storage is Add a place. */
export function pageFaq(t: T, terminal = false, places = false): { items: FaqItem[]; byId: Record<FaqId, FaqItem> } {
  const items = [
    { id: 'older', q: t('faq.older.q'), a: t('faq.older.a'), group: t('faq.group.work') },
    { id: 'deleted', q: t('faq.deleted.q'), a: t('faq.deleted.a'), group: t('faq.group.work') },
    { id: 'sameName', q: t('faq.sameName.q'), a: t('faq.sameName.a'), group: t('faq.group.work') },
    { id: 'who', q: t('faq.who.q'), a: t('faq.who.a'), group: t('faq.group.work') },
    { id: 'mountDevice', q: t('faq.mountDevice.q'), a: t('faq.mountDevice.a'), group: t('faq.group.pc') },
    { id: 'pcNeeds', q: t('faq.pcNeeds.q'), a: t('faq.pcNeeds.a'), group: t('faq.group.pc') },
    { id: 'pcShare', q: t('faq.pcShare.q'), a: t('faq.pcShare.a'), group: t('faq.group.pc') },
    { id: 'storageConnect', q: t('faq.storageConnect.q'), a: places ? t('faq.storageConnect.a.places') : t('faq.storageConnect.a'), group: t('faq.group.storage') },
    { id: 'storageUploadWait', q: t('faq.storageUploadWait.q'), a: t('faq.storageUploadWait.a'), group: t('faq.group.storage') },
    { id: 'limits', q: t('faq.limits.q'), a: terminal ? t('faq.limits.a.terminal') : t('faq.limits.a'), group: t('faq.group.storage') },
    { id: 'full', q: t('faq.full.q'), a: t('faq.full.a'), group: t('faq.group.storage') },
  ];
  return {
    items,
    byId: {
      older: items[0]!, deleted: items[1]!, sameName: items[2]!, who: items[3]!,
      mountDevice: items[4]!, pcNeeds: items[5]!, pcShare: items[6]!,
      storageConnect: items[7]!, storageUploadWait: items[8]!, limits: items[9]!, full: items[10]!,
    },
  };
}

/** The same questions, each answer that names a place with the way there. Beside the list of places alone: the page without it, and the
 *  terminal, have no address for these places. */
export const linkFaq = (items: readonly FaqItem[], to: Partial<Record<FaqId, NonNullable<FaqItem['action']>>>): FaqItem[] =>
  items.map((x) => { const action = to[x.id as FaqId]; return action ? { ...x, action } : x; });
