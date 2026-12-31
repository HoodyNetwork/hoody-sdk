// What works by itself in one folder: the workflow runs that name it as their folder, and the loops of its chats (a loop names its chat,
// not its folder). Both reads are the Automations pages' own and follow the top bar, so this stands only while that is the folder's place.
import { useMemo, useState, type ReactNode } from 'react';
import { computerHandle } from '@core';
import { EmptyState, formatRelative, LinkButton, Row, Skeleton, TextButton, useStrings } from '@kit';
import { Area, Rows, ThingRow, type ThingState } from '@kit/look';
import { links, loopLink } from '../../links';
import { useChats, type ChatsAt } from '../../parts/data';
import paneStrings from '../../parts/Pane.strings.en.json';
import { useLoops } from '../../auto/loops/data';
import { everyOf, type LoopRow } from '../../auto/loops/logic';
import loopStrings from '../../auto/loops/List.strings.en.json';
import type { Run } from '../../auto/workflows/runs';
import { useRuns } from '../../auto/workflows/runsData';
import runStrings from '../../auto/workflows/Runs.strings.en.json';
import type { FolderAt } from '../data';
import type { AccountComputer } from '../folder';
import { useInRealm } from './start';
import strings from './home.strings.en.json';
import s from './home.module.css';

/** So many rows of a list stand at first. */
const FEW = 8;

const RUN_TONE: Record<Run['state'], ThingState['tone']> = { running: 'on', completed: 'off', failed: 'bad', cancelled: 'off' };
const LOOP_TONE: Record<LoopRow['state'], ThingState['tone']> = {
  running: 'on', firing: 'on', paused: 'off', error: 'bad', ended: 'off', expired: 'off', stopped: 'off', unknown: 'unsure',
};

function Few<T>({ rows, children }: { rows: readonly T[]; children: (r: T) => ReactNode }) {
  const t = useStrings(strings);
  const [all, setAll] = useState(false);
  const long = rows.length > FEW + 1;
  return (
    <>
      <Rows>{(all || !long ? rows : rows.slice(0, FEW)).map(children)}</Rows>
      {long && <div><TextButton onPress={() => setAll(!all)}>{all ? t('less') : t('auto.more', { count: rows.length - FEW })}</TextButton></div>}
    </>
  );
}

/** `pointer`: what stands here when neither list can be read; the Automations pages say why. */
export function Automated({ at, computer, pointer }: { at: FolderAt; computer: AccountComputer; pointer: ReactNode }) {
  const t = useStrings(strings);
  const tp = useStrings(paneStrings);
  const tl = useStrings(loopStrings);
  const tr = useStrings(runStrings);
  const inRealm = useInRealm(at);
  const chatsAt = useMemo<ChatsAt>(() => ({ target: at.target, realm: at.realm }), [at]);
  const chats = useChats(chatsAt);
  const runs = useRuns(at.realm);
  const loops = useLoops();
  const here = new Set((chats.rows ?? []).filter((r) => r.cwd === at.cwd).map((r) => `${r.realm}/${r.sid}`));
  const myRuns = (runs.list?.runs ?? []).filter((r) => r.folder === at.cwd);
  const myLoops = (loops.rows ?? []).filter((l) => here.has(`${l.realm}/${l.sid}`));
  const handle = computerHandle(computer);
  const every = (ms: number) => { const e = everyOf(ms); return e.n === 1 ? tl(`every.one.${e.unit}`) : tl(`every.${e.unit}`, { count: e.n }); };
  if (runs.error && loops.error) return <>{pointer}</>;
  if ((!runs.list && !runs.error) || (!loops.rows && !loops.error) || !chats.rows) return <Skeleton variant="card" />;
  // A loop is known here by its chat: while older chats are not read, one of theirs can be missing.
  const part = loops.error !== null || chats.loadMore !== undefined;
  if (myRuns.length === 0 && myLoops.length === 0 && !runs.error && !part) {
    return (
      <EmptyState size="sm" icon="workflow" title={t('auto.none')} body={t('auto.noneWhy')}
        action={<Row wrap><LinkButton size="sm" variant="secondary" href={links.workflows}>{tp('auto.workflows')}</LinkButton><LinkButton size="sm" variant="secondary" href={links.loops}>{tp('auto.loops')}</LinkButton></Row>} />
    );
  }
  return (
    <div className={s.room}><div className={s.pair}>
      <Area title={t('auto.runs')} sign="steps" count={myRuns.length || undefined} action={<LinkButton size="sm" variant="secondary" href={links.workflows}>{tp('auto.workflows')}</LinkButton>}>
        {runs.error ? <p className={s.quiet}>{t('auto.failed')}</p> : myRuns.length === 0 ? <p className={s.quiet}>{t('auto.runsNone')}</p> : (
          <Few rows={myRuns}>
            {(r) => <ThingRow key={`${r.realm}|${r.id}`} sign="steps" name={r.workflow} href={inRealm(`${links.workflows}?view=runs&runsel=${encodeURIComponent(r.id)}`)}
              state={{ tone: r.unknownOutcome ? 'unsure' : RUN_TONE[r.state], label: tr(`st.${r.state}`) }}
              line={<span className={s.facts}><span>{formatRelative(r.startedAt)}</span>{r.step ?? r.lastStep ? <bdi>{r.step ?? r.lastStep}</bdi> : null}</span>} />}
          </Few>
        )}
      </Area>
      <Area title={t('auto.loops')} sign="pulse" count={myLoops.length || undefined} action={<LinkButton size="sm" variant="secondary" href={links.loops}>{tp('auto.loops')}</LinkButton>}>
        {loops.error ? <p className={s.quiet}>{t('auto.failed')}</p> : myLoops.length === 0 ? <p className={s.quiet}>{t('auto.loopsNone')}</p> : (
          <Few rows={myLoops}>
            {(l) => <ThingRow key={l.key} sign="pulse" name={l.prompt} href={loopLink({ computer: handle, realm: l.realm, sid: l.sid, id: at.target.container.id }, l.id)}
              state={{ tone: LOOP_TONE[l.state], label: tl(`st.${l.state}`) }}
              line={<span className={s.facts}><span>{every(l.intervalMs)}</span>{l.nextInMs > 0 ? <span>{t('auto.next', { when: formatRelative(Date.now() + l.nextInMs) })}</span> : null}</span>} />}
          </Few>
        )}
        {!loops.error && chats.loadMore && <p className={s.quiet}>{t('auto.part')}</p>}
      </Area>
    </div></div>
  );
}
