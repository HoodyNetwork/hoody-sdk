// The look of "Ask an agent about this" on the page of a thing (pages/askhere): the message box of every chat, as wide as
// its card, one line under it, and in its place, where nothing can be asked, one sentence with the one way on.
import type { ReactNode } from 'react';
import { Button, cx } from '../controls/Button';
import { SoftRow } from '../controls/SoftRow';
import s from './askFrame.module.css';

export function AskFrame({ above, box, news, say, examples, note }: {
  /** What stands in the way of every question (the realms could not be read), over the box. A choice stands in the box's row. */
  above?: ReactNode;
  box: ReactNode;
  /** What came up while the person was here, under the box: a screen reader says it, so its place is there before the words are. */
  news?: ReactNode;
  /** The line under the box while there is no news. It stands in the place of the examples. */
  say?: string | undefined;
  /** Requests that fit what the page shows. A press gives one back; nothing is sent. */
  examples?: { label: string; list: readonly string[]; onPick: (text: string) => void };
  /** A line of its own right under the box, said as `news` is. */
  note?: ReactNode;
}) {
  return (
    <div className={s.ask}>
      {above ? <div className={s.above}>{above}</div> : null}
      <div className={s.box}>{box}</div>
      <div className={cx(s.live, s.note)} role="status">{note}</div>
      <div className={s.under}>
        <div className={s.live} role="status">{news}</div>
        {news ? null : say ? <p className={s.line}>{say}</p> : examples ? (
          <SoftRow className={s.tries} role="group" aria-label={examples.label}>
            {examples.list.map((x) => <Button key={x} size="xs" variant="ghost" onPress={() => examples.onPick(x)}>{x}</Button>)}
          </SoftRow>
        ) : null}
      </div>
    </div>
  );
}

/** No agent can be asked now: why, and the one way to change that. */
export function AskOff({ why, action }: { why: string; action?: ReactNode }) {
  return <div className={s.off}><p className={s.line}>{why}</p>{action}</div>;
}
