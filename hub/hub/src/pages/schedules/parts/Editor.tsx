// The Edit drawer of a saved schedule (a new one has its own window: New.tsx). The command is never loaded (empty keeps the saved
// one). The preview is computed from the fields themselves (logic.nextRuns), so it can never disagree with them; the kit is asked
// only for what that cannot read.
import {
  Band, ConfirmDialog, useWipeOn, Drawer, Form, FormFooter, FormSection, NumberField, RowNote, TextButton, TextField, When, normalizeTime, useStrings,
  type OutcomeLike, type Option,
} from '@kit';
import { hostEnv } from '@core';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useDescribe } from '../data';
import {
  type Draft, EVERY, MAX_COMMAND, MAX_NAME, type Kit, type Preset, type Preview, type SchedRow, badExpr, draftExpr, draftFrom, nextRuns, problem, storedName,
} from '../logic';
import strings from '../strings.en.json';
import { DayPicker } from './DayPicker';
import { Choice } from './Choice';
import { AtTime } from './Times';
import s from './Window.module.css';
import { type Zone, exprText, labelText, listedRun, pad, ruleZone, saveRefused } from './words';

export interface EditorProps {
  target: SchedRow;
  now: number;
  zone: Zone;
  busy: boolean;
  /** Why it can't be saved now (deleted meanwhile, its computer does not run), as the page's Band: Save off, the text kept. */
  lost?: ReactNode;
  outcome: OutcomeLike | undefined;
  /** Check again; none for an earlier save no read can confirm. */
  onCheck?: () => void;
  checking: boolean;
  /** A check found nothing: the person may release the held save and edit again. */
  stuck?: boolean;
  /** An earlier send of this save's lock is held (READ_BACK_FIRST): Check can't confirm it, so the person may release it.
   *  For a cron edit that is this entry's lock (a save or turning it on or off); for a web request's time, an earlier
   *  save of it. */
  earlier?: boolean;
  /** Releases exactly the held save `held` named when the question was opened (nothing when another took its place). */
  onForget?: (held: unknown) => void;
  /** The held save shown now (any value naming it: the page's record of that send); a change closes an open question. */
  held?: unknown;
  askOnOpen?: boolean;
  onSave: (draft: Draft, expr: string, row: SchedRow) => void;
  onClose: () => void;
}

const KINDS: Preset['k'][] = ['every', 'hourly', 'daily', 'weekdays', 'weekly', 'monthly', 'reboot', 'custom'];

type Shown = { kind: 'runs'; runs: number[]; never: boolean } | { kind: 'error'; text: string } | { kind: 'text'; text: string } | { kind: 'wait' } | null;

/** Edit the schedule and preview upcoming runs in the computer’s time zone. */
export function Editor({ target, now, zone, busy, lost, outcome, onCheck, checking, stuck, earlier, onForget, held, askOnOpen, onSave, onClose }: EditorProps) {
  const t = useStrings(strings);
  // The row as it was when the editor opened: the draft starts from it and the save names its revision, so a poll that
  // brings a newer revision (someone else's edit) never authorizes this draft over it. A newer revision shows a band and
  // stops Save (`changed`); the person closes and opens the editor again to edit the new version.
  const [row] = useState<SchedRow>(() => target);
  const rev = (r: SchedRow): string => (typeof r.ref.revision === 'string' ? r.ref.revision : '');
  // A row opened without a revision is changed as soon as a read gives it one (the draft was made without it, and its save
  // could not name it), and, while neither has one, when its schedule, name or stored command read differently.
  const changed = rev(target) !== rev(row) || (rev(row) === '' && (target.sched.expr !== row.sched.expr || storedName(target) !== storedName(row) || (target.ref.cmd ?? null) !== (row.ref.cmd ?? null)));
  // Allowing another save lets the held one go: asked once more (the band's text is the warning, the question the second step).
  // The question keeps the held save it was opened for; it closes when that save is no longer the one shown (cleared, or another
  // took its place), so a confirm never lets a later send go.
  const [allowAsk, setAllowAsk] = useState<{ held: unknown } | null>(() =>
    askOnOpen && (stuck || earlier) && held !== undefined ? { held } : null,
  );
  const shownHeld = stuck || earlier ? held : undefined;
  const showsBand = !!(stuck || earlier);
  useEffect(() => {
    setAllowAsk((a) => (a && (!showsBand || a.held !== shownHeld) ? null : a));
  }, [showsBand, shownHeld]);
  const nameBox = useRef<HTMLInputElement>(null);
  const cmdBox = useRef<HTMLInputElement>(null);
  const exprBox = useRef<HTMLInputElement>(null);
  const kit: Kit = row.src === 'curl' ? 'curl' : 'cron';
  // The stored name only: an unnamed entry's label (its command's basename) is not a name, and saving it would give one.
  const name0 = storedName(row);
  const initial = useMemo(() => draftFrom(row, name0), [row, name0]);
  const [draft, setDraft] = useState<Draft>(initial);
  // Opened with its expression out of range (the list marks it Invalid schedule): read once, at open.
  const [openedBroken] = useState(() => initial.kind === 'custom' && badExpr(initial.custom));
  useEffect(() => {
    // A saved line the computer can never run opens on the field that says why, not on its valid name.
    if (openedBroken) exprBox.current?.focus();
  }, [openedBroken]);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  // The typed command may hold a secret: a context end clears it.
  useWipeOn(() => setDraft((d) => ({ ...d, command: '' })));
  const time0 = `${pad(initial.hour)}:${pad(initial.minute)}`;
  const [timeText, setTimeText] = useState(time0);
  // The Command field's own error waits for the field's first edit: typing a name never puts an error on a field the
  // person has not reached yet (the footer says what Create waits for until then).
  const [commandEdited, setCommandEdited] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const expr = draftExpr(kit, draft);
  const problemKey = problem(kit, draft, false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  // The form holds work: its fields, or a time typed but not yet a time (kept apart from the draft until it reads as one).
  const formWork = dirty || timeText !== time0;
  const discardForm = () => {
    setDraft(initial);
    setTimeText(time0);
    setCommandEdited(false);
    setSubmitted(false);
  };
  const pending = outcome?.kind === 'pending';
  const locked = busy || pending;

  // What the fields mean, read here. Only an expression with names or macros asks the kit, and so does any expression
  // while the computer's offset is not known: its runs are on the computer's clock, which cannot be guessed here (never
  // computed as if it were UTC). The field checks need no clock.
  const offsetKnown = zone.offset !== null;
  const parsed: Preview | null = useMemo(() => (expr && kit === 'cron' && expr !== '@reboot' ? nextRuns(expr, now, zone.offset ?? 0, 5) : null), [expr, kit, now, zone.offset]);
  const local: Preview | null = parsed && (offsetKnown || !parsed.ok) ? parsed : null;
  const describe = useDescribe();
  const [remote, setRemote] = useState<Shown>(null);
  const askKit = !!expr && kit === 'cron' && expr !== '@reboot' && parsed !== null && (parsed.ok ? !offsetKnown : parsed.field === null);
  useEffect(() => {
    if (!askKit || !expr) {
      setRemote(null);
      return;
    }
    setRemote({ kind: 'wait' });
    let live = true;
    const id = setTimeout(() => {
      void describe(expr).then((p) => {
        if (!live) return;
        if (!p) setRemote({ kind: 'text', text: t('ed.previewFail') });
        else if (p.error) setRemote({ kind: 'error', text: t('pv.shape') });
        else setRemote({ kind: 'runs', runs: p.next.slice(0, 5), never: !!p.never });
      });
    }, 350);
    return () => {
      live = false;
      clearTimeout(id);
    };
    // describe is a fresh function each render; the expression is the only input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askKit, expr]);

  const fieldError = (f: NonNullable<Extract<Preview, { ok: false; field: string }>['field']>, min: number, max: number): string =>
    f === 'weekday' ? t('pv.errWeekday') : t('pv.err', { field: t(`pv.f.${f}` as 'pv.f.hour'), min, max });
  const shown: Shown = (() => {
    // Nothing changed yet: the run the list names. A new time is read once it is saved.
    if (kit === 'curl') return !dirty && 'at' in row.next ? { kind: 'runs', runs: [row.next.at], never: false } : { kind: 'text', text: t('e.checkedOnSave') };
    if (!expr) return { kind: 'text', text: t('e.incomplete') };
    if (expr === '@reboot') return { kind: 'text', text: t('p.reboot') };
    if (local?.ok) return { kind: 'runs', runs: local.runs, never: local.never };
    if (local && !local.ok && local.field !== null) return { kind: 'error', text: fieldError(local.field, local.min, local.max) };
    return remote;
  })();
  const exprError = shown?.kind === 'error' && draft.kind === 'custom' ? shown.text : undefined;

  // A typed expression in words ("Every 15 minutes"), above its next runs; none for shapes it cannot name.
  // A preset says itself the same way ("Every Monday at 03:30"), so the plate never just repeats its own heading.
  const said = draft.kind === 'custom' ? draft.custom : (expr ?? '');
  const meaning = said ? exprText(t, kit, said, ruleZone(zone, row, now)) : null;
  const title = t('ed.title.edit', { name: labelText(t, row.label) });
  const kindOptions: Option<Preset['k']>[] = KINDS.filter((k) => !(k === 'reboot' && kit === 'curl')).map((k) => ({ value: k, label: t(`ed.k.${k}`) }));
  const needsTime = draft.kind === 'daily' || draft.kind === 'weekdays' || draft.kind === 'weekly' || draft.kind === 'monthly';
  // A field's error waits for a change or a submit press. Command also stays marked once typed and erased.
  const err = (k: typeof problemKey) => (problemKey === k && (k === 'command' ? commandEdited || submitted || (dirty && draft.command !== '') : dirty || submitted) ? t(k === 'name' ? 'e.badName' : k === 'command' ? 'e.badCmd' : k === 'curl' ? 'e.curlFields' : 'e.needWhen') : undefined);
  const onTime = (v: string) => {
    setTimeText(v);
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(normalizeTime(v));
    if (m) set({ hour: Number(m[1]), minute: Number(m[2]) });
  };
  const timeBad = needsTime && !/^([01]\d|2[0-3]):([0-5]\d)$/.test(normalizeTime(timeText));
  const canSave = problemKey === null && !timeBad && shown?.kind !== 'error' && !changed && !lost;
  const submitForm = () => {
    if (locked || changed || lost) return;
    if (!canSave || !expr) {
      setSubmitted(true);
      if (problemKey === 'command') {
        setCommandEdited(true);
        cmdBox.current?.focus();
      } else if (problemKey === 'name') {
        nameBox.current?.focus();
      } else if (draft.kind === 'custom' && (exprError || problemKey === 'curl')) {
        exprBox.current?.focus();
      }
      return;
    }
    onSave(draft, expr, row);
  };
  const saveCode = outcome?.kind === 'failed' ? (outcome.code ?? '') : '';
  const failedDetail = outcome?.kind === 'failed'
    ? saveRefused(t, saveCode)
    : undefined;
  // In the browser Save stands in the foot from the start; it is off, with its reason, until something is changed.
  const web = hostEnv().browserPage === true;
  const touched = formWork || busy || !!outcome;
  const showEditFooter = web || touched;

  const form = (
    <Form onSubmit={submitForm} busy={busy} lockFields={false} {...(outcome ? { outcome } : {})} {...(onCheck ? { onCheck } : {})}>
      <div className={s.blocks}>
          {!pending && (lost ?? null)}
          {changed && !lost && !pending && <Band tone="warn" size="table" /* noDetails: a newer revision read by the poll, not a rejection; Save stays off until the editor is reopened */>{t('ed.changed')}</Band>}
          {(stuck || earlier) && onForget && (
            <Band tone="warn" size="table" actions={<TextButton onPress={() => setAllowAsk({ held: shownHeld })}>{t('ed.stuck.go')}</TextButton>}>
              {t(earlier ? (kit === 'curl' ? 'ed.earlierCurl' : 'ed.earlier') : 'ed.stuck')}
            </Band>
          )}
          <FormSection label={title}><div className={s.blocks}>
            <TextField label={t('e.name')} {...(kit === 'curl' ? { description: t('ed.nameFixed') } : {})} value={draft.name} onChange={(v) => set({ name: v })} placeholder={t('ed.name.ph')} maxLength={MAX_NAME + 1} errorMessage={err('name')} isDisabled={kit === 'curl' || busy} isReadOnly={pending} inputRef={nameBox} />
            {kit === 'cron' && (
              <TextField
                label={t('e.cmd')}
                description={t('e.cmdKeep')}
                value={draft.command}
                onChange={(v) => { setCommandEdited(true); set({ command: v }); }}
                placeholder={t('e.keepCmd')}
                mono
                maxLength={MAX_COMMAND + 1}
                isDisabled={busy}
                isReadOnly={pending}
                inputRef={cmdBox}
                errorMessage={err('command')}
              />
            )}
          </div></FormSection>
          <FormSection label={t('e.when')}>
            <div className={s.pair}>
              {/* Eight kinds of schedule: one list, never a stack of radios. */}
              <Choice label={t('e.when')} options={kindOptions} value={draft.kind} onChange={(k) => set({ kind: k })} isDisabled={locked} errorMessage={err('when')} />
                {draft.kind === 'every' && (
                  <Choice
                    label={t('e.everyN')}
                    options={EVERY.map((n) => ({ value: String(n), label: t('dur.min', { count: n }) }))}
                    value={String(draft.every)}
                    isDisabled={locked}
                    onChange={(v) => set({ every: Number(v) })}
                  />
                )}
                {draft.kind === 'hourly' && <NumberField label={t('e.minute')} minValue={0} maxValue={59} value={draft.minute} isDisabled={locked} onChange={(v) => set({ minute: Number.isFinite(v) ? v : 0 })} />}
                {needsTime && <AtTime label={t('ed.time')} value={timeText} isDisabled={locked} onChange={onTime} errorMessage={timeBad ? t('ed.timeErr') : undefined} />}
                {draft.kind === 'monthly' && <NumberField label={t('e.dom')} minValue={1} maxValue={31} value={draft.dom} isDisabled={locked} onChange={(v) => set({ dom: Number.isFinite(v) ? v : 1 })} />}
            {draft.kind === 'weekly' && (
              <div className={s.wide}><DayPicker selected={draft.days} isDisabled={locked} onChange={(next) => set({ days: next })} /></div>
            )}
            {draft.kind === 'custom' && (
              <div className={s.wide}><TextField
                label={t('e.expr')}
                description={kit === 'curl' ? t('e.exprCurl') : t('e.exprCron')}
                placeholder={kit === 'curl' ? t('e.exprPhCurl') : t('e.exprPh')}
                value={draft.custom}
                onChange={(v) => set({ custom: v })}
                inputRef={exprBox}
                isDisabled={busy}
                isReadOnly={pending}
                mono
                errorMessage={exprError ?? err('curl')}
              /></div>
            )}
            </div>
          </FormSection>
        {/* What the schedule means and when it runs next, re-read as the fields change and announced politely. */}
        <div aria-live="polite">
          {shown?.kind === 'error' ? (
            // When the expression field already shows the error, omit a duplicate preview error band.
            exprError ? null : <RowNote>{shown.text}</RowNote>
          ) : (
            // Whose clock the times are on stands under the title, as in the inspector.
            <div className={s.outcome}>
              <div className={s.field}>
                <strong className={s.label}>{t('pv.runs')}</strong>
                {shown?.kind === 'runs' && !shown.never && <RowNote>{`${meaning ?? t('pv.runsLead')} · ${kit === 'curl' ? t('tip.zoneUtc') : offsetKnown ? t('tip.zoneSystem') : t('pv.zoneMine')}`}</RowNote>}
              </div>
              {shown?.kind === 'runs' ? (
                shown.never ? (
                  <RowNote>{t('pv.never')}</RowNote>
                ) : (
                  <ul className={s.runs} aria-label={t('pv.runs')}>
                    {shown.runs.map((at) => {
                      const r = listedRun(at, now, zone);
                      return <li key={at}><strong><When at={at} text={r.value} /></strong><span>{r.label}</span></li>;
                    })}
                  </ul>
                )
              ) : (
                <RowNote>{shown?.kind === 'text' ? shown.text : t('ed.previewWait')}</RowNote>
              )}
            </div>
          )}
        </div>
      </div>
    </Form>
  );

  return (
    <Drawer sign="schedule" resizeKey="schedules-editor" className={s.window}
      isOpen
      onOpenChange={(o) => !o && onClose()}
      title={title}
      subtitle={kit === 'curl' ? t('ed.sub.curl') : t('ed.sub.cron')}
      height="fit"
      size="lg"
      // Closing asks while it would drop what was typed.
      dirty={formWork}
      {...(busy || checking ? {} : { guardParams: ['edit'] })}
      busy={busy}
      {...(showEditFooter
        ? {
            footer: (
              <FormFooter
                dirty={formWork}
                requireDirty={!touched}
                explain={web}
                onDiscard={discardForm}
                submitDisabled={!canSave}
                busy={busy}
                {...(outcome ? { outcome } : {})}
                {...(failedDetail ? { failedDetail } : {})}
                pendingDetail={t('ed.pendingDetail')}
                {...(onCheck ? { onCheck } : {})}
                checking={checking}
                submitLabel={outcome?.kind === 'failed' ? t('ed.saveAgain') : t('ed.save')}
                onSubmit={submitForm}
              />
            ),
          }
        : {})}
    >
      {form}
      <ConfirmDialog sign="schedule" overlayId="schedules-allow-again" confirmIcon="x"
        isOpen={allowAsk !== null && !!onForget && showsBand && allowAsk.held === shownHeld}
        onOpenChange={(o) => !o && setAllowAsk(null)}
        title={t('ed.stuck.go')}
        body={t('ed.stuck.body')}
        confirmLabel={t('ed.stuck.go')}
        tone="danger"
        onConfirm={() => {
          const a = allowAsk;
          setAllowAsk(null);
          if (a) onForget?.(a.held);
        }}
      />
    </Drawer>
  );
}
