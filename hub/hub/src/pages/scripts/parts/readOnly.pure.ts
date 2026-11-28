// Why a script cannot be changed from the Hub, as one sentence: each pair of keys is written out, so the page's text checks
// (the anatomy rule follows a page's own .pure module) count it where Settings and the Code tab show it.
import type { ReadOnlyNote } from './readOnly';

/** The note as one line of text. Every key is written out, so each sentence is counted where it is shown. */
export function readOnlyText(t: (k: ReadOnlyNote['title'] | ReadOnlyNote['body']) => string, n: ReadOnlyNote): string {
  switch (n.title) {
    case 'code.managed': return `${t('code.managed')}. ${t('code.managedBody')}`;
    case 'code.oldKit': return `${t('code.oldKit')}. ${t('code.oldKitBody')}`;
    case 'code.ownerReading': return `${t('code.ownerReading')}. ${t('code.ownerReadingBody')}`;
    case 'code.ownerSignedOut': return `${t('code.ownerSignedOut')}. ${t('code.ownerSignedOutBody')}`;
    case 'code.ownerRejected': return `${t('code.ownerRejected')}. ${t('code.ownerRejectedBody')}`;
    case 'code.ownerNoHost': return `${t('code.ownerNoHost')}. ${t('code.ownerNoHostBody')}`;
    case 'code.ownerNotOpen': return `${t('code.ownerNotOpen')}. ${t('code.ownerNotOpenBody')}`;
    case 'code.unknownOwner': return `${t('code.unknownOwner')}. ${t('code.unknownOwnerBody')}`;
  }
}
