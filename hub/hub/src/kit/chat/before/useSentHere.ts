// The clock of a chat that is open: what the person wrote in this chat, newest first. Nothing is read for it, the chat holds it. "Repeat"
// sends a message again in the same chat, as it is set now; it waits while something stands in the box.
import { useStrings } from '../../strings';
import { queuedIsCommand } from '../../agent/queuedSend';
import type { ConvSnapshot } from '../../agent/source';
import { eachOnce, type SentRow } from './before.pure';
import { ownMessages } from './own';
import type { SentHost } from './SentBefore';
import strings from './strings.en.json';

/** One message as the chat holds it, oldest first. */
export interface SentHere { id: string; text: string; /** 0 or null: the chat does not say. */ at: number | null; files?: readonly string[] }

/** A chat draws no more of one message than this (ask/source.ts). A longer one would come back cut, so it is not offered. */
const SHOWN_WHOLE = 7999;
/** What stands in the place of a secret in this browser's saved copy of a chat (ask/saved.ts): such a message is not the one that was sent. */
const HIDDEN = '[hidden]';

/** The person's messages in a chat as it is drawn; one that was not sent is none, and one a Bot or another chat delivered is not theirs. */
export const sentIn = (chat: Pick<ConvSnapshot, 'older' | 'blocks'>): SentHere[] => [...(chat.older ?? []), ...chat.blocks].flatMap((b) => (
  b.k === 'user' && (b.sender ?? 'you') === 'you' && !b.note?.bad && b.text.length < SHOWN_WHOLE && !b.text.includes(HIDDEN) ? [{ id: b.key, text: b.text, at: b.at, files: b.files?.map((f) => f.name) ?? [] }] : []));

export interface SentHereBox extends Pick<SentHost, 'put'> {
  /** Nothing stands in the box, no words and no file. */
  isEmpty: boolean;
  /** The chat takes a message now: no question waits and nothing is on its way. */
  isFree: boolean;
  /** Sends it now; `raw`: with the list of what it mentions. */
  send: (raw: string) => void;
}

/** `sent` is asked only when the list opens or an arrow key walks: a running reply redraws the chat many times a second. */
export function useSentHere(sent: () => readonly SentHere[], { isEmpty, isFree, put, send }: SentHereBox): SentHost {
  const t = useStrings(strings);
  let rows: SentRow[] | undefined;
  const off = !isEmpty ? t('here.box') : !isFree ? t('here.wait') : '';
  return {
    get rows() {
      return rows ??= eachOnce(sent().flatMap((m): SentRow[] => ownMessages(m.text).map((o, i) => ({
        id: `${m.id}#${i}`, text: o.text, ...(o.sent ? { sent: o.sent } : {}), at: m.at || null, ...(m.files?.length ? { files: m.files } : {}),
      }))).reverse());
    },
    ...(put ? { put } : {}),
    // A command may do what can't be undone: it goes into the box and is sent from there, with the box's own question.
    repeat: (row) => {
      const no = off || (queuedIsCommand(row.text) ? t('here.command') : '');
      return no ? { line: '', off: no, go: () => undefined } : { line: t('here.line'), facts: t('here.facts'), go: () => send(row.sent ?? row.text) };
    },
  };
}
