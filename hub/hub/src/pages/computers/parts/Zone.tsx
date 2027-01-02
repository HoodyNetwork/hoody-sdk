// Settings > Time zone: what the computer's clock is set to, and a drawer that changes it. The Schedules program keeps the
// zone and changes it, so a computer that is off shows none. Save is sent once: a lost answer is held until a read of that
// computer names the zone asked for, or the person stops tracking it.
import { isFramed, refusal, useAgentCan, useRunner } from '@core';
import { Button, Drawer, DrawerCancel, FormFooter, HeldBand, Notice, PageLinkTo, PickField, Skeleton, Stack, ZonePick, byLocale, useNow, useStrings, useWindow, zoneOffset } from '@kit';
import { useEffect, useState, type ReactNode } from 'react';
import { links as schedules } from '../../schedules/links';
import { subjectOf, targetOf, useCaps } from '../data';
import { expiredOf, toggleBlock } from '../features-logic';
import { bucket, selOf, withoutKit } from '../logic';
import pageStrings from '../strings.en.json';
import type { Computer } from '../types';
import { ZONE_LOCK, useMoving, useZone, useZoneSet, zoneClock, zoneHeldBy, zoneName, type TimersLeft, type ZoneState, type ZoneVars } from './Zone.pure';
import strings from './Zone.strings.en.json';

const names = byLocale((l) => new Intl.ListFormat(l, { type: 'conjunction' }));
const listed = (words: readonly string[]): string => names().format(words);

/** The row's value: the zone, its time now, and Change. Null for a computer made without the programs that know it. */
export function useZoneFact(c: Computer): { label: string; value: ReactNode } | null {
  const t = useStrings(strings);
  if (withoutKit(c)) return null;
  return { label: t('zone.label'), value: <ZoneFact key={c.id} c={c} /> };
}

function ZoneFact({ c }: { c: Computer }) {
  const t = useStrings(strings);
  const tp = useStrings(pageStrings);
  const now = useNow(true, 10_000, true);
  const caps = useCaps();
  const [open, setOpen] = useWindow('timezone');
  const running = bucket(c.status) === 'running';
  const q = useZone(subjectOf(c), running);
  if (!running) return <>{t('zone.off')}</>;
  if (q.isPending) return <Skeleton rows={1} variant="text" />;
  // While the drawer is open a failed read takes nothing away: it may hold what Save answered.
  const z = q.isError && !open ? undefined : q.data;
  if (!z) return <ZoneLines said={t('zone.unread')}><Button size="sm" variant="ghost" busy={q.isFetching} onPress={() => void q.refetch()}>{t('zone.again')}</Button></ZoneLines>;
  const block = toggleBlock({ expired: expiredOf(c), canWrite: caps === 'all' || caps.has('computers.update'), framed: isFramed() });
  const said = t('zone.now', { zone: zoneName(z), time: zoneClock(z, now) });
  return block || !z.can
    ? <ZoneLines said={said}><ChangeZone why={block ? tp(`feat.why.${block}`) : t('zone.old')} /></ZoneLines>
    : <ZoneChange c={c} z={z} said={said} open={open} setOpen={setOpen} now={now} />;
}

/** The value with its button under it, both on the edge where every value of the card starts. */
function ZoneLines({ said, children }: { said: string; children: ReactNode }) {
  return <Stack gap={1} align="start"><span>{said}</span>{children}</Stack>;
}

function ChangeZone({ why, onPress, wait = false }: { why?: string | undefined; onPress?: () => void; wait?: boolean }) {
  const t = useStrings(strings);
  // Without a frame, as "Try again" under it: in a window about 1070 px wide the column of values cuts a framed one.
  return <Button size="sm" variant="ghost" aria-label={t('zone.changeOf')} busy={wait} isDisabled={why !== undefined} disabledReason={why ?? ''} {...(onPress ? { onPress } : {})}>{t('zone.change')}</Button>;
}

/** Change, once the Schedules program can do it. The agent has to be able to as well: it moves its timers, and one from before that
 *  would let them ring at the wrong time. So it is asked first, and no answer is no yes. */
function ZoneChange({ c, z, said, open, setOpen, now }: { c: Computer; z: ZoneState; said: string; open: boolean; setOpen: (o: boolean) => void; now: number }) {
  const t = useStrings(strings);
  const subject = subjectOf(c);
  const { can, again } = useAgentCan(subject.id && subject.project && subject.server ? targetOf(subject) : null, 'timer_any_clock');
  const why = can === 'no' ? t('zone.old') : can === 'unread' ? t('zone.agentUnread') : undefined;
  // Once open it stays: the agent is read again now and then, and a miss then must not take a choice or a result away. Save waits.
  const [was, setWas] = useState(false);
  const shown = open && (was || can === 'yes');
  useEffect(() => setWas(shown), [shown]);
  return (
    <>
      <ZoneLines said={said}>
        <ChangeZone why={why} wait={can === 'reading'} onPress={() => setOpen(true)} />
        {can === 'unread' ? <Button size="sm" variant="ghost" onPress={again}>{t('zone.again')}</Button> : null}
      </ZoneLines>
      <ZoneDrawer c={c} z={z} open={shown} ready={can === 'yes'} why={why} again={can === 'unread' ? again : undefined} onClose={() => setOpen(false)} now={now} />
    </>
  );
}

/** What a new zone moves, said before Save. Commands that run only once are named: their time moves, too, and can be over by then. */
function Moves({ c, moves: { moving: m, unread, again } }: { c: Computer; moves: ReturnType<typeof useMoving> }) {
  const t = useStrings(strings);
  const names = m?.once ?? [];
  const see = <PageLinkTo href={schedules.computer(selOf(c))} variant="inline">{t('zone.see')}</PageLinkTo>;
  return (
    <>
      <Notice>
        {t('zone.does')}
        {m?.all && m.fixed > 0 ? <>{' '}{t('zone.fixed', { count: m.fixed })}{' '}{see}</> : null}
      </Notice>
      {names.length > 0 ? <Notice level="warn">{t('zone.once', { names: listed(names) })}</Notice> : null}
      {m && !m.all ? <Notice level="warn">{t('zone.movingMore')}{' '}{see}</Notice> : null}
      {unread ? <Notice level="warn">{t('zone.movingUnread')}{' '}<Button size="sm" variant="ghost" onPress={again}>{t('zone.again')}</Button></Notice> : null}
    </>
  );
}

/** After Save: the zone stands, and these timers did not follow yet. */
function LeftTimers({ left }: { left: TimersLeft }) {
  const t = useStrings(strings);
  return (
    <div role="status" /* role: what Save left open */>
      <Notice level="warn" block title={t(left.names.length > 0 ? 'zone.saved' : 'zone.savedUnread')}>
        {left.names.length > 0 ? t('zone.left', { names: listed(left.names) }) : t('zone.leftUnknown')}
        {left.names.length > 0 && left.more ? <>{' '}{t('zone.leftMore')}</> : null}
        {' '}{t('zone.leftThen')}
      </Notice>
    </div>
  );
}

/** `ready`: the agent can move its timers, as it says now; if not, `why`, and Save waits. */
function ZoneDrawer({ c, z, open, ready, why, again, onClose, now }: { c: Computer; z: ZoneState; open: boolean; ready: boolean; why: string | undefined; again: (() => void) | undefined; onClose: () => void; now: number }) {
  const t = useStrings(strings);
  const tp = useStrings(pageStrings);
  const subject = subjectOf(c);
  const moves = useMoving(subject, open);
  // Nobody saves before it is said which commands move, or that they could not be read.
  const told = !moves.reading && (moves.moving !== undefined || moves.unread);
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const set = useRunner(useZoneSet(), {
    lock: ZONE_LOCK, pick: (i) => i.computer === c.id, heldBy: zoneHeldBy,
    vars: (i): ZoneVars => ({ ...subject, zone: String(i.zone ?? '') }),
  });
  const [left, setLeft] = useState<TimersLeft | null>(null);
  useEffect(() => { if (!open) { setPicked(undefined); setLeft(null); } }, [open]);
  const value = picked ?? z.zone ?? undefined;
  const dirty = picked !== undefined && picked !== z.zone;
  const offset = value === z.zone ? z.offset : value === undefined ? null : zoneOffset(value, now);
  const close = () => { set.reset(); onClose(); };
  const save = async () => {
    if (!dirty || set.held || !ready || !told) return;
    const r = await set.run({ ...subject, zone: picked });
    if (r.outcome !== 'done') return;
    const open = r.data as TimersLeft | undefined;
    if (open && (open.names.length > 0 || open.more)) setLeft(open);
    else close();
  };
  const unknownThere = set.outcome?.code === 'INVALID_TIMEZONE';
  return (
    <Drawer sign="clock" overlayId="computers-timezone" resizeKey="computers-timezone"
      isOpen={open} onOpenChange={(o) => !o && close()}
      title={t('zone.drawer', { name: c.name || tp('computer.this') })}
      size="sm" dirty={dirty && !left} busy={set.busy}
      {...(set.busy ? {} : { guardParams: ['sel', 'tab', 'win'] })}
      footer={left ? <DrawerCancel variant="primary" label={tp('version.close')} /> :
        <FormFooter dirty={dirty && !set.held} submitDisabled={set.held !== null || !dirty || !ready || !told} busy={set.busy}
          outcome={set.held ? undefined : set.outcome} error={refusal(set.outcome)}
          failedDetail={unknownThere ? t('zone.notThere') : undefined}
          onCheck={async () => { await set.check(); }}
          submitLabel={t('zone.save')} onSubmit={() => void save()} />
      }
    >
      {left ? <LeftTimers left={left} /> : <Stack gap={4}>
        {set.held ? (
          <HeldBand overlayId="computers-timezone-held-stop" text={t('zone.held', { zone: typeof set.held.zone === 'string' ? set.held.zone : '' })}
            readOnly={set.elsewhere !== null} attempt={set.hold} onCheck={set.check} onDismiss={set.dismiss} />
        ) : null}
        {why ? <Notice level="warn">{why}{again ? <>{' '}<Button size="sm" variant="ghost" onPress={again}>{t('zone.again')}</Button></> : null}</Notice> : null}
        <PickField label={t('zone.label')} description={offset === null ? undefined : t('zone.there', { time: zoneClock({ zone: value ?? null, offset }, now) })}>
          {(field) => <ZonePick {...field} value={value} onChange={setPicked} isDisabled={set.busy || set.held !== null} />}
        </PickField>
        <Moves c={c} moves={moves} />
        <Notice>{t('zone.keeps')}</Notice>
      </Stack>}
    </Drawer>
  );
}
