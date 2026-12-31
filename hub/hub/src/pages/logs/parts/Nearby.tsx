// The lines around an opened one: what the computer did just before and just after it, from every source, also while the list
// shows failures only. Two small reads of the same log; a line of another record (a change, the account) takes its
// neighbours from the list itself.
import { Skeleton, SubSection } from '@kit';
import { useEffect, useState } from 'react';
import type { LogsApi } from '../api';
import { isData, leadOf, outcomeOf, titleOf, toneOf, type DataItem, type ListItem } from '../logic';
import * as R from '../rules';
import s from './Nearby.module.css';
import { asTx, clockTime, type T } from './words';

/** Lines before and after. */
const EACH = 3;

const itemOf = (raw: R.Row): DataItem => {
  const row = R.norm(raw);
  return { kind: 'kit', k: 'k' + String(row.id), row, t: typeof row.tsMs === 'number' ? row.tsMs : 0, id: row.id as number };
};

type Around = { before: DataItem[]; after: DataItem[] } | 'busy' | 'failed';

function fromList(item: DataItem, items: readonly ListItem[]): Around {
  const data = items.filter(isData), i = data.findIndex((x) => x.k === item.k);
  // The list is newest first; here the clock runs down the page.
  return i < 0 ? { before: [], after: [] } : { before: data.slice(i + 1, i + 1 + EACH).reverse(), after: data.slice(Math.max(0, i - EACH), i).reverse() };
}

export function Nearby({ t, api, item, items, onOpen }: { t: T; api: LogsApi; item: DataItem; items: readonly ListItem[]; onOpen: (it: DataItem) => void }) {
  const tx = asTx(t);
  const id = item.kind === 'kit' && typeof item.id === 'number' ? item.id : null;
  const [read, setRead] = useState<Around>('busy');
  useEffect(() => {
    if (id === null) return undefined;
    const ac = new AbortController();
    setRead('busy');
    const p = R.predicate({ source: 'everything', window: { around: item.t } }, Date.now());
    const older = p.ok ? R.kitPath(p.P, { beforeId: id }, EACH) : null, newer = p.ok ? R.kitPath(p.P, { afterId: id }, EACH) : null;
    if (!older || !newer) { setRead('failed'); return undefined; }
    Promise.all([api.kit('logs', older, { signal: ac.signal }), api.kit('logs', newer, { signal: ac.signal })]).then(([a, b]) => {
      const before = R.entriesOf(a), after = R.entriesOf(b);
      if (!ac.signal.aborted) setRead(before && after ? { before: before.map(itemOf).reverse(), after: after.map(itemOf) } : 'failed');
    }, () => { if (!ac.signal.aborted) setRead('failed'); });
    return () => ac.abort();
  }, [api, id, item.t]);
  const now = id === null || read === 'failed' ? fromList(item, items) : read;
  if (now === 'busy') return <SubSection title={t('near.title')}><Skeleton variant="list" rows={5} /></SubSection>;
  if (now === 'failed' || !(now.before.length + now.after.length)) return null;
  const line = (it: DataItem, own = false) => {
    const lead = leadOf(it), o = outcomeOf(it), tone = toneOf(o), title = titleOf(it, tx);
    const code = lead?.status ?? null;
    const words = <><time className={s.time}>{clockTime(it.t)}</time><span className={s.what}>{title.split(': ')[0]} <bdi dir="ltr">{lead ? `${lead.method} ${lead.path}` : title.split(': ').slice(1).join(': ')}</bdi></span><span className={s.out}>{code ?? (tone === 'danger' ? t('out.failed') : '')}</span></>;
    return (
      <li key={it.k}>
        {own ? <span className={s.row} data-own="" data-tone={tone} aria-current="true">{words}</span> : <button type="button" className={s.row} data-tone={tone} title={title} onClick={() => onOpen(it)}>{words}</button>}
      </li>
    );
  };
  return (
    <SubSection title={t('near.title')}>
      <ol className={s.list}>
        {now.before.map((x) => line(x))}
        {line(item, true)}
        {now.after.map((x) => line(x))}
      </ol>
    </SubSection>
  );
}
