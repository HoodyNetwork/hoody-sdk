// One thing that was done, as one line: how it went (a sign, and a word for a screen reader), what it was, how long it took. It opens in
// place when there is more to see. The one look for a command and for every other step, in the talk and beside it (RunRow, StepTrail).
import { useId, type ReactNode } from 'react';
import { cx } from '../../controls/Button';
import { SR_ONLY } from '../../controls/SrOnly';
import { Icon } from '../../icons';
import { Spinner } from '../../states/States';
import type { StepView } from '../../agent/source';
import s from './run.module.css';

export interface LineRowProps {
  id: string;
  state: StepView['state'];
  /** The state as a word. */
  word: string;
  /** It ended, and whether that was well is not known: a quiet mark in place of the tick. */
  plain?: boolean;
  /** What stands on the line. It gives way first where the room ends. */
  children: ReactNode;
  /** Short facts at the end of the line. */
  facts?: ReactNode;
  /** Said whole under the line: why it failed is never behind a press. */
  note?: string | undefined;
  open?: boolean;
  /** Absent: there is nothing more to see, and the line is no button. */
  onOpen?: ((open: boolean) => void) | undefined;
  /** What stands under the open line. Absent: opening shows the line's own words whole. */
  body?: ReactNode;
}

export function LineRow({ id, state, word, plain = false, children, facts, note, open = false, onOpen, body }: LineRowProps) {
  const at = useId();
  const under = open && body !== undefined;
  const cells = (
    <>
      <span className={s.sign} aria-hidden="true">
        {plain ? <i className={s.dot} data-state="ended" aria-hidden="true" /> : state === 'running' ? <Spinner /> : state === 'failed' ? <Icon name="x" size="sm" /> : state === 'ok' ? <Icon name="check" size="sm" /> : <i className={s.dot} data-state={state} aria-hidden="true" />}
      </span>
      <span className={SR_ONLY}>{word}</span>
      {children}
      {facts}
      {onOpen ? <Icon name={open ? 'chevron-down' : 'chevron-right'} size="sm" className={s.chevron} /> : <i className={s.chevron} />}
    </>
  );
  return (
    <li className={s.run} data-step={state} data-step-id={id} data-open={open || undefined}>
      {onOpen
        ? <button type="button" className={s.row} aria-expanded={open} aria-controls={under ? at : undefined} onClick={() => onOpen(!open)}>{cells}</button>
        : <div className={cx(s.row, s.flat)}>{cells}</div>}
      {note && <p className={s.why} data-state={state}>{note}</p>}
      {under && <div id={at} className={s.body} data-step-detail="">{body}</div>}
    </li>
  );
}

/** A path on one line: where the room ends it gives way in its folders, so the file's name is always read. Any other text is cut at its end. */
export function PathText({ text }: { text: string }) {
  const at = /^(?:~|\.{0,2}\/|[\w.@-]+\/)\S*\//u.test(text) ? text.lastIndexOf('/', text.length - 2) : -1;
  return at <= 0
    ? <span className={s.path} translate="no" dir="auto"><span>{text}</span></span>
    : <span className={s.path} translate="no" dir="ltr" title={text}><span>{text.slice(0, at)}</span><b>{text.slice(at)}</b></span>;
}
