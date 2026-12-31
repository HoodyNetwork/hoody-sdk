// What runs on the computer of a terminal: a window from the terminal's menu. A press on a row opens it: its command and Stop,
// Pause or Continue, and Force stop. Stopping asks first; pausing does not, since Continue undoes it.
import { Button, ConfirmDialog, Dialog, ErrorState, OutcomeBanner, SegmentedControl, Skeleton, TextButton, formatBytes, formatPercent, useDataView, useStrings, type OutcomeLike } from '@kit';
import { ListSearch } from '@kit/data/ListSearch';
import { Rows, ThingRow } from '@kit/look';
import { Fragment, useEffect, useState } from 'react';
import type { BoardComputer } from '../computers';
import { sameProcess, useProcessActs, useProcesses, type Process, type ProcessAct } from '../processes';
import s from './processes.module.css';
import strings from './processes.strings.en.json';

const NO_COLUMNS: readonly never[] = [];
/** Rows at first sight; the rest is one press away. */
const FIRST = 10;
type Sent = { outcome: string; code?: string };

/** `onWatch`: shows what a program prints in a new tab; null while no terminal is free for it. */
type Watch = ((pid: number) => void) | null;

export function Processes({ computer, onWatch, onClose }: { computer: BoardComputer | null; onWatch: Watch; onClose: () => void }) {
  const t = useStrings(strings);
  return (
    <Dialog overlayId="board-processes" sign="bolt" size="xl" isOpen={!!computer} onOpenChange={(open) => { if (!open) onClose(); }} title={t('title', { name: computer?.name ?? '' })}>
      {computer ? <List key={computer.id} computer={computer} onWatch={onWatch} /> : null}
    </Dialog>
  );
}

function List({ computer, onWatch }: { computer: BoardComputer; onWatch: Watch }) {
  const t = useStrings(strings);
  const q = useProcesses(computer);
  const acts = useProcessActs();
  const view = useDataView<Process>({ rows: q.list ?? undefined, columns: NO_COLUMNS, getRowId: (p) => String(p.pid), search: (p) => [p.name, p.command, p.pid], param: 'proc', context: computer.id });
  // The view keeps its words with the page; this window opens without those of the last time.
  useEffect(() => { if (view.q) view.setQ(''); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, as the window opens
  const [by, setBy] = useState<'memory' | 'cpu'>('memory');
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [asking, setAsking] = useState<{ act: 'stop' | 'force'; p: Process } | null>(null);
  const [asked, setAsked] = useState<ReadonlySet<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<OutcomeLike | null>(null);
  const [unsure, setUnsure] = useState<ProcessAct | null>(null);

  /** Sends one act to the process the person chose, and to no other one that has its number by now. */
  const send = async (act: ProcessAct, p: Process): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setSaid(null);
    setUnsure(null);
    try {
      const fresh = await q.refetch();
      const list = fresh.isError ? null : fresh.data?.list;
      if (!list) { setSaid({ kind: 'not_sent', message: t('changed') }); return; }
      if (!sameProcess(p, list.find((x) => x.pid === p.pid))) { setAsking(null); setSaid({ kind: 'done', message: t('gone', { name: p.name }) }); return; }
      const r: Sent = await acts[act].mutateAsync({ ...q.subject, pid: p.pid }).catch((): Sent => ({ outcome: 'pending' }));
      if (r.outcome === 'done' || r.code === 'PROCESS_NOT_FOUND') {
        setAsking(null);
        if (act === 'stop' || act === 'force') setAsked((was) => new Set(was).add(p.pid));
      } else if (r.outcome === 'pending') { setAsking(null); setUnsure(act); setSaid({ kind: 'pending' }); }
      else setSaid({ kind: r.outcome === 'not_sent' ? 'not_sent' : 'failed', message: t(r.code === 'PERMISSION_DENIED' ? 'refused' : 'failed', { name: p.name }), ...(r.code ? { code: r.code } : {}) });
    } finally {
      setBusy(false);
    }
  };

  /** An act that may have gone through: the list is read again, nothing is sent. */
  const check = async () => {
    if (!unsure || busy) return;
    setBusy(true);
    const settled = await acts[unsure].readBack().catch(() => false);
    setBusy(false);
    if (settled) { setUnsure(null); setSaid(null); }
  };

  if (q.isPending) return <Skeleton variant="text" rows={8} />;
  if (!q.list) return <ErrorState title={t('unread', { name: computer.name })} onRetry={() => void q.refetch()} size="sm" />;
  const word = view.q.trim();
  // Hoody's own programs come last: they run on every computer, and nothing here stops them.
  const rows = [...view.matchedRows].sort((a, b) => Number(a.hoody) - Number(b.hoody) || b[by] - a[by]);
  const shown = all || word ? rows : rows.slice(0, FIRST);
  return (
    <>
      <div className={s.tools}>
        <ListSearch view={view} label={t('find')} size="md" />
        <SegmentedControl label={t('by')} value={by} onChange={setBy} items={[{ id: 'memory', label: t('by.memory') }, { id: 'cpu', label: t('by.cpu') }]} />
      </div>
      {said && !asking ? <OutcomeBanner kind={said.kind} {...(said.message ? { title: said.message } : {})} {...(unsure ? { onCheck: () => void check() } : {})} checking={busy} /> : null}
      {rows.length === 0 ? <p className={s.quiet}>{t('none')}</p> : (
        <Rows label={t('title', { name: computer.name })}>
          {shown.map((p) => (
            <Fragment key={p.pid}>
              <ThingRow
                name={p.name} line={p.command === p.name || open === p.pid ? undefined : p.command} selected={open === p.pid}
                onPress={() => setOpen(open === p.pid ? null : p.pid)}
                end={<span className={s.end}>{p.paused ? t('paused') : asked.has(p.pid) ? t('asked') : by === 'memory' ? formatBytes(p.memory) : t('cpu', { n: formatPercent(p.cpu) })}</span>}
              />
              {open === p.pid ? (
                <li className={s.open}>
                  <p className={s.command}>{p.command}</p>
                  <p className={s.quiet}>{p.hoody ? t('hoody') : t('facts', { pid: p.pid, user: p.user })}{!p.hoody && p.prints === 'away' ? ` ${t('away')}` : ''}</p>
                  {p.hoody ? null : (
                    <span className={s.acts}>
                      {onWatch && (p.prints === 'terminal' || p.prints === 'file') ? <Button size="sm" chip={false} icon="external" onPress={() => onWatch(p.pid)}>{t(p.prints === 'file' ? 'log' : 'watch')}</Button> : null}
                      <Button size="sm" chip={false} icon="stop" isDisabled={busy} onPress={() => { setSaid(null); setAsking({ act: 'stop', p }); }}>{t('stop')}</Button>
                      <Button size="sm" chip={false} icon={p.paused ? 'play' : 'pause'} isDisabled={busy} onPress={() => void send(p.paused ? 'go' : 'pause', p)}>{t(p.paused ? 'go' : 'pause')}</Button>
                      <Button size="sm" variant="ghost" isDisabled={busy} onPress={() => { setSaid(null); setAsking({ act: 'force', p }); }}>{t('force')}</Button>
                    </span>
                  )}
                </li>
              ) : null}
            </Fragment>
          ))}
        </Rows>
      )}
      {rows.length > shown.length ? <div className={s.more}><TextButton onPress={() => setAll(true)}>{t('more', { count: rows.length - shown.length })}</TextButton></div> : null}
      <ConfirmDialog
        overlayId="board-process-stop" isOpen={!!asking} tone="danger" busy={busy}
        onOpenChange={(is) => { if (!is) { setAsking(null); setSaid(null); } }}
        title={asking ? t(`${asking.act}.title`, { name: asking.p.name }) : ''} body={asking ? t(`${asking.act}.body`) : undefined}
        confirmLabel={asking ? t(asking.act) : undefined} onConfirm={() => { if (asking) void send(asking.act, asking.p); }}
        {...(said ? { outcome: said } : {})}
      />
    </>
  );
}
