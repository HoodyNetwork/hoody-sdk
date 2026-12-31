// The computers on one server: each with its state, the one press that fits it and the rest in "...", then the free place. The
// name opens the computer. Without `list` (a terminal, a test) they are the kit's plain rows.
import { Button, ComputerLetter, ComputerRows, Link, useStrings } from '@kit';
import { ComputerHover } from '@kit';
import { links } from '../links';
import { selOf } from '../logic';
import type { Computer } from '../types';
import type { ComputersListProps } from './ComputersList';
import { computerRowOf } from './computerRow';
import own from './inside/all/strings.en.json';
import { AnotherServer } from './inside/all/ServerPlate';
import { More } from '../quick/More';
import { State, StateAct } from './StateAct';
import { useLight, useSince } from './wall/Screen';
import s from './ServerComputers.module.css';

export interface ServerComputersProps {
  /** The computers known to be on the server, at least one. */
  computers: readonly Computer[];
  /** The page's list, with the changes that are out and what a press does. */
  list?: ComputersListProps | undefined;
}

function Line({ c, list }: { c: Computer; list: ComputersListProps }) {
  const op = list.ops[c.id];
  const light = useLight(c, op);
  const since = useSince(c, light, undefined);
  return (
    <li className={s.row}>
      <ComputerLetter name={c.name} color={c.color} />
      <ComputerHover id={c.id} name={c.name}><Link variant="plain" className={s.name} href={links.item(selOf(c))}><bdi>{c.name}</bdi></Link></ComputerHover>
      <State c={c} op={op} />
      <span className={s.act}>{light === 'wait' ? since : <StateAct c={c} op={op} caps={list.caps} onAction={list.onAction} />}</span>
      <span className={s.menu}><More c={c} /></span>
    </li>
  );
}

export function ServerComputers({ computers, list }: ServerComputersProps) {
  return list ? <ul className={s.rows}>{computers.map((c) => <Line key={c.id} c={c} list={list} />)}</ul>: <ComputerRows computers={computers.map(computerRowOf)} />;
}

/** Under the list: how much room is left, and a computer made right there. `cap` null: no fixed number. A full server says so in
 *  the words of the page Computers. */
export function RoomHere({ cap, server, onNew }: { cap: { used: number; max: number } | null; server: string; onNew: (() => void) | undefined }) {
  const t = useStrings(own);
  const left = cap && Math.max(0, cap.max - cap.used);
  return (
    <div className={s.room}>
      <span>{!cap ? t('free.whole') : left ? t('free.left', { count: left }) : t('full.of', { used: cap.used, max: cap.max })}</span>
      {left === 0 ? <AnotherServer from={links.servers} button />
        : onNew ? <Button size="sm" variant="secondary" aria-label={t('free.newOn', { server })} onPress={onNew}>{t('free.new')}</Button> : null}
    </div>
  );
}
