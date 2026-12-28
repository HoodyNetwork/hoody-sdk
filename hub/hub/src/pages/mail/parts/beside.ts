// A new mailbox from any field of this page that picks one (kit useAdding): the page's own New mailbox form, over the form or the
// letter the person is writing.
import { lazyPanel, useAdding, useStrings, type Adding } from '@kit';
import { createElement } from 'react';
import strings from '../strings.en.json';

const NewMailbox = lazyPanel(() => import('./Addresses'), 'NewMailbox');

/** `onMade` gets the new mailbox's id. */
export function useNewMailbox(onMade: (id: string) => void, can = true): Adding {
  const t = useStrings(strings);
  return useAdding({ label: t('addr.newMailbox'), can, form: (close) => createElement(NewMailbox, { onClose: close, onMade }) });
}
