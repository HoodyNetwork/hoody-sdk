// The small card, for many computers on one page: a name, a state and what there is in numbers and words; a press on one shows which.
import { Icon } from '@kit';
import { Lamp } from '@kit/chat/Lamp';
import { useId, useState } from 'react';
import { Back, Far, Name, RunRow, Shell, StateLine, Unread, useCounts, useKnown, type CardProps } from './bits';
import f from './Counts.module.css';

export function Counts(p: CardProps) {
  return <Shell p={p} className={f.card}>{(seen) => (seen ? <Inside {...p} /> : <Far p={p} />)}</Shell>;
}

function Inside(p: CardProps) {
  const k = useKnown(p, true);
  const counts = useCounts(k);
  const [open, setOpen] = useState<string | null>(null);
  const id = useId();
  const shown = counts.find((x) => x.id === open);
  return (
    <>
      <div data-card-title=""><Name k={k} small /><div className={f.line}><StateLine k={k} small /><Back k={k} /></div></div>
      {counts.length ? (
        <div className={f.counts}>
          {counts.map((x) => (
            <button key={x.id} type="button" className={f.count} data-lamp={x.lamp} aria-expanded={x.id === open} aria-controls={x.id === open ? id : undefined} disabled={k.picking} onClick={() => setOpen(x.id === open ? null : x.id)}>
              <Lamp state={x.lamp ?? 'working'} /><span>{x.text}</span><Icon name={x.id === open ? 'chevron-up' : 'chevron-down'} />
            </button>
          ))}
        </div>
      ) : null}
      <Unread k={k} className={f.unread} />
      {shown ? <ul id={id} className={f.list}>{shown.runs.map((r) => <RunRow key={r.id} run={r} still={k.picking} />)}</ul> : null}
    </>
  );
}
