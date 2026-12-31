// The large card: the name, its state, then two blocks of one kind (kit Lit), what needs the person and what runs: side by side in a
// wide card, else one below the other. One that is down says since when and why, and what can be done; beside a running one it is half
// as high (places.pure.ts).
import { TextButton, useStrings } from '@kit';
import { Lit } from '@kit/look/Lit';
import { useState, type ReactNode } from 'react';
import type { Run } from '../runs';
import { Back, Name, Power, Rows, RunRow, Shell, StateLine, Unread, Ways, useKnown, useWhy, type CardProps } from './bits';
import { DownWays, RanBefore, isDown, useDownWhy } from './off';
import strings from './strings.en.json';
import f from './Groups.module.css';

/** Rows in a group at first: a card stays a glance. */
const MOST = 3;

export function Groups(p: CardProps) {
  return <Shell p={p} className={f.card}>{(seen) => <Inside p={p} seen={seen} />}</Shell>;
}

function Inside({ p, seen }: { p: CardProps; seen: boolean }) {
  const t = useStrings(strings);
  const k = useKnown(p, seen);
  const why = useWhy(k);
  const downWhy = useDownWhy(k);
  // A change that takes too long is neither up nor down: Check again is then the one way on.
  const late = p.op?.kind === 'busy' && p.op.late === true;
  return (
    <>
      <header className={f.top} data-card-title=""><Name k={k} /><StateLine k={k} /><Power k={k} /></header>
      <div className={f.body}>
        {k.needs.length ? <Block tone="needs" title={t('needs')} runs={k.needs} count={k.needs.length} still={k.picking} /> : null}
        {k.going.length ? <Block tone="runs" title={t('runs')} runs={[...k.going, ...k.resting]} count={k.going.length} still={k.picking} />
          // Only VMs that are off: each says so in its own row, under no title that something runs.
          : k.resting.length ? <div><Rows runs={k.resting} most={MOST} still={k.picking} /></div> : null}
        {why ?? downWhy ? <p className={f.why}>{why ?? downWhy}</p> : null}
        <Unread k={k} className={f.why} />
        <RanBefore k={k} className={f.why} />
      </div>
      {k.ways.length ? <footer className={f.foot}><Ways k={k} /></footer> : (late || isDown(k)) && !k.picking ? <footer className={f.foot}><Back k={k} />{late ? null : <DownWays k={k} />}</footer> : null}
    </>
  );
}

/** The first rows, and in the head the press that shows the rest. */
function Block({ tone, title, runs, count, still }: { tone: 'needs' | 'runs'; title: string; runs: readonly Run[]; count: number; still: boolean }) {
  const t = useStrings(strings);
  const [all, setAll] = useState(false);
  const rest = runs.length - MOST;
  // The number in the head is of what runs, and this one goes on from it: a VM that is off comes along with the press, uncounted.
  const word = all ? t('less') : t('more', { count: count > MOST ? count - MOST : rest });
  // Two blocks can each have this press: its name says which one it opens.
  const spoken = `${title}: ${word}`;
  const more: ReactNode = rest > 0 ? <TextButton aria-expanded={all} aria-label={spoken} onPress={() => setAll(!all)}>{word}</TextButton> : null;
  return (
    <Lit tone={tone} title={title} count={count} end={more}>
      <ul className={f.rows}>{(all ? runs : runs.slice(0, MOST)).map((r) => <RunRow key={r.id} run={r} still={still} press={tone === 'needs'} />)}</ul>
    </Lit>
  );
}
