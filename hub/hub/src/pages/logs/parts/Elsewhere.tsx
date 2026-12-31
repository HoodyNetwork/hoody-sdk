// One search, all computers: while a search is on, how many lines match it on each of the other running computers. A press goes
// there with the same search. One count per computer (the log's own statistics), never its lines.
import { ComputerMark, formatNumber, useShellData } from '@kit';
import { ComputerHover } from '@kit';
import { useEffect, useState } from 'react';
import type { LogsApi } from '../api';
import type { ViewState } from '../logic';
import * as R from '../rules';
import s from './Elsewhere.module.css';
import type { T } from './words';

/** The most computers one search asks. */
const MOST = 8;

export function Elsewhere({ t, api, v, currentId, onPick }: { t: T; api: LogsApi; v: ViewState; currentId: string; onPick: (id: string) => void }) {
  const shell = useShellData();
  const others = shell.computers.filter((c) => c.id !== currentId);
  const asked = others.flatMap((c) => (c.running && c.target ? [{ ...c, target: c.target }] : [])).slice(0, MOST);
  const off = others.filter((c) => c.running === false);
  const [found, setFound] = useState<Record<string, number | 'failed'>>({});
  const key = JSON.stringify([v.source, v.severity, v.window, v.search, asked.map((c) => c.target)]);
  useEffect(() => {
    setFound({});
    const p = R.predicate({ source: v.source, severity: v.severity, window: v.window, search: v.search }, Date.now());
    const path = p.ok ? R.statsPath(p.P, Date.now()) : null;
    const read = api.elsewhere;
    if (!path || !read) return undefined;
    const ac = new AbortController();
    for (const c of asked) {
      const keep = (n: number | 'failed'): void => { if (!ac.signal.aborted) setFound((was) => ({ ...was, [c.id]: n })); };
      read(c.target, path, { signal: ac.signal }).then((r) => keep(Number((r as { total?: unknown } | null)?.total) || 0), () => keep('failed'));
    }
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the search and the computers asked
  }, [api, key]);
  if (!asked.length && !off.length) return null;
  return (
    <div className={s.strip} role="group" aria-label={t('else.title')}>
      {asked.length > 0 && <span>{t('else.title')}</span>}
      {asked.map((c) => {
        const n = found[c.id];
        return (
          <button key={c.id} type="button" className={s.one} disabled={n === 0} onClick={() => onPick(c.id)}>
            <ComputerMark color={c.color} /><ComputerHover within id={c.id} name={c.name}><span>{c.name}</span></ComputerHover>
            <b>{n === undefined ? '…' : n === 'failed' ? t('else.failed') : n === 0 ? t('else.none') : formatNumber(n)}</b>
          </button>
        );
      })}
      {off.length > 0 && <span className={s.off}>{t('else.off', { names: off.slice(0, 3).map((c) => c.name).join(', ') + (off.length > 3 ? ` +${off.length - 3}` : '') })}</span>}
    </div>
  );
}
