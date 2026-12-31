// The bar above an open email on the web: back to the list, what to do with the email, and the newer and older ones.
import { IconButton, usePageShortcuts, useStrings } from '@kit';
import { PagePlacesContext } from '@kit/look/places';
import { createContext, useContext, useLayoutEffect } from 'react';
import type { ToastAction } from '@kit/states/Toast.store';
import type { MsgRef } from '../data';
import strings from '../strings.en.json';
import { Range, type Act } from './Inbox';
import s from './Inbox.module.css';

/** What a move's message offers: Undo, where the server can take the move back. `from`: the folder the emails stood in, which an
 *  opened conversation's email may not share with the list. */
export type Undo = (action: string, refs: readonly MsgRef[], from: string) => ToastAction | undefined;
/** Where the open email stands in its list (MailList.tsx gives it; none in a terminal). */
export interface ReadPlace { undo: Undo; back: () => void; backLabel: string; text: string; newer: (() => void) | undefined; older: (() => void) | undefined; /** The list stands beside it: no arrow back. */ beside: boolean }
const Place = createContext<ReadPlace | null>(null);
export const ReadPlaceProvider = Place.Provider;
/** Undo for the open email's moves: the list runs it, since the email itself has closed by then. */
export const useUndo = (): Undo => useContext(Place)?.undo ?? (() => undefined);

export function ReadBar({ acts = [], onReply, onEscape }: { acts?: readonly Act[]; onReply?: (() => void) | undefined; /** Something opened inside the email: Escape closes that first, the email only then. */ onEscape?: (() => void) | undefined }) {
  const t = useStrings(strings);
  const at = useContext(Place);
  // On a phone the open email has this bar only: no strip of places above it.
  const take = useContext(PagePlacesContext)?.take;
  useLayoutEffect(() => take?.(), [take]);
  const archive = acts.find((a) => a.id === 'archive' && !a.isDisabled);
  usePageShortcuts([
    { key: 'Escape', label: t(onEscape ? 'arrive.close' : 'reader.back'), palette: false, enabled: at !== null || onEscape !== undefined, run: () => (onEscape ? onEscape() : at?.back()) },
    { key: 'u', label: t('reader.back'), palette: false, enabled: at !== null, run: () => at?.back() },
    { key: 'j', label: t('key.next'), palette: false, enabled: Boolean(at?.older) && !at?.beside, run: () => at?.older?.() },
    { key: 'k', label: t('key.prev'), palette: false, enabled: Boolean(at?.newer) && !at?.beside, run: () => at?.newer?.() },
    { key: 'r', label: t('reader.reply'), palette: false, enabled: onReply !== undefined, run: () => onReply?.() },
    { key: 'e', label: t('reader.archive'), palette: false, enabled: archive !== undefined, run: () => archive?.run() },
  ]);
  if (!at) return null;
  return (
    <div className={s.bar} data-read="" role="toolbar" aria-label={t('inbox.toolbar')}>
      <IconButton icon={at.beside ? 'x' : 'arrow-left'} label={at.backLabel} onPress={at.back} />
      {acts.map((a) => <IconButton key={a.id} icon={a.icon} label={a.label} isDisabled={a.isDisabled} disabledReason={a.disabledReason} onPress={a.run} />)}
      {(at.newer || at.older) && <Range text={at.text} newer={at.newer} older={at.older} labels={[t('inbox.newerOne'), t('inbox.olderOne')]} />}
    </div>
  );
}
