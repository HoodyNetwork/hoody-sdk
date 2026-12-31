// One answer, worth reading: the short answer first, then a few lines, a small table where things are compared, and the way on.
// `**words**` are bold and `==words==` are marked, as with a marker pen: the one number or name to take away.
import type { MouseEvent, ReactNode } from 'react';
import { LinkButton } from '../controls/Button';
import { answerBlocks, boldRuns } from './faq.pure';
import type { FaqItem, FaqRich } from './Faq';
import s from './Answer.module.css';

const inked = (text: string): ReactNode => boldRuns(text).map((r, i) => (r.mark ? <mark key={i}>{r.text}</mark> : r.bold ? <strong key={i}>{r.text}</strong> : r.text));

/** `lead`: the first paragraph is the short answer. */
function Lines({ text, lead = false }: { text: string; lead?: boolean }): ReactNode {
  return answerBlocks(text).map((b, i) => {
    if (b.kind === 'p') return <p key={i} className={lead && i === 0 ? s.short : undefined}>{inked(b.text)}</p>;
    const List = b.kind;
    return <List key={i}>{b.items.map((it, j) => <li key={j}><span>{inked(it)}</span></li>)}</List>;
  });
}

function Table({ table, label }: { table: NonNullable<FaqRich['table']>; label: string }): ReactNode {
  return (
    <table aria-label={label}>
      <thead>
        <tr>{table.head.map((h, i) => (h ? <th key={i} scope="col">{h}</th> : <td key={i} />))}</tr>
      </thead>
      <tbody>
        {table.rows.map((row, i) => (
          <tr key={i}>
            {row.map((cell, j) => (j === 0 ? <th key={j} scope="row">{cell}</th> : <td key={j}>{inked(cell)}</td>))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Rich({ item, use, onGo }: { item: FaqItem; use: () => FaqRich; onGo: (e: MouseEvent, href: string) => void }): ReactNode {
  const { short, text, table, act } = use();
  return (
    <>
      <p className={s.short}>{inked(short)}</p>
      {table && <Table table={table} label={item.q} />}
      {text && <Lines text={text} />}
      <Ways item={item} act={act} onGo={onGo} />
    </>
  );
}

function Ways({ item, act, onGo }: { item: FaqItem; act?: FaqRich['act']; onGo: (e: MouseEvent, href: string) => void }): ReactNode {
  const ways = [act, item.action].filter((x) => x !== undefined);
  if (ways.length === 0) return null;
  return (
    <div className={s.ways}>
      {ways.map((way) => (
        <span key={way.href} onClickCapture={(e) => onGo(e, way.href)}>
          <LinkButton href={way.href} size="sm" iconEnd="chevron-right" wrap literal>{way.label}</LinkButton>
        </span>
      ))}
    </div>
  );
}

/** `onGo`: a press on one of its links, before the page changes. */
export function Answer({ item, onGo }: { item: FaqItem; onGo: (e: MouseEvent, href: string) => void }): ReactNode {
  return (
    <div className={s.answer}>
      {item.useRich ? <Rich item={item} use={item.useRich} onGo={onGo} /> : <><Lines text={item.a} lead /><Ways item={item} onGo={onGo} /></>}
    </div>
  );
}
