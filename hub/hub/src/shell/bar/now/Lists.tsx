// The lists of the bar's two windows: what needs the person, answered in its row, and what works, with its Stop. Loaded as a window
// opens; a Bot's question and its Stop are the Bots page's own parts, and a Hub without that page leads to the Bot instead.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button, Link } from 'react-aria-components';
import { PixelSign, Skeleton, Spinner } from '@kit';
import { Face } from '@kit/chat/Face';
import { Lamp } from '@kit/chat/Lamp';
import { Icon } from '@kit/icons';
import { lazyPanel } from '@kit/lazyPanel';
import { Lit, type LitProps } from '@kit/look/Lit';
import { HeardLine } from '@kit/states/HeardLine';
import { useStrings } from '@kit/strings';
import type { BotAskProps } from '../../../pages/bots/parts/BotAsk';
import { useShellData } from '../../context';
import { useHeard } from '../../heard';
import { ChatAnswer, ChatStop } from './Chat';
import { RestartHere } from './Restart';
import type { StopHereProps } from './parts';
import { StopLine } from './StopLine';
import type { Need, Work } from './useNow';
import strings from './strings.en.json';
import { cx } from '@kit/controls/Button';
import mark from '@kit/overlays/rowMark.module.css';
import s from './now.module.css';

// A file that does not arrive is said in its own row, with Try again.
const loadAsk = Object.values(import.meta.glob<{ BotAsk: (p: BotAskProps) => ReactNode }>('../../../pages/bots/parts/BotAsk.tsx'))[0];
const BotAsk = loadAsk && lazyPanel(loadAsk, 'BotAsk', { fallback: <Spinner /> });
const loadStop = Object.values(import.meta.glob<{ StopHere: (p: StopHereProps) => ReactNode }>('../../../pages/bots/parts/StopHere.tsx'))[0];
const StopHere = loadStop && lazyPanel(loadStop, 'StopHere', { fallback: <Spinner /> });
// The row still opens its notice without this button.
const loadRead = Object.values(import.meta.glob<{ ReadNotice: (p: { id: string }) => ReactNode }>('../../../pages/notifications/bell.tsx'))[0];
const ReadNotice = loadRead && lazyPanel(loadRead, 'ReadNotice', { fallback: null, failed: 'nothing' });

const MOST = 5;
/** How long the lists of a window that opens may still arrive and take their places. */
const SETTLE = 1000;

function Group({ children, ...head }: LitProps) {
  return <div className={s.lit}><Lit {...head}>{children}</Lit></div>;
}

function FaceOf({ row, state }: { row: Need | Work; state: 'needs' | 'working' }) {
  if (row.kind === 'computer') return <><PixelSign name="computer" size={24} /><Lamp state="failed" size={12} className={s.lamp} /></>;
  if (row.kind === 'pay' || row.kind === 'notice') return <><PixelSign name={row.kind === 'pay' ? 'wallet' : row.sign} size={24} /><Lamp state="needs" size={12} className={s.lamp} /></>;
  // Not known here whose program answers: the Hub's own mark, never another one's.
  return row.kind === 'bot' ? <Face kind="bot" size={32} name={row.name} state={state} /> : <Face kind="agent" size={32} provider={row.provider ?? 'hoody'} state={state} />;
}

/** The thing itself: its face, its name, and what it wants or does. The whole of it leads there. */
function Who({ row, state, close }: { row: Need | Work; state: 'needs' | 'working'; close: () => void }) {
  const inner = <><span className={s.face}><FaceOf row={row} state={state} /></span><span className={s.words}><bdi>{row.name}</bdi><small>{row.note}</small></span></>;
  return row.href ? <Link className={cx(s.who, mark.ofList)}href={row.href} onPress={close}>{inner}</Link>
    : <Button className={cx(s.who, mark.ofList)}onPress={() => { close(); row.press?.(); }}>{inner}</Button>;
}

const answers = (n: Need): boolean => (n.kind === 'bot' ? !!n.gate && !!BotAsk : n.kind === 'chat' && !!n.chat);

function Card({ row }: { row: Need }) {
  const t = useStrings(strings);
  if (row.kind === 'chat' && row.chat) return <ChatAnswer chat={row.chat} />;
  if (row.kind === 'bot' && row.gate && BotAsk) return <BotAsk asks={[{ key: row.bot, gate: row.gate }]} words={{ next: t('next'), open: t('open', { name: row.name }), unread: t('unread') }} />;
  return null;
}

/** The room a question takes while it is still being read, in px: about what a card with a command needs. */
const CARD_ROOM = 264;

/** The card under its row. One that opened by itself keeps its room from the start: it takes its own height once it is read, but only
 *  while nobody is in the list. Under a pointer it stays as tall as it was, and scrolls, so that the rows below never move. */
function Below({ row, byItself, here }: { row: Need; byItself: boolean; here: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const inList = useRef(here);
  inList.current = here;
  const [room, setRoom] = useState<'waits' | 'held' | 'own'>(byItself ? 'waits' : 'own');
  useEffect(() => {
    const el = box.current;
    if (room !== 'waits' || !el) return undefined;
    // Something to press, or the line that says why there is nothing.
    const look = () => { if (el.querySelector('button, p')) { seen.disconnect(); setRoom(inList.current ? 'held' : 'own'); } };
    const seen = new MutationObserver(look);
    seen.observe(el, { childList: true, subtree: true });
    look();
    return () => seen.disconnect();
  }, [room]);
  return <div ref={box} className={s.card} data-room={room} style={room === 'own' ? undefined : { blockSize: CARD_ROOM, overflow: 'auto' }}><Card row={row} /></div>;
}

/** What can be done in the row itself, where it asks no question: the same word for the same reason as on Notifications and in the search. */
function Act({ row, close }: { row: Need; close: () => void }) {
  const t = useStrings(strings);
  if (row.kind === 'bot') return <Link className={s.act} href={row.href} onPress={close}>{t(row.why === 'limit' ? 'write' : 'openIt')}</Link>;
  if (row.kind === 'computer') return row.at ? <RestartHere at={row.at} /> : null;
  if (row.kind === 'pay') return <Link className={s.act} href={row.href} onPress={close}>{t('pay')}</Link>;
  return row.kind === 'notice' && ReadNotice ? <ReadNotice id={row.notice} /> : null;
}

/** Both lists, one file: what needs the person, then what works (left out where the window doesn't tell it). */
/** `onHere`: this file has arrived. `quiet`: that nothing needs the person is not said, something new stands right below. */
export function NowLists({ needs, works, close, onHere, quiet }: { needs?: readonly Need[]; works: readonly Work[] | undefined; close: () => void; onHere?: () => void; quiet?: boolean }) {
  useEffect(() => onHere?.(), []); // eslint-disable-line react-hooks/exhaustive-deps -- once, as it is first drawn
  return <>{needs && <Needs rows={needs} close={close} quiet={quiet} />}{works && <Works rows={works} close={close} />}</>;
}

/** A row as it is now: `row` where it is still listed, else as it was last. An open question is only replaced by another one, never by
 *  nothing: its card shows what became of it. */
const asNow = (was: Need, row: Need | undefined, open: boolean): Need => (!row || (open && answers(was) && !answers(row)) ? was : row);

export function Needs({ rows, close, quiet }: { rows: readonly Need[]; close: () => void; quiet?: boolean | undefined }) {
  const t = useStrings(strings);
  // The first question is open from the start, read or not, so the window always looks the same and is answered with one press. The
  // lists arrive one after the other: for a moment the rows take the places of `rows`, then they are settled. From the moment the
  // person is in the list, only the person opens and closes.
  const [chosen, setChosen] = useState<string | null>(null);
  const [byItself, setByItself] = useState(true);
  const [here, setHere] = useState(false);
  const mine = () => setHere(true);
  // The settled rows: one that is answered stays with what became of it, a new one comes last, and nothing moves under a press.
  const [settled, setSettled] = useState<readonly Need[] | null>(null);
  const [late, setLate] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setLate(true), SETTLE); return () => clearTimeout(timer); }, []);
  const kept = settled?.map((k) => asNow(k, rows.find((r) => r.key === k.key), chosen === k.key)) ?? rows;
  const fresh = kept.length === 0 ? rows : rows.filter((r) => !kept.some((k) => k.key === r.key));
  const open = chosen ?? [...kept, ...(settled ? fresh : [])].find(answers)?.key ?? '';
  // The question that is open in that first moment: when it goes away meanwhile, its card stays and says what became of it.
  const [last, setLast] = useState<Need | null>(null);
  const first = rows.find(answers);
  if (settled === null && last && !rows.some((r) => r.key === last.key && answers(r))) {
    setSettled(rows.some((r) => r.key === last.key) ? rows.map((r) => (r.key === last.key ? last : r)) : [last, ...rows]);
    setChosen(last.key);
  } else if (settled === null && (late || here)) setSettled(rows);
  else if (settled === null) { if (first && first !== last) setLast(first); }
  else if (settled !== null && (fresh.length > 0 || JSON.stringify(kept) !== JSON.stringify(settled))) setSettled([...kept, ...fresh]);
  // Settled: this question stays the open one. Where nothing asks yet, the first that does still opens, unless the person is here.
  if (chosen === null && (late || here) && (open || here)) setChosen(open);
  const [all, setAll] = useState(false);
  // An answered row leaves once it is closed. Until then it stands here, but it is not counted: the head and "Show all" say one number,
  // what still needs the person.
  const still = kept.filter((r) => rows.some((x) => x.key === r.key));
  const standing = kept.filter((r) => open === r.key || still.includes(r));
  // A payment that is due is never behind "Show all".
  const shown = all ? standing : standing.filter((r) => { const at = still.indexOf(r); return at < MOST || r.kind === 'pay'; });
  const count = rows.length;
  // Not every computer has answered yet: the rows stand here, their number would still grow.
  const { counting } = useShellData();
  const heard = useHeard();
  // The sentence itself says "that we know of": it needs no name for what was not asked.
  if (!count && !standing.length) return heard.reading ? <Skeleton rows={2} /> : quiet ? null : <p className={s.said}><HeardLine heard={{ ...heard, unsure: false }}>{t('none')}</HeardLine></p>;
  return <Group title={t('needs')} count={counting || !count ? undefined : count}><ul onPointerMove={here ? undefined : mine} onPointerDown={here ? undefined : mine} onKeyDown={here ? undefined : mine}>
    {shown.map((r) => {
      const on = open === r.key;
      return <li key={r.key} data-open={on ? '' : undefined}>
        <div className={s.row}>
          <Who row={r} state="needs" close={close} />
          {answers(r)
            ? <Button className={s.act} aria-expanded={on} aria-label={t(on ? 'closeName' : 'answerName', { name: r.name })} onPress={() => { mine(); setByItself(false); setChosen(on ? '' : r.key); }}>{on ? <Icon name="chevron-down" size="sm" /> : t('answer')}</Button>
            : <Act row={r} close={close} />}
        </div>
        {on && <Below row={r} byItself={byItself} here={here} />}
      </li>;
    })}
  </ul>{standing.length > shown.length && <Button className={s.rest} onPress={() => setAll(true)}>{t('all', { count })}</Button>}</Group>;
}

function StopOf({ row, onClose }: { row: Work; onClose: () => void }) {
  if (row.kind === 'chat') return row.chat ? <ChatStop chat={row.chat} name={row.name} onClose={onClose} /> : null;
  return StopHere ? <StopHere botKey={row.bot}>{(says, can, stop) => <StopLine name={row.name} says={says} can={can} onStop={stop} onClose={onClose} />}</StopHere> : null;
}

export function Works({ rows, close }: { rows: readonly Work[]; close: () => void }) {
  const t = useStrings(strings);
  const { counting } = useShellData();
  const [asks, setAsks] = useState<Work | null>(null);
  const [whole, setWhole] = useState(false);
  if (!rows.length && !asks) return null;
  // The one being stopped stays in its place until the person has read what became of it.
  // It is not counted any more, and takes no other row's place.
  const all = asks && !rows.some((r) => r.key === asks.key) ? [asks, ...rows] : rows;
  return <Group tone="runs" title={t('works')} count={counting || !rows.length ? undefined : rows.length}><ul>
    {all.slice(0, whole ? undefined : MOST + all.length - rows.length).map((r) => <li key={r.key}>
      <div className={s.row}>
        <Who row={r} state="working" close={close} />
        {asks?.key !== r.key && (r.kind === 'bot' ? !!StopHere : !!r.chat) && <Button className={s.act} data-quiet="" aria-label={t('stopName', { name: r.name })} onPress={() => setAsks(r)}>{t('stop')}</Button>}
        {r.kind === 'bot' && !StopHere && <Link className={s.act} data-quiet="" href={r.stop} onPress={close} aria-label={t('stopName', { name: r.name })}>{t('stop')}</Link>}
      </div>
      {asks?.key === r.key && <StopOf row={r} onClose={() => setAsks(null)} />}
    </li>)}
  </ul>{rows.length > MOST && !whole && <Button className={s.rest} onPress={() => setWhole(true)}>{t('all', { count: rows.length })}</Button>}</Group>;
}
