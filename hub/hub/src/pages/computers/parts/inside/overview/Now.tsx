// Beside the screen: what goes on on the computer now, or, while it is off, what that means.
import { Link, Skeleton, TextButton, formatRelative, useContainerNarrow, usePageLink, useStrings } from '@kit';
import { Lamp } from '@kit/chat/Lamp';
import { Area, Rows, ThingRow } from '@kit/look';
import { Lit } from '@kit/look/Lit';
import { useState } from 'react';
import { links as botLinks } from '../../../../bots/links';
import { links as logs } from '../../../../logs/links';
import { links } from '../../../links';
import { selOf } from '../../../logic';
import { useSnapshots } from '../../../snapshots/data';
import type { Computer } from '../../../types';
import { useNow, type NowRow } from './now';
import s from './overview.module.css';
import strings from './strings.en.json';

/** Rows at first sight, of what waits, of what runs and in all; the rest is one press away. */
const EACH = 3, FIRST = 6;
/** From here on the server and the history stand beside them (`.wide` in overview.module.css, its 1700 px and the page's 48 of padding)
 *  and are higher: one row more in each fills the same height. */
const WIDE = 1748;

/** `onAll`: told right before the whole list opens or closes. */
export function Now({ c, onAll }: { c: Computer; onAll: (open: boolean) => void }) {
  const t = useStrings(strings);
  const { rows, reading, failed, bots } = useNow(c, true);
  const botsPage = usePageLink('bots')?.kind === 'hub';
  const [open, setOpen] = useState(false);
  const title = t('now.title', { name: c.name });
  const waits = rows.filter((r) => r.state?.lamp === 'needs' || r.state?.lamp === 'failed');
  const runs = rows.filter((r) => r.state?.lamp === 'working');
  // Open windows, terminals, the next schedule, Bots at rest: they wait for nobody, and stand under no title.
  const calm = rows.filter((r) => !r.state?.lamp);
  const some = <T,>(list: readonly T[], most: number) => (open ? list : list.slice(0, most));
  const extra = useContainerNarrow(WIDE) ? 0 : 1;
  const each = EACH + extra;
  const calmFirst = Math.max(0, FIRST + 2 * extra - Math.min(waits.length, each) - Math.min(runs.length, each));
  const more = Math.max(0, waits.length - each) + Math.max(0, runs.length - each) + Math.max(0, calm.length - calmFirst);
  const calmShown = some(calm, calmFirst);
  return (
    <Area title={title} className={s.now ?? ''} action={!reading && more > 0 ? <TextButton onPress={() => { onAll(!open); setOpen(!open); }} aria-expanded={open}>{open ? t('now.fewer') : t('now.more')}</TextButton> : null}>
      {/* All at once: rows that come one by one would push each other about. */}
      {reading ? <Skeleton variant="text" rows={8} /> : rows.length > 0 ? (
        <>
          {waits.length ? <Lit title={t('now.waits')} count={waits.length}><div className={s.lines}><List label={t('now.waits')} rows={some(waits, each)} /></div></Lit> : null}
          {runs.length ? <Lit tone="runs" title={t('now.runs')} count={runs.length}><div className={s.lines}><List label={t('now.runs')} rows={some(runs, each)} /></div></Lit> : null}
          {calmShown.length ? <List label={title} rows={calmShown} /> : null}
        </>
      ) : <p className={s.none}>{t(failed ? 'now.unread' : 'now.none')}</p>}
      {!reading && bots > 0 && botsPage ? <p className={s.allBots}><Link variant="nav" href={botLinks.byComputer(selOf(c))}>{t('now.bots', { name: c.name })}</Link></p> : null}
    </Area>
  );
}

/** The name has the whole width; what it is and its state stand on the line below. The head says "Needs you" for all under it. */
function List({ label, rows }: { label: string; rows: readonly NowRow[] }) {
  return (
    <Rows label={label}>
      {rows.map((r) => (
        <ThingRow key={r.id} {...(r.bot === undefined ? { sign: r.sign ?? 'window' } : { bot: r.bot })} name={r.name} href={r.href}
          line={r.state && r.state.lamp !== 'needs' ? <span className={s.kind}>{r.line ? <span>{r.line}</span> : null}<State {...r.state} /></span> : r.line} />
      ))}
    </Rows>
  );
}

function State({ lamp, label }: NonNullable<NowRow['state']>) {
  return <span className={s.state}>{lamp ? <Lamp state={lamp} /> : null}{label}</span>;
}

/** A computer that is off, failed or ended: what that means for what is on it. The menu lists its places, so this never does.
 *  `failed`: its log comes first, and nothing is said about files it may not have. `bare`: it runs without the Hoody Kit, so
 *  SSH is the way in. */
export function WhileOff({ c, kind }: { c: Computer; kind: 'off' | 'failed' | 'bare' }) {
  const t = useStrings(strings);
  const failed = kind === 'failed';
  const sel = selOf(c);
  const files = usePageLink('files');
  const botsPage = usePageLink('bots');
  const log = usePageLink('logs');
  const snapshots = useSnapshots(c.id, true);
  const list = snapshots.isError || !snapshots.data?.listed ? null : snapshots.data.items;
  const last = list?.reduce<(typeof list)[number] | undefined>((a, b) => (a && Date.parse(a.createdAt) >= Date.parse(b.createdAt) ? a : b), undefined);
  const tab = (id: string) => `/computers?sel=${encodeURIComponent(sel)}&tab=${id}`;
  const title = t(kind === 'off' ? 'off.title' : kind === 'bare' ? 'off.reach' : 'off.look', { name: c.name });
  // Running, its web addresses open as ever: only a computer that is down says that they don't.
  const addresses = kind === 'bare' ? 0 : c.proxy_domains_count ?? 0;
  return (
    <Area title={title} className={s.now ?? ''}>
      {snapshots.isPending ? <Skeleton variant="text" rows={6} /> : (
        <Rows label={title}>
          {failed && log?.kind === 'hub' ? <ThingRow sign="logs" name={t('off.log')} line={t('off.log.what')} href={logs.computer(sel)} /> : null}
          {kind === 'bare' ? <ThingRow sign="terminal" name={t('off.ssh')} line={t('off.ssh.what')} href={links.connect(sel)} /> : null}
          {kind === 'off' && files?.kind === 'hub' ? <ThingRow sign="folder" name={t('off.files')} line={t('off.files.what')} href={`${files.href}?${new URLSearchParams({ computer: sel, cid: c.id, path: '/' }).toString()}`} /> : null}
          {kind === 'off' && botsPage?.kind === 'hub' ? <ThingRow sign="bot" name={t('off.bots')} line={t('off.bots.what', { name: c.name })} href={botLinks.byComputer(sel)} /> : null}
          {addresses > 0 ? <ThingRow sign="web" name={t('off.addresses', { count: addresses })} line={t('off.addresses.what', { count: addresses })} href={links.programs(sel)} /> : null}
          {list ? (
            <ThingRow sign="disk" name={t(last ? 'off.snapshot' : 'off.noSnapshot')} href={tab('storage')}
              line={last ? t('off.snapshot.what', { name: last.alias || last.name, when: formatRelative(Date.parse(last.createdAt)) }) : t('off.noSnapshot.what')} />
          ) : null}
          {typeof c.autostart === 'boolean' && !c.server_expired ? <ThingRow sign="bolt" name={t('off.autostart')} line={t(c.autostart ? 'off.autostart.on' : 'off.autostart.off')} href={tab('settings')} /> : null}
        </Rows>
      )}
    </Area>
  );
}
