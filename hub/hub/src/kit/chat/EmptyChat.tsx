// EmptyChat: a chat in which nothing was said yet, the same for a Bot and an agent: its face, one question, and up to three things to
// start with. A press puts the words into the message box, where the person changes and sends them; nothing is sent from here.
import type { ReactNode } from 'react';
import s from './stateNote.module.css';

export interface EmptyChatProps {
  /** Its face (Face: a Bot's figure 96 px, an agent's 32 px). */
  face?: ReactNode;
  title: string;
  text?: string | undefined;
  /** Whole requests, as a person would write them. Without `onPick` none is drawn: there is no box to put them in. */
  starts?: readonly string[];
  onPick?: ((words: string) => void) | undefined;
}

export function EmptyChat({ face, title, text, starts, onPick }: EmptyChatProps) {
  return (
    <div className={s.empty} data-empty-chat="">
      {face}
      <h2 className={s.emptyTitle}>{title}</h2>
      {text && <p className={s.emptyText}>{text}</p>}
      {onPick && starts && starts.length > 0 && (
        <ul className={s.starts}>
          {starts.slice(0, 3).map((x) => <li key={x}><button type="button" className={s.start} onClick={() => onPick(x)}>{x}</button></li>)}
        </ul>
      )}
    </div>
  );
}
