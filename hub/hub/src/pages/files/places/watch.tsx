// What the computers beside the open one say about files that wait to be uploaded, asked in the background: with reads alone, of
// computers that run, one after the other, after the open one has answered, and again after a while. Nobody has to press for it,
// and it says nothing by itself: the list has a line only while something waits (PlacesList.tsx), and Transfers names what could
// not be checked (Unchecked).
import { ComputerLink, RowNote, Stack, useNow, useStringParts, useStrings } from '@kit';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import type { FilesComputer, FilesComputers } from '../data';
import { standingOf, type Asked, type Standing } from './places.pure';
import { pageHidden } from './region.web';
import { useNames, usePlaces } from './usePlaces';
import strings from './strings.en.json';

/** How long an answer of a computer that is not open is left alone. */
export const AGAIN_MS = 5 * 60_000;

/** So long the quiet answers of the round are gathered: each one draws the whole page with the open folder, and nearly all say that
 *  nothing waits. */
export const GATHER_MS = 10_000;

/** What a person is told of this computer's uploads without opening anything: what waits, did not get through or is on its way. */
const loud = (a: Asked | undefined): string => {
  const { held, failed, moving, busy } = standingOf(a ? [a] : []);
  return JSON.stringify([held, failed, moving, busy]);
};
const same = (a: Asked, b: Asked | undefined): boolean => a === b || (!!b && JSON.stringify(a) === JSON.stringify(b));

export interface Told {
  /** The last answer of each computer. One that is only being read again leaves the last one standing, and one that says what the
   *  last one said changes nothing. */
  readonly told: ReadonlyMap<string, Asked>;
  /** An answer of a computer the page shows: it counts at once. */
  readonly tell: (a: Asked) => void;
  /** An answer of the round: at once where it changes what waits, else with the others, GATHER_MS after the first of them at most. */
  readonly tellRound: (a: Asked) => void;
}
export function useTold(): Told {
  const [told, setTold] = useState<ReadonlyMap<string, Asked>>(new Map());
  /** All answers, the gathered ones too. */
  const all = useRef(told);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const publish = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = undefined;
    setTold(all.current);
  }, []);
  const keep = useCallback((a: Asked): { was: Asked | undefined } | null => {
    const was = all.current.get(a.id);
    if (same(a, was) || (was && a.state === 'reading')) return null;
    all.current = new Map(all.current).set(a.id, a);
    return { was };
  }, []);
  const tell = useCallback((a: Asked) => { if (keep(a)) publish(); }, [keep, publish]);
  const tellRound = useCallback((a: Asked) => {
    const kept = keep(a);
    if (!kept) return;
    if (loud(a) !== loud(kept.was)) publish();
    else timer.current ??= setTimeout(publish, GATHER_MS);
  }, [keep, publish]);
  // A page that was put aside (Activity) and comes back shows what was gathered before.
  useEffect(() => { publish(); return () => { clearTimeout(timer.current); timer.current = undefined; }; }, [publish]);
  return { told, tell, tellRound };
}

/** Asks these computers in turn: the one never asked first, then the one whose answer is oldest. A hidden page asks nothing. */
export function AskInTurn({ rows, computers, ready, tell }: { rows: readonly FilesComputer[]; computers: FilesComputers; ready: boolean; tell: (a: Asked) => void }) {
  const [asked, setAsked] = useState<ReadonlyMap<string, number>>(new Map());
  const now = useNow(rows.length > 0, 30_000);
  const onDone = useCallback((id: string) => setAsked((was) => new Map(was).set(id, Date.now())), []);
  // The open computer is read again and again: only its first answer is waited for.
  const [begun, setBegun] = useState(ready);
  useEffect(() => { if (ready) setBegun(true); }, [ready]);
  if (!begun || pageHidden()) return null;
  const at = (x: FilesComputer) => asked.get(x.id) ?? 0;
  const next = [...rows].sort((x, y) => at(x) - at(y))[0];
  return next && now - at(next) >= AGAIN_MS ? <Ask key={`${next.id} ${at(next)}`} c={next} computers={computers} tell={tell} onDone={onDone} /> : null;
}

/** Reads once how the uploads of one computer stand, and hands the answer on. */
function Ask({ c, computers, tell, onDone }: { c: FilesComputer; computers: FilesComputers; tell: (a: Asked) => void; onDone: (id: string) => void }) {
  const { asked, settled } = usePlaces(c, computers, 'uploads');
  useEffect(() => {
    if (!settled) return;
    tell(asked);
    onDone(c.id);
  }, [settled, asked, tell, onDone, c.id]);
  return null;
}

/** The names a line under Transfers spells out before it counts the rest. */
const NAMED = 6;
/** Under Transfers: the computers that don't run, so that nobody can ask them about files that wait (`off`), and the computers and
 *  places that were asked and gave no answer. */
export function Unchecked({ standing, off }: { standing: Standing; off: readonly FilesComputer[] }) {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const list = useNames(NAMED);
  const silent = [...standing.silent.map((x) => (x.place === undefined ? x.computer : t('up.at', { place: x.place, name: x.computer }))), ...standing.off];
  if (off.length + silent.length === 0) return null;
  return (
    <Stack gap={1}>
      {silent.length > 0 ? <RowNote>{t('up.silent', { names: list(silent) })}</RowNote> : null}
      {/* Each name leads to its computer, where it can be started. */}
      {off.length > 0 ? <RowNote>{tp('up.off', { count: off.length, names: off.length > NAMED ? list(off.map((x) => x.name)) : <>{off.map((x, i) => <Fragment key={x.id}>{i > 0 ? ', ' : null}<ComputerLink name={x.name} id={x.id} underlined /></Fragment>)}</> })}</RowNote> : null}
    </Stack>
  );
}
