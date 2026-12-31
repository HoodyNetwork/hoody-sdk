// A TODO that waits for the person, in the list: what it asks in large letters and the answer right below, a text for a question
// (Reply.tsx), Approve or Deny for the runs an agent proposed, Accept for finished work (Actions.tsx, the same store as in the opened
// TODO). What was proposed or done is read per card, so only the first cards read them (`reads`); the others say how many wait and lead to the opened TODO.
import { hostEnv } from '@core';
import { Button, Outcome, Skeleton, StatusLine, useStrings } from '@kit';
import { useLayoutEffect, useRef } from 'react';
import strings from '../cards.strings.en.json';
import s from '../cards.module.css';
import { TodoActions, useTodoActions } from './Actions';
import { useTodo } from './data';
import listStrings from './List.strings.en.json';
import { asksWords, takesYes, type TodoRow } from './logic';
import { Reply } from './Reply';

const TAB = '[role="group"] > [aria-pressed="true"]';
/** A card that goes away with the keyboard in it (its yes went through): the keyboard goes to the card now first in line, else to the
 *  tab above. Never onto a button: a second Enter would start something. */
function useNextCard() {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const card = box.current;
    if (!card || hostEnv().browserPage !== true) return;
    const doc = card.ownerDocument;
    return () => {
      if (!card.contains(doc.activeElement)) return;
      // Its own list and the tab above it, held by name: when the whole page goes, both are gone and the keyboard is the next page's.
      const table = card.closest('table');
      let near = table?.parentElement ?? null;
      while (near && !near.querySelector(TAB)) near = near.parentElement;
      const tab = near?.querySelector<HTMLElement>(TAB);
      const go = () => {
        if (doc.activeElement !== doc.body) return;
        const row = table?.isConnected ? table.querySelector<HTMLElement>('tr[tabindex="0"]') : null;
        if (row) row.focus();
        else if (tab?.isConnected) tab.focus();
      };
      if (hostEnv().browserPage === true) requestAnimationFrame(go);
    };
  }, []);
  return box;
}

export function TodoCard({ row, reads, lead, onOpen }: { row: TodoRow; reads: boolean; /** The first one: its yes is the page's yellow button. */ lead: boolean; onOpen: () => void }) {
  const t = useStrings(listStrings);
  const ts = useStrings(strings);
  const asks = asksWords(row);
  const check = row.state === 'review';
  const box = useNextCard();
  return (
    <div ref={box} className={`${s.card} ${s.todo}`}>
      <div>
        <div className={s.todoTop}>
          <h3 className={s.name}><bdi>{row.title}</bdi></h3>
          <span className={s.quiet}>{t('num', { n: row.num })}</span>
        </div>
        <p className={s.quiet}>{asks ? ts('todo.ask') : check ? t('st.review') : ts('todo.asks', { count: row.pendingProposals })}</p>
      </div>
      {asks && (
        <>
          {row.question && <p className={s.asked}><bdi>{row.question}</bdi></p>}
          <Reply row={row} lead={lead} />
        </>
      )}
      {/* The line under the title says the question then, so finished work is named here. */}
      {asks && check && <p className={s.quiet}>{t('st.review')}</p>}
      {takesYes(row) && (reads
        ? <Runs row={row} lead={lead && !asks} onOpen={onOpen} />
        : <div className={s.replyFoot}><Button variant="secondary" aria-label={`${ts('todo.open')}: ${row.title}`} onPress={onOpen}>{ts('todo.open')}</Button></div>)}
    </div>
  );
}

function Runs({ row, lead, onOpen }: { row: TodoRow; lead: boolean; onOpen: () => void }) {
  const ts =useStrings(strings);
  const q = useTodo(row.id);
  const acts = useTodoActions(row, { linked: false });
  if (q.isPending) return <><Skeleton rows={2} variant="text" /><StatusLine>{ts('todo.reading')}</StatusLine></>;
  if (q.error) return <Outcome variant="block" outcome="failed" title={ts('todo.unread')} error={q.error} onCheck={() => void q.refetch()} />;
  return <TodoActions ctl={acts.ctl} bare lead={lead} onOpen={onOpen} />;
}
