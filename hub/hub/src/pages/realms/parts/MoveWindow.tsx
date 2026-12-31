// Moving computers between realms: one of a realm (also in another, moved, or taken out), or several into it. The writes and
// their outcomes are move.ts's; a lost answer keeps the window open with Check again.
import { Band, Button, ConfirmDialog, Drawer, ErrorDetails, useStrings } from '@kit';
import { StateWord, type ThingState } from '@kit/look';
import { RadioGroup } from '@kit/forms/RadioGroup';
import { ComputersPick, PickField, RealmHelp, RealmPick } from '@kit/pick';
import { useEffect, useRef, useState } from 'react';
import { liveIo, useSetRealms } from '../data';
import type { Io, PickRow } from '../logic';
import { allDone, anyTracked, anyUnknown, checkMove, itemsOf, placeOf, runMove, stopMove, twinsOf, type MoveItem, type MovePlan, type MoveState } from '../move';
import strings from '../strings.en.json';
import { pickable, type RealmWorld, type Room } from '../account';
import { NewRealm } from './NewRealm';
import { PickedList } from './PickedList';
import s from './realms.module.css';

/** One run of moves on a live page. */
export function useMoves() {
  const set = useSetRealms();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const [items, setItems] = useState<MoveItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const io = (): Io => liveIo(set, () => mounted.current);
  const during = async (work: (io: Io) => Promise<MoveItem[]>): Promise<MoveItem[]> => {
    setBusy(true);
    const out = await work(io());
    if (mounted.current) { setItems(out); setBusy(false); }
    return out;
  };
  return {
    items, busy, io,
    /** Sends what is not done yet; a second press goes on from where the first one ended. */
    run: (rows: readonly PickRow[], plan: MovePlan) => during((x) => runMove(items ?? itemsOf(rows), plan, x, setItems)),
    check: () => during((x) => checkMove(items ?? [], x)),
    /** Lets go of the lost sends; sends nothing. */
    stop: () => during((x) => stopMove(items ?? [], x)),
    /** Back to before the first press: lets go of the lost sends and forgets the run; sends nothing. False: one could not be let go, so
     *  the run stays. */
    restart: async () => {
      const left = items ? await during((x) => stopMove(items, x)) : [];
      if (anyTracked(left)) return false;
      if (mounted.current) setItems(null);
      return true;
    },
  };
}

const TONE: Record<MoveState, ThingState['tone']> = { waiting: 'off', sending: 'soon', done: 'on', changed: 'wait', unread: 'wait', unknown: 'unsure', same: 'wait', stopped: 'off', elsewhere: 'unsure', kept: 'unsure', failed: 'bad', last: 'wait' };

/** How each computer of a run stands; nothing before the first press. While a lost send is tracked it can be let go, after a question. */
export function MoveList({ moves }: { moves: ReturnType<typeof useMoves> }) {
  const t = useStrings(strings);
  const [asking, setAsking] = useState(false);
  const { items, busy } = moves;
  if (!items) return null;
  const tracked = anyTracked(items);
  return (
    <>
      <ul className={s.list} aria-label={t('move.progress')}>
        {items.map((i) => (
          <li key={i.id}>
            <b>{i.name}</b>
            {i.where && <span>{i.where}</span>}
            <StateWord tone={TONE[i.state]} label={t(`move.state.${i.state}`)} />
            {i.error != null && <ErrorDetails error={i.error} mode="button" />}
          </li>
        ))}
      </ul>
      {tracked && (
        <Band tone="warn" /* noDetails: the answer was lost; Check again reads */
          actions={<Button size="sm" isDisabled={busy} onPress={() => setAsking(true)}>{t('move.stop')}</Button>}>
          {t(anyUnknown(items) ? 'move.unknown' : items.some((i) => i.state === 'kept') ? 'move.kept' : 'move.same')}
        </Band>
      )}
      {items.some((i) => i.state === 'elsewhere') && <Band tone="warn" /* noDetails: another page's send, not a refusal */>{t('move.elsewhere')}</Band>}      <ConfirmDialog
        overlayId="realm-move-stop"
        isOpen={asking && tracked && !busy}
        onOpenChange={(o) => { if (!o) setAsking(false); }}
        sign="clock"
        title={t('move.stopTitle')}
        body={t('move.stopBody')}
        confirmLabel={t('move.stop')}
        onConfirm={() => { setAsking(false); void moves.stop(); }}
      />
    </>
  );
}

export const realmChoices = (world: RealmWorld, not: string) => world.rooms?.filter((r) => r.id !== not).map((r) => ({ id: r.id, name: r.name, ...(r.tint ? { color: r.tint } : {}), computers: r.computers?.length ?? null }));

export function MoveWindow({ world, room, computer, onClose }: { world: RealmWorld; room: Room; computer: PickRow; onClose: () => void }) {
  const t = useStrings(strings);
  const [start] = useState(computer);
  // Another computer has this name: the window says where this one is.
  const twin = twinsOf(world.picker.rows ?? []).has(start.id);
  const shared = start.realms.length > 1;
  const [how, setHow] = useState<'also' | 'move' | 'out'>('also');
  const [to, setTo] = useState<string>();
  const [making, setMaking] = useState(false);
  const moves = useMoves();
  const target = world.rooms?.find((r) => r.id === to)?.name ?? '';
  const inIt = new Set(start.realms);
  const names = { name: start.name, realm: room.name, to: target };
  const send = () => {
    const plan = how === 'also' ? { to } : how === 'move' ? { from: room.id, to } : { from: room.id };
    void moves.run([start], plan).then((r) => { if (allDone(r)) onClose(); });
  };
  const unknown = moves.items !== null && anyUnknown(moves.items);
  const says = how === 'out' ? t('move.saysOut', names) : !to ? '' : t(how === 'also' ? 'move.saysAlso' : 'move.saysMove', names);
  return (<>
    <Drawer
      isOpen
      onOpenChange={(o) => { if (!o) onClose(); }}
      overlayId="realm-move"
      resizeKey="realm-move"
      scene="computer"
      sign="computer"
      height="fit"
      title={t('move.title', names)}
      subtitle={twin && placeOf(start) ? t('move.where', { place: placeOf(start) }) : t('move.sub')}
      safe={t('move.safe')} safeSign="wallet"
      dirty={to !== undefined && moves.items === null}
      busy={moves.busy}
      {...(moves.busy ? {} : { guardParams: ['win'] })}
      cancel={moves.items ? t('move.close') : true}
      primary={unknown
        ? <Button variant="primary" busy={moves.busy} onPress={() => void moves.check().then((r) => { if (allDone(r)) onClose(); })}>{t('items.check')}</Button>
        : <Button variant="primary" busy={moves.busy} isDisabled={how !== 'out' && !to} onPress={send}>{t(how === 'also' ? 'move.goAlso' : how === 'move' ? 'move.goMove' : 'move.goOut')}</Button>}
    >
      <div className={s.form}>
        <RadioGroup
          variant="cards"
          columns={2}
          label={t('move.how')}
          value={how}
          onChange={setHow}
          isDisabled={moves.busy || moves.items !== null}
          options={[
            { value: 'also', label: t('move.also'), description: t('move.alsoLine', names), picture: ['computer', 'computer'] },
            { value: 'move', label: t('move.move'), description: t('move.moveLine', names), picture: 'computer' },
            ...(shared ? [{ value: 'out' as const, label: t('move.out'), description: t('move.outLine', names), picture: 'office' as const }] : []),
          ]}
        />
        {how !== 'out' && (
          <div className={s.field}>
            <PickField label={t('move.to')} help={<RealmHelp about="computer" />}>
              {(field) => <RealmPick {...field} label={t('move.to')} realms={realmChoices(world, room.id)?.map((r) => (how === 'also' && inIt.has(r.id) ? { ...r, disabledReason: t('move.already', { name: start.name }) } : r))} value={to} onChange={setTo} add={{ onPress: () => setMaking(true) }} isDisabled={moves.busy || moves.items !== null} />}
            </PickField>
          </div>
        )}
        {says && <p className={s.quiet} role="status">{says}</p>}
        <MoveList moves={moves} />
      </div>
    </Drawer>
    {making && <NewRealm onClose={() => setMaking(false)} onMade={(id) => { setTo(id); setMaking(false); }} />}
  </>);
}

export function AddWindow({ world, room, onClose }: { world: RealmWorld; room: Room; onClose: () => void }) {
  const t = useStrings(strings);
  const [picked, setPicked] = useState<string[]>([]);
  const moves = useMoves();
  const outside = world.picker.rows?.filter((c) => !c.realms.includes(room.id));
  const chosen = outside?.filter((c) => picked.includes(c.id)) ?? [];
  // What the button would send: the picked ones still to be had (one can go, or join elsewhere, meanwhile), then those not done yet.
  const togo = moves.items ? moves.items.filter((i) => i.state !== 'done').length : chosen.length;
  const unknown = moves.items !== null && anyUnknown(moves.items);
  return (
    <Drawer
      isOpen
      onOpenChange={(o) => { if (!o) onClose(); }}
      overlayId="realm-add"
      resizeKey="realm-add"
      scene="computer"
      sign="computer"
      height="fit"
      title={t('add.title')}
      subtitle={t('add.sub', { realm: room.name })}
      safe={t('add.safe')} safeSign="wallet"
      dirty={chosen.length > 0 && moves.items === null}
      busy={moves.busy}
      {...(moves.busy ? {} : { guardParams: ['win'] })}
      cancel={moves.items ? t('move.close') : true}
      primary={unknown
        ? <Button variant="primary" busy={moves.busy} onPress={() => void moves.check().then((r) => { if (allDone(r)) onClose(); })}>{t('items.check')}</Button>
        : <Button variant="primary" busy={moves.busy} isDisabled={togo === 0} onPress={() => void moves.run(chosen, { to: room.id }).then((r) => { if (allDone(r)) onClose(); })}>{togo ? t('add.go', { count: togo }) : t('add.none')}</Button>}
    >
      <div className={s.form}>
        <div className={s.withNames}>
          <PickField label={t('summary.computers')}>
            {(field) => <ComputersPick {...field} label={t('summary.computers')} computers={outside && pickable(outside)} values={picked} onChange={setPicked} isDisabled={moves.busy || moves.items !== null}
              {...(world.picker.more ? { more: { state: 'loading' as const } } : {})}
              {...(world.picker.error ? { status: { error: world.picker.error, onRetry: world.picker.refetch } } : {})} />}
          </PickField>
          {/* Once pressed, each of them stands in the list below with how it went. */}
          {moves.items === null && <PickedList label={t('summary.picked')} items={chosen} />}
        </div>
        <MoveList moves={moves} />
      </div>
    </Drawer>
  );
}