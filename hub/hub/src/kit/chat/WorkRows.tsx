// WorkRows: a small window's list of tasks. One calm row for each: its sign, its title on one line (cut, whole in the tip), under it
// the state in a word, what it does and since when, on one line. The whole row opens the task; at its end the large view and Stop,
// each a known sign with its name in the tip. It decides nothing: words, addresses and what a press does come from the page.
// The web's only: a terminal says the same in one line of its own.
import { useId, useState, type ReactNode } from 'react';
import { Link } from 'react-aria-components';
import { useElapsedWords, useRunNow } from '../agent/elapsed';
import { IconButton, LinkButton } from '../controls/Button';
import { Icon } from '../icons';
import { Tooltip } from '../overlays/Popover';
import { Lamp } from './Lamp';
import s from './WorkRows.module.css';

export interface WorkRow {
  id: string;
  title: string;
  /** What the row's link is called: "Open task “...”". */
  openName: string;
  href: string;
  /** A plain press; the link's own way (a new tab, a copy of the address) stays. Without it the link is followed. */
  onOpen?: (() => void) | undefined;
  /** The page's own word for the state, on the row as `data-state`. */
  state: string;
  sign: 'needs' | 'working' | 'failed' | 'ending' | 'done';
  /** The state in words for the sign, where `word` does not say it. */
  signName?: string | undefined;
  /** The state in a word, where the sign alone does not say it. */
  word?: string | undefined;
  /** What it does, waits for or said last. */
  does?: string | undefined;
  /** Since when (ISO), by itself at the line's end and never cut. */
  since?: string | undefined;
  /** The large view: its sign, name and tip. */
  large?: { href: string; name: string; tip: string; more: string } | undefined;
  stop?: { name: string; tip: string; onPress: () => void } | undefined;
}
export interface WorkRowsProps {
  label: string;
  rows: readonly WorkRow[];
  /** The list is out of date since then (epoch ms): the times stand still there. */
  stoodAt?: number | undefined;
}

/** Since when, by itself, so a second that passes draws nothing else again. A time that does not read, or lies ahead, is not drawn. */
function Since({ from, stoodAt }: { from: string; stoodAt?: number | undefined }) {
  const now = useRunNow(stoodAt === undefined);
  const words = useElapsedWords();
  const ran = (stoodAt ?? now) - Date.parse(from);
  return Number.isFinite(ran) && ran >= -60_000 ? <span className={s.since}>{' · '}<bdi>{words(ran)}</bdi></span> : null;
}

function sign({ sign: is, signName }: WorkRow): ReactNode {
  if (is === 'ending' || is === 'done') return <Icon name={is === 'ending' ? 'clock' : 'check'} size="sm" />;
  return <Lamp state={is} size={12} label={signName} />;
}

function Row({ row, stoodAt }: { row: WorkRow; stoodAt?: number | undefined }) {
  const id = useId();
  const { title, word, does, since, large, stop, onOpen } = row;
  const [pointed, setPointed] = useState(false);
  return (
    <li className={s.row} data-pointed={pointed ? '' : undefined} data-state={row.state} data-hub-item={row.id}>
      <span className={s.sign}>{sign(row)}</span>
      <span className={s.words}>
        <Tooltip content={title} lines={does ? [does] : []} isolate>
          <Link
            href={row.href}
            className={s.open ?? ''}
            data-task-open=""
            onHoverChange={setPointed}
            aria-label={row.openName}
            aria-describedby={id}
            onClick={(e) => {
              if (!onOpen || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              onOpen();
            }}
          >
            <bdi>{title}</bdi>
          </Link>
        </Tooltip>
        <span id={id} className={s.line}>
          <span className={s.does}>
            {word && <span className={s.state}>{word}</span>}
            {word && does && ' · '}
            {does && <bdi>{does}</bdi>}
          </span>
          {since && <Since from={since} stoodAt={stoodAt} />}
        </span>
      </span>
      <span className={s.acts}>
        {large && (
          <Tooltip content={large.tip} lines={[large.more]}>
            <LinkButton literal size="sm" variant="ghost" icon="maximize" href={large.href} aria-label={large.name}>{undefined}</LinkButton>
          </Tooltip>
        )}
        {stop ? <IconButton size="sm" icon="stop" className={s.stop ?? ''} label={stop.name} tooltip={stop.tip} onPress={stop.onPress} /> : <span className={s.none} />}
      </span>
    </li>
  );
}

export function WorkRows({ label, rows, stoodAt }: WorkRowsProps) {
  return <ul className={s.list} aria-label={label}>{rows.map((row) => <Row key={row.id} row={row} stoodAt={stoodAt} />)}</ul>;
}
