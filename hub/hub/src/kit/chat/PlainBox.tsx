// PlainBox: the message box (MessageBox.tsx, and the kit's Composer in it) where a page needs only its words, one control in front and Send:
// "What do you want to do?" on Home. It is drawn from the same marks and the same style sheets, so it looks and answers as that one does.
//   - It is a part of its own because Home stands on it: with the files, "/", "@", Talk, the screen pictures and the model's list that the
//     Composer brings, Home's first view was 262 KB instead of 231 (scripts/page-weight.ts, limit 240). Import nothing of those here, and
//     not Composer.tsx for one small thing of it.
//   - A page that needs one of them takes MessageBox.
import { useRef, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { useGrowBox } from '../agent/growBox';
import { useSizeClass } from '../agent/useSizeClass';
import { askPlain } from '../ask.pure';
import { Button, cx, IconButton } from '../controls/Button';
import { formatNumber } from '../format';
import { framePress } from '../forms/framePress';
import { useStrings } from '../strings';
import strings from '../agent/Conversation.strings.en.json';
import c from '../agent/Conversation.module.css';
import { useRowFit } from './rowFit';
import s from './chat.module.css';

/** The counter shows from this share of `max`, as in the Composer. */
const COUNTER_SHARE = 0.9;

export interface PlainBoxProps {
  draft: string;
  setDraft: (v: string) => void;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  placeholder: string;
  /** The field's accessible name. */
  label: string;
  /** The most a message may be, in code points. */
  max: number;
  /** Enter and Send do nothing without it. */
  canSend: boolean;
  onSend: () => void;
  /** Why Send cannot take the draft now; empty when it can. */
  sendWhy?: string;
  /** Send is a quiet button. */
  sendQuiet?: boolean;
  sendLabel: string;
  /** Send says this beside its arrow while something is written, where sending is more than sending ("Make a Bot"). */
  sendWord?: string;
  /** At the start of the row of controls: where the message goes. */
  lead?: ReactNode;
  /** In a card: as wide as the card's words, no room of its own around it. */
  flush?: boolean;
}

export function PlainBox({ draft, setDraft, inputRef, placeholder, label, max, canSend, onSend, sendWhy, sendQuiet = false, sendLabel, sendWord, lead, flush = false }: PlainBoxProps) {
  const t = useStrings(strings);
  const [ref, size] = useSizeClass<HTMLDivElement>('m');
  // There is nothing here that could go into a menu.
  const few = useRef(false);
  useRowFit(ref, false, few);
  useGrowBox(inputRef, draft);
  const n = [...askPlain(draft)].length;
  const send = () => {
    if (!canSend) return;
    onSend();
    // Send turns itself off as the draft goes: the focus is at the words, never nowhere.
    inputRef.current?.focus({ preventScroll: true });
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // (Safari reports an Enter that ends a composition as keyCode 229.)
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
    if (e.shiftKey && !(e.metaKey || e.ctrlKey)) return;
    e.preventDefault();
    send();
  };
  const variant = sendQuiet || !canSend ? 'secondary' : 'primary';
  return (
    <div ref={ref} className={s.box} data-size={size} data-message-box="" data-composer-lane="" data-flush={flush ? '' : undefined}>
      <div className={c.composerWrap}>
        <div {...framePress(inputRef)} className={cx(c.composer, c.deck)} data-fit="stacked" data-choice={draft !== '' && sendWord ? '' : undefined} data-written={draft !== '' ? '' : undefined}>
          <textarea ref={inputRef} className={c.input} rows={1} value={draft} placeholder={placeholder} aria-label={label} onChange={(e) => { setDraft(e.target.value); }} onKeyDown={onKey} />
          <div className={c.actionRow} data-deck-row="">
            <span className={cx(c.actionStart, c.actionFit)}>
              <span className={c.deckAdd} />
              <span className={c.deckTools} data-deck-tools="">{lead && <span className={s.lead}>{lead}</span>}</span>
            </span>
            <span className={c.actionEnd} data-box-end="">
              {n >= Math.floor(max * COUNTER_SHARE) && <span className={cx(c.counter, n > max && c.bad)}>{t('agent.counter', { n: formatNumber(n), max: formatNumber(max) })}</span>}
              {sendWord && draft !== ''
                ? <Button variant={variant} chip={false} icon="arrow-up" literal aria-label={sendLabel} aria-keyshortcuts="Enter" isDisabled={!canSend} disabledReason={sendWhy || undefined} onPress={send}>{sendWord}</Button>
                : <IconButton icon="arrow-up" variant={variant} label={sendLabel} description={sendWhy || undefined} shortcut={sendWhy || !canSend ? undefined : t('agent.sendKey')} isDisabled={!canSend} onPress={send} />}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
