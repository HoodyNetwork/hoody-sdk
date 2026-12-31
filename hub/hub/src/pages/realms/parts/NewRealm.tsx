// New realm: one window. Name and colour, then empty or with computers of the account.
//   - The name is checked against every realm's name, read fresh from the vault on open.
//   - Create: the id is made here (logic.ts mintId), the name is saved first (it is what makes an empty realm exist), the
//     colour is set, then each computer is added once and keeps its other realms (logic.ts engine).
// Nothing is sent twice by itself. An unknown name or computer shows "may have gone through" with Check again, which only
// reads; sending again is a separate press, offered only where a read or a refusal proved that nothing landed. Once Create is
// pressed the form is gone: no second realm from the same press. Made in full, the new realm's own page opens.
import { Band, Beside, Button, ConfirmDialog, Drawer, ErrorDetails, followPageLink, Form, LeaveGuard, ReasonButton, Row, RowNote, TextField, useGo, usePageLink, useServedPageLink, useStrings } from '@kit';
import { RadioGroup } from '@kit/forms/RadioGroup';
import { ComputersPick, PickField } from '@kit/pick';
import { REALM_PALETTE, foldRealmAlias, loadRealms, useRealmCap, useRealms, validateRealmAliases, type RealmColor } from '@core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNewComputer } from '../../computers/links';
import { liveIo, useAllComputers, useNames, useSetRealms } from '../data';
import { inRealm, links } from '../links';
import { checkName, engine, freshId, summary, type Engine, type EngineState, type NameCheck } from '../logic';
import strings from '../strings.en.json';
import { ColourSquares } from './ColourSquares';
import { pickable } from '../account';
import { PickedList } from './PickedList';
import { Results } from './Results';
import s from './realms.module.css';

// The first colour no realm has yet, so the new one stands out in the menu (the first one when all are used).
const freeColor = (taken: readonly string[]): RealmColor => REALM_PALETTE.find((c) => !taken.includes(c)) ?? REALM_PALETTE[0] ?? 'blue';
// Something may have gone through and only this window can check it (the name has no hold anywhere else).
const mayBeOut = (x: EngineState) =>
  x.phase === 'running' || x.name.state === 'unknown' || (x.name.out && x.name.state !== 'saved') || x.items.some((it) => it.state === 'unknown' || it.state === 'sending' || it.sent !== null);
const NAME_PROBLEM: Record<Exclude<NameCheck, { ok: true }>['reason'], 'name.required' | 'name.taken' | 'name.reserved' | 'name.length' | 'name.control' | 'name.rule'> = {
  empty: 'name.required', taken: 'name.taken', reserved: 'name.reserved', length: 'name.length', control: 'name.control', rule: 'name.rule',
};

/** Over the list by itself; over another window (`onMade`) the new realm goes back to it, and nothing is opened. */
export function NewRealm({ onClose, onMade }: { onClose: () => void; onMade?: (id: string) => void }) {
  const t = useStrings(strings);
  const go = useGo();
  const nameRef = useRef<HTMLInputElement>(null);
  const computersPage = useServedPageLink('computers');
  const billing = usePageLink('billing');
  // The account's Realm limit, read again when the window opens. While the API says it is reached nothing starts: the name
  // is the first thing Create saves, and a realm past the limit could take no computer. Nothing starts before this
  // opening's own read has ended; a read that fails or reports no limit closes nothing.
  const cap = useRealmCap();
  const limited = cap.k !== 'none' && cap.reached;
  const [capRead, setCapRead] = useState(false);
  useEffect(() => {
    let on = true;
    const done = () => { if (on) setCapRead(true); };
    loadRealms().then(done, done);
    return () => { on = false; };
  }, []);
  const realms = useRealms();
  const names = useNames();
  const picker = useAllComputers();
  const setRealms = useSetRealms();
  const [name, setName] = useState('');
  const [color, setColor] = useState<RealmColor>(() => freeColor((realms.rows ?? []).map((r) => r.tint)));
  const [from, setFrom] = useState<'empty' | 'with'>('empty');
  const [picked, setPicked] = useState<string[]>([]);
  const [tried, setTried] = useState(false);
  const [noSecure, setNoSecure] = useState(false);
  const [run, setRun] = useState<{ e: Engine; s: EngineState } | null>(null);
  const check = names.state === 'ok' ? checkName(name, names.map, validateRealmAliases, foldRealmAlias) : null;
  const problem = check && !check.ok ? NAME_PROBLEM[check.reason] : undefined;
  // Leaving stops the engine like a realm switch: what is not sent yet stays unsent, except a name write already started.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // Every way out asks while something may be out: another page (LeaveGuard), and the window's own Close, × and Esc, which over
  // another window change no address. Said yes once, the guard is off before the window goes, so nothing asks a second time.
  const [leaving, setLeaving] = useState<{ go: () => void; stay: () => void } | null>(null);
  const [left, setLeft] = useState(false);
  const open = !!run && mayBeOut(run.s);
  const close = () => { if (open) setLeaving({ go: () => setLeft(true), stay: () => undefined }); else onClose(); };
  const closed = useRef(onClose);
  useEffect(() => { closed.current = onClose; });
  useEffect(() => { if (left) closed.current(); }, [left]);
  const fullyDone = !!run && !mayBeOut(run.s) && run.s.phase === 'done' && run.s.name.state === 'saved' && ['ok', 'empty'].includes(summary(run.s).kind);
  const wentFor = useRef<string | null>(null);
  useEffect(() => {
    if (!fullyDone || !run || wentFor.current === run.s.id) return;
    wentFor.current = run.s.id;
    if (onMade) onMade(run.s.id);
    else go(inRealm(links.item(run.s.id), run.s.id));
  }, [fullyDone, run, go, onMade]);

  const rows = picker.rows;
  const chosen = useMemo(() => (from === 'with' ? (rows ?? []).filter((r) => picked.includes(r.id)) : []), [rows, picked, from]);
  // A computer made over this window is picked as soon as the list has it.
  const [made, setMade] = useState<string | null>(null);
  const adding = useNewComputer((id) => { setMade(id); picker.refetch(); }, !run);
  useEffect(() => {
    if (made === null || !rows?.some((r) => r.id === made)) return;
    setPicked((p) => [...new Set([...p, made])]);
    setMade(null);
  }, [made, rows]);
  const colorsById = useMemo(() => new Map((rows ?? []).map((r) => [r.id, r.color])), [rows]);

  const create = () => {
    if (run || !capRead || limited) return;
    if (!check?.ok) {
      setTried(true);
      nameRef.current?.focus();
      return;
    }
    // Every id already known: the switcher's list, every named one, every realm a listed computer carries.
    const known = [...(realms.rows ?? []).map((r) => r.id), ...(names.state === 'ok' ? Object.keys(names.map) : []), ...(rows ?? []).flatMap((r) => r.realms)];
    const id = freshId(known);
    if (!id) return setNoSecure(true);
    const alias = check.alias;
    const free = (m: Readonly<Record<string, string>>) => checkName(alias, m, validateRealmAliases, foldRealmAlias).ok;
    const e = engine({ id, alias, color, rows: chosen, io: liveIo(setRealms, () => mounted.current), free, onChange: (x) => setRun((r) => (r ? { ...r, s: x } : r)) });
    setRun({ e, s: e.state() });
    void e.start();
  };
  // Nothing was sent at all (the name was refused here): the form again, with the names read again.
  const restart = () => { setRun(null); names.retry(); };
  const blocked = !capRead ? t('limit.checking') : limited ? t('limit.reached') : noSecure ? t('noSecure') : from === 'with' && chosen.length === 0 ? t('new.pickOne') : undefined;
  const dirty = !run && (name.trim() !== '' || picked.length > 0);
  return (
    <>
      <LeaveGuard active={open && !left} onBlock={(proceed, reset) => setLeaving({ go: proceed, stay: reset })} />
      <ConfirmDialog
        sign="office"
        overlayId="realm-leave"
        isOpen={leaving !== null}
        onOpenChange={(o) => { if (!o) { leaving?.stay(); setLeaving(null); } }}
        tone="danger"
        title={t('leave.title')}
        body={t('leave.body')}
        confirmIcon="arrow-left"
        confirmLabel={t('leave.go')}
        onConfirm={() => { leaving?.go(); setLeaving(null); }}
      />
      <Drawer
        isOpen
        onOpenChange={(o) => { if (!o) close(); }}
        overlayId="realm-new"
        resizeKey="realm-new"
        scene="realms"
        sign="office"
        height="fit"
        title={t('title')}
        subtitle={t('new.sub')}
        safe={t('new.safe')} safeSign="wallet"
        dirty={dirty}
        guardParams={['win']}
        cancel={run ? t('move.close') : true}
        {...(run ? {} : {
          primary: blocked
            ? <ReasonButton variant="primary" reason={blocked}>{t('create')}</ReasonButton>
            : <Button variant="primary" isDisabled={names.state === 'reading'} onPress={create}>{t('create')}</Button>,
        })}
      >
        {run ? <Results run={run} color={color} colorsById={colorsById} isBrowser onOpen={go} canOpen={computersPage !== null} onRestart={restart} /> : (
          <div className={s.form}>
            {capRead && limited && (
              <Band tone="warn" /* noDetails: the realm list's own answer about the limit; nothing was sent or refused */ actions={cap.upgrade && billing ? <Button size="sm" onPress={() => followPageLink(billing, go)}>{t('limit.upgrade')}</Button> : undefined}>
                {t('limit.band')}
              </Band>
            )}
            <div className={s.pair}>
              <div className={s.field}>
                {/* Enter in the name does what the button does, and nothing while the button is closed. */}
                <Form layout="bare" onSubmit={() => { if (!blocked && names.state !== 'reading') create(); }}>
                  <TextField
                    inputRef={nameRef}
                    label={t('name.label')}
                    placeholder={t('new.example')}
                    value={name}
                    onChange={setName}
                    {...(names.state === 'reading' ? { description: t('names.reading') } : {})}
                    {...(tried && names.state === 'failed' ? { isInvalid: true } : {})}
                    errorMessage={tried && problem ? (check && !check.ok && check.reason === 'reserved' ? t('name.reserved', { word: check.word ?? foldRealmAlias(name.trim()) }) : t(problem)) : undefined}
                    focusOnError
                  />
                </Form>
                {names.state === 'failed' && (
                  <Row gap={2} wrap align="center">
                    <RowNote>{t('names.failedShort')}</RowNote>
                    <Button variant="ghost" size="sm" onPress={names.retry}>{t('names.retry')}</Button>
                    <ErrorDetails error={names.error} mode="button" />
                  </Row>
                )}
              </div>
              <ColourSquares label={t('color.label')} value={color} onChange={setColor} labelOf={(c) => t(`color.${c}`)} />
            </div>
            <RadioGroup
              variant="cards"
              columns={2}
              label={t('new.from')}
              value={from}
              onChange={setFrom}
              options={[
                { value: 'empty', label: t('new.empty'), description: t('new.emptyLine'), picture: 'office' },
                { value: 'with', label: t('new.with'), description: t('new.withLine'), picture: ['computer', 'computer'] },
              ]}
            />
            {from === 'with' && (
              <div className={s.withNames}>
                <PickField label={t('summary.computers')}>
                  {(field) => (
                    <ComputersPick {...field} label={t('summary.computers')} computers={rows && pickable(rows)} values={picked} onChange={setPicked}
                      {...(picker.more ? { more: { state: 'loading' as const } } : {})}
                      {...(picker.error ? { status: { error: picker.error, onRetry: picker.refetch } } : {})}
                      {...(adding.add ? { add: adding.add } : {})} />
                  )}
                </PickField>
                <PickedList label={t('summary.picked')} items={chosen} />
              </div>
            )}
            {from === 'with' && picker.more && <RowNote>{t('pick.more')}</RowNote>}
            {from === 'with' && picker.partial && <RowNote>{t('pick.partial')}</RowNote>}
            {noSecure && <Band tone="danger" /* noDetails: the Hub's own check (no secure context for a fresh id); nothing was sent or refused */>{t('noSecure')}</Band>}
          </div>
        )}
      </Drawer>
      <Beside panel={adding.panel} />
    </>
  );
}
