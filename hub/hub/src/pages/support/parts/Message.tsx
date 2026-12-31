// One message of a ticket's thread: who wrote it, when, and its body as TEXT (a text node with white-space pre-wrap,
// http(s) addresses as kit ExtLinks and nothing else: never Markdown or HTML). The terminal draws it in its own sibling
// (Message.term.tsx): the words of a body stay one wrapping flow there, links inside their sentence.
import { SignText, RowNote, When, autolink, formatDateTime, useStrings } from '@kit';
import type { Message } from '../logic';
import strings from '../strings.en.json';
import s from './parts.module.css';

export interface MessageItemProps {
  m: Message;
  /** The item's element, so the thread can bring a message into view (the newest on open, a possible match). */
  itemRef?: (el: HTMLLIElement | null) => void;
}

export function MessageItem({ m, itemRef }: MessageItemProps) {
  const t = useStrings(strings);
  return (
    <li ref={itemRef} className={m.from === 'support' ? `${s.message} ${s.staff}` : s.message}>
      <div className={s.messageHead}>
        <span className={s.author}><SignText sign={{ pixel: m.from === 'support' ? 'headset' : 'account' }}>{t(m.from === 'you' ? 'from.you' : 'from.support')}</SignText></span>
        <RowNote>
          <When at={m.createdAt} text={formatDateTime(m.createdAt)} />
        </RowNote>
      </div>
      <div className={s.body} data-support-text="">
        {/* An id in a message is cut short, never the message: support and the writer have to read the rest. */}
        {autolink(m.body, { cutIds: true })}
      </div>
    </li>
  );
}
