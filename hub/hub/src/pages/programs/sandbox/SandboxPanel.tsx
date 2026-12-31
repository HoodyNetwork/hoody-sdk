// The sandbox shows the saved policy above the runtime checks.
// Unconfined warnings lead. System programs are read-only and temporary programs have no panel.
//
// Saves (data.ts) settle here once they reached the computer, or may have: a core-held save (5xx, timeout,
// network) and an unclear refusal (a 400 with no readable text, which core has already let go of: this panel
// keeps it, for this tab, until a status read shows the sent block or the person lets it go) both block every
// further send for the program until settled.
import { useChangesVersion, useCurrentComputer } from '@core';
import { AnatomySection, Band, Button, CodeBlock, ConfirmDialog, Disclosure, Facts, IdChip, OutcomeBanner, Row, RowNote, Stack, StatusPill, TextButton, Verdict, VerdictMark, useStopQuestion, useStrings, type StringKey } from '@kit';
import { useEffect, useRef, useState } from 'react';
import { stateTest, type Row as ProgramRow } from '../logic';
import { opsStore, useOps } from '../parts/ops';
import { editBusy, editStore, useEditAttempts } from '../parts/edit';
import { removeBusy, removeStore, useRemoveAttempts } from '../parts/remove';
import { fingerprint, owesInbound, restricts, type HostSupport } from './block';
import { lifecycleBusy, opKey } from './busy';
import { Line } from './Line';
import { checkHold, dismissHold, proofOf, readStatusFresh, refreshStatus, sandboxHold, save, useHost, usePart, useStatus, type SaveOutcome } from './data';
import { isDriftLine, isUnconfinedLine, missingFor, type SandboxStatus } from './model';
import { getNote, noteSession, putNote, swapNote, useNotesVersion, type Shown } from './notes';
import { SandboxEditor, type SentOutcome } from './SandboxEditor';
import css from './SandboxFields.module.css';
import strings from './strings.en.json';
import { blockGroups, longLines, partsText } from './words';

type Key = StringKey<typeof strings>;
export { resetSandboxNotesForTests } from './notes';

/** What a Dismiss warning was opened for: the core hold it showed, or the unclear note (by its token). */
type Asked = { hold: string } | { seq: number };

/** `onRestart` is the program's own whole Restart (the page's press path; a sent press answers with its outcome);
 *  `restartHeld` is true while its actions wait (a send of it held, or a sandbox change still out), as for the
 *  header's Restart. */
export function SandboxPanel({ computer = '', row, initialWindow, onRestart, restartHeld = false }: { computer?: string; row: ProgramRow; initialWindow?: string; onRestart?: () => void | Promise<string | undefined>; restartHeld?: boolean }) {
  const t = useStrings(strings);
  const target = useCurrentComputer();
  const part = usePart();
  useChangesVersion();
  useNotesVersion();
  const ops = useOps();
  const removes = useRemoveAttempts();
  const edits = useEditAttempts();
  const saved = row.scope !== 'temporary';
  const status = useStatus(row.id, target, saved && !!target);
  const host = useHost(target, saved);
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [askRestart, setAskRestart] = useState(false);
  const at = `${part}|${row.key}`;
  const shown = getNote(at);
  const previous = useRef(at);
  // A switch of account, realm, computer or program closes the editor and any warning (opened for another one).
  useEffect(() => {
    if (previous.current === at) return;
    previous.current = at;
    setOpen(false);
    setAskRestart(false);
  }, [at]);
  // Wait for this program’s policy before opening the requested editor. A held action consumes
  // the request too, so settling it later cannot bring up a drawer unexpectedly.
  const [landing] = useState(initialWindow);
  const [removeOnOpen, setRemoveOnOpen] = useState(false);
  const requested = useRef(landing === 'sandbox' || landing === 'sandbox-remove' ? at : null);
  // The program runs now (never a system program: view only). A save that settles while it runs says so once, in
  // its note, decided then: whether a later start or restart has picked the policy up is not something this page
  // can tell, so the note never claims either way afterwards. Restart now is offered only while a restart is
  // possible now, and its question closes when that ends.
  const runningNow = row.scope !== 'system' && stateTest(row, 'running');
  const canRestartNow = !!onRestart && row.can.restart && runningNow;
  useEffect(() => {
    if (askRestart && !canRestartNow) setAskRestart(false);
  }, [askRestart, canRestartNow]);
  // Read when a save or a Check settles, not when it started (an overview refresh may land during its reads): the
  // latest render's state of the same program. One that settles after a switch to another program has only the
  // state it started with. A state the computer did not report counts as running here: the note then offers a
  // restart, which asks first, rather than claiming the save is already in use.
  const settleRunning = row.scope !== 'system' && (runningNow || row.state === 'unknown');
  const live = useRef({ at, running: settleRunning });
  live.current = { at, running: settleRunning };
  const runningAt = (forAt: string, started: boolean) => (live.current.at === forAt ? live.current.running : started);
  // False once this panel is left: a Re-apply still reading then sends nothing.
  const isHere = useRef(true);
  useEffect(() => {
    isHere.current = true;
    return () => {
      isHere.current = false;
    };
  }, []);

  const hold = saved ? sandboxHold(row.id, target) : undefined;
  const unclear = shown?.outcome.kind === 'unclear' ? shown : null;
  // The Stop tracking warning belongs to what it was opened for (the kit's one rule, useStopQuestion): this program's
  // hold by its token, else this tab's unclear note by its number. Another one in its place, or none, closes it.
  const stopFor = hold?.hold !== undefined ? `hold:${hold.hold}` : unclear ? `seq:${unclear.seq}` : undefined;
  const stop = useStopQuestion(stopFor === undefined ? undefined : `${at}\n${stopFor}`, saved && stopFor !== undefined);
  const lifeBusy = lifecycleBusy(target, ops.get(opKey(part, row.key)), row.key, row.id) ||
    removeBusy(removes.get(opKey(part, row.key))) || editBusy(edits.get(opKey(part, row.key)));
  const blocked = !!hold || !!unclear || lifeBusy;
  useEffect(() => {
    if (!requested.current) return;
    if (requested.current === at && saved && row.scope !== 'system' && target && !blocked) {
      if (status.isPending && !status.data) return;
      if (status.data) {
        setRemoveOnOpen(landing === 'sandbox-remove' && !!status.data.configured);
        setOpen(true);
      }
    }
    requested.current = null;
  }, [at, saved, row.scope, target, blocked, status.data, status.isPending, landing]);
  const [restartAsk] = useState(landing === 'sandbox-restart' && shown?.outcome.kind === 'saved' && shown.wasRunning && !shown.reapply && canRestartNow && !restartHeld);
  useEffect(() => {
    if (restartAsk) setAskRestart(true);
  }, [restartAsk]);
  if (!saved) return null;
  const name = row.name || t('sb.title');
  // The same, read live (not from this render): a send checks it again after its fresh read.
  const blockedNow = () =>
    !!sandboxHold(row.id, target) || getNote(at)?.outcome.kind === 'unclear' || lifecycleBusy(target, opsStore.get(opKey(part, row.key)), row.key, row.id) ||
    removeBusy(removeStore.get(opKey(part, row.key))) || editBusy(editStore.get(opKey(part, row.key)));

  // Every write names the partition and program it was made for (`at` when the action started).
  // `sess`: the session the save began in (noteSession() before its read); a save of an ended session writes nothing.
  const take = (s: SentOutcome, sess: number, reapply = false) => {
    if (!putNote(at, { ...s, ...(reapply ? { reapply } : {}), ...(s.outcome.kind === 'saved' && runningAt(at, settleRunning) ? { wasRunning: true } : {}) }, sess)) return;
    setOpen(false);
    if (s.outcome.kind === 'saved' || s.outcome.kind === 'savedNotApplied') void refreshStatus();
  };

  const st = status.data ?? null;
  // Re-apply sends exactly the stored block as a FRESH read returns it (never a block rebuilt here), and only while
  // that block is the failed save's own (the fingerprint the note names): anything else stored since sends nothing
  // and says so. A failed removal has none to send: the daemon re-applies only an effective policy, so its text
  // says what to do. There is no compare-and-swap on the route; the read just before the send is the condition.
  // While the status is unreadable (a malformed answer), the failed save's own note still offers Re-apply: the
  // press reads fresh and sends nothing unless that read shows the block.
  const again =
    shown?.outcome.kind === 'savedNotApplied' && shown.sentBlock && restricts(shown.sentBlock) && fingerprint(shown.sentBlock) === shown.sentFp && (!st || fingerprint(st.configured) === shown.sentFp)
      ? shown
      : null;
  const reapply = async () => {
    if (!target || !again || blocked || busy) return;
    const from = again.seq;
    const sess = noteSession();
    setBusy(true);
    const got = await readStatusFresh(row.id, target, { own: true });
    // The page was left, or shows another program: nothing is sent, and the failed save's note keeps its Re-apply.
    if (!isHere.current || live.current.at !== at) {
      setBusy(false);
      return;
    }
    const stored = got?.status?.configured ?? null;
    if (!got || !got.status || !stored || !restricts(stored) || fingerprint(stored) !== again.sentFp || blockedNow()) {
      setBusy(false);
      const changed = !!got?.status && fingerprint(got.status.configured) !== again.sentFp;
      // Nothing readable (a failed or malformed read): the failed save stays, with Re-apply, and says not sent.
      if (!got?.status) swapNote(at, from, { ...again, reapplyReadFailed: true }, sess);
      if (changed) {
        swapNote(at, from, { outcome: { kind: 'refused', text: '', tooLarge: false }, sentFp: again.sentFp, sentBlock: again.sentBlock, beforeFp: again.beforeFp, reapplyChanged: true }, sess);
        void refreshStatus();
      }
      return;
    }
    const out = await save({ id: row.id, block: stored, beforeFp: again.sentFp, target });
    setBusy(false);
    take({ outcome: out, sentFp: again.sentFp, sentBlock: stored, beforeFp: again.sentFp }, sess, true);
  };

  const onCheck = async () => {
    if (!target || checking) return;
    setChecking(true);
    // The note this Check started from: a newer outcome that came meanwhile is never replaced.
    const from = shown?.seq;
    const sess = noteSession();
    const carried = (o: SaveOutcome, base: Pick<SentOutcome, 'sentFp' | 'beforeFp' | 'sentBlock'>, note?: Shown['note']) =>
      swapNote(at, from, { outcome: o, ...base, ...(shown?.reapply ? { reapply: true } : {}), ...(note ? { note } : {}), ...(o.kind === 'saved' && runningAt(at, settleRunning) ? { wasRunning: true } : {}) }, sess);
    try {
      if (hold) {
        // The block is this tab's only when its note names the same send (another tab's hold reads as own too).
        const sentFp = hold.identity?.sentFp ?? '';
        const base = { sentFp, beforeFp: hold.identity?.beforeFp ?? '', sentBlock: shown && shown.sentFp === sentFp ? shown.sentBlock : null };
        const v = await checkHold({ id: row.id, target }, hold);
        if (v === 'applied') carried({ kind: 'saved' }, base);
        else if (v === 'savedNotApplied') carried({ kind: 'savedNotApplied', text: '' }, base);
        else carried({ kind: 'pending', hold: hold.hold }, base, v === 'readFailed' ? 'readFailed' : v === 'storedUnconfirmed' ? 'storedUnconfirmed' : 'stillUnknown');
        if (v === 'applied' || v === 'savedNotApplied') void refreshStatus();
      } else if (unclear) {
        const got = await readStatusFresh(row.id, target);
        const base = { sentFp: unclear.sentFp, beforeFp: unclear.beforeFp, sentBlock: unclear.sentBlock };
        if (!got || !got.status) carried(unclear.outcome, base, 'readFailed');
        else {
          const v = proofOf(got.status, unclear.sentFp, unclear.beforeFp);
          if (v === 'applied') carried({ kind: 'saved' }, base);
          else if (v === 'savedNotApplied') carried({ kind: 'savedNotApplied', text: '' }, base);
          else carried(unclear.outcome, base, v === 'storedUnconfirmed' ? 'storedUnconfirmed' : 'stillUnknown');
          if (v !== 'unknown') void refreshStatus();
        }
      }
    } finally {
      setChecking(false);
    }
  };
  // The warned Dismiss frees exactly what the warning was opened for: a hold that replaced it since, or a newer
  // note, stays.
  const onDismissConfirmed = async (a: Asked) => {
    if ('hold' in a) {
      const now = sandboxHold(row.id, target);
      if (!target || !now || now.hold !== a.hold) return;
      const note = getNote(at);
      const sess = noteSession();
      // The tab's note goes only when it is about this send (an unrelated unclear note stays).
      if ((await dismissHold({ id: row.id, target }, now)) && note && note.sentFp === (now.identity?.sentFp ?? '')) swapNote(at, note.seq, null, sess);
    } else swapNote(at, a.seq, null, noteSession());
  };
  const onDismiss = () => {
    const a: Asked | null = hold?.hold !== undefined ? { hold: hold.hold } : unclear ? { seq: unclear.seq } : null;
    if (a) stop.ask(() => onDismissConfirmed(a));
  };

  const system = row.scope === 'system';
  const canEdit = !system && !!target && !!st && !blocked;

  return (
    <AnatomySection
      id="sandbox"
      title={t('sb.title')}
      description={t('sb.desc')}
      {...(!system && st ? { actions: { secondary: [{ id: 'sb-edit', label: st.configured ? t('sb.edit') : t('sb.add'), opens: 'dialog' as const, onPress: () => { setRemoveOnOpen(false); setOpen(true); }, ...(canEdit ? {} : { disabledReason: t('sb.editOff') }) }] as const } } : {})}
    >
      <Stack gap={3}>
        {/* The outcome and the busy line come first, right under Edit: below a long policy a phone never shows them. */}
        {lifeBusy && !system && <p>{t('sb.lifeBusy')}</p>}
        <SaveNote
          askDismiss={landing === 'sandbox-dismiss'}
          shown={shown}
          hold={hold}
          checking={checking}
          busy={busy}
          onCheck={() => void onCheck()}
          onDismiss={onDismiss}
          onClear={() => swapNote(at, shown?.seq, null, noteSession())}
          onReapply={again && !blocked ? () => void reapply() : undefined}
          name={name}
          onRestart={canRestartNow ? () => setAskRestart(true) : undefined}
          restartHeld={restartHeld}
        />
        {status.isPending && !st ? (
          <p>{t('sb.chip.checking')}</p>
        ) : !st ? (
          <Band tone="warn" actions={<TextButton onPress={() => void status.refetch()}>{t('sb.retry')}</TextButton>}>
            {status.error ? t('sb.readFailed') : t('sb.malformed')}
          </Band>
        ) : (
          <>
            {status.isError && (
              <Band tone="warn" actions={<TextButton onPress={() => void status.refetch()}>{t('sb.retry')}</TextButton>}>
                {t('sb.staleData')}
              </Band>
            )}
            <StatusBody status={st} row={row} host={host.data ?? null} />
          </>
        )}
        <ConfirmDialog sign="shield" overlayId="programs-sandbox-dismiss" confirmIcon="x"
          isOpen={stop.open}
          onOpenChange={(o) => !o && stop.close()}
          title={t('sb.out.dismissT')}
          body={t('sb.out.dismissBody')}
          confirmLabel={t('sb.out.dismissOk')}
          tone="danger"
          onConfirm={stop.confirm}
        />
        {/* Restart now always asks first (a restart interrupts what the program is doing), and sends only while its
            actions are free, as the header's Restart. */}
        <ConfirmDialog sign="shield" overlayId="programs-sandbox-restart" confirmIcon="reload"
          isOpen={askRestart && canRestartNow}
          onOpenChange={(o) => !o && setAskRestart(false)}
          title={t('sb.restartAskT', { name })}
          body={t('sb.restartAskBody', { name })}
          confirmLabel={t('sb.restartAskGo')}
          onConfirm={() => {
            setAskRestart(false);
            if (!onRestart || !canRestartNow || restartHeld) return;
            // The note this restart was asked from closes on the press's known success only; an unknown or failed
            // outcome keeps it (the action's own note says which), and a newer note is never touched.
            const from = getNote(at)?.seq;
            const sess = noteSession();
            void Promise.resolve(onRestart()).then((outcome) => {
              if (outcome === 'done') swapNote(at, from, null, sess);
            });
          }}
        />
      </Stack>
      {open && target && st && (
        <SandboxEditor
          askRemoveOnOpen={removeOnOpen}
          isOpen
          onOpenChange={setOpen}
          name={name}
          id={row.id}
          target={target}
          computer={computer}
          stored={st.configured}
          enabled={row.enabled}
          host={host.data ?? null}
          blocked={blocked}
          blockedNow={blockedNow}
          onSent={(s, sess) => take(s, sess)}
        />
      )}
    </AnatomySection>
  );
}

function StatusBody({ status, row, host }: { status: SandboxStatus; row: ProgramRow; host: HostSupport | null }) {
  const t = useStrings(strings);
  const c = status.configured;
  const unconfined = status.problems.filter(isUnconfinedLine);
  const others = status.problems.filter((p) => !isUnconfinedLine(p));
  // The live firewall table no longer matching the saved policy's fingerprint has a plain sentence of its own; every
  // other line (a policy that does not validate, an unreadable state, a pending retirement) is shown as the computer
  // says it, under a neutral heading.
  const drift = others.filter(isDriftLine);
  const reported = others.filter((p) => !isDriftLine(p));
  const missing = row.enabled ? missingFor(status, host) : [];
  const inboundWeak = host?.firewall === 'degraded' && owesInbound(c);
  // Each applies on its own: a turned-off system program with a policy says both.
  const system = row.scope === 'system';
  const off = !row.enabled && !!c;

  // The saved limits under the editor's own part names, as ruled rows like At a glance above, each in a few plain words;
  // whole sentences and all that a programmer asks for stand in the folds below. A policy that sets no limit keeps its
  // one sentence.
  const groups = c ? blockGroups(t, c) : [];
  const shortened = groups.filter((g) => longLines(g).length > 0);
  const configured = !c ? (
    <p>{t('sb.configured.noneLong')}</p>
  ) : status.rev === null && !restricts(c) ? (
    <p>{t('sb.configured.inactive')}</p>
  ) : groups.length === 0 ? (
    <p>{t('sb.w.nothing')}</p>
  ) : (
    <Facts
      layout="spec"
      columns={1}
      label={t('sb.row.configured')}
      items={groups.map((g) => ({ label: t(g.name), value: g.name === 'sb.ed.network' && g.said.length > 1 ? <ul className={css.short}>{g.said.map((line) => <li key={line}><Line>{line}</Line></li>)}</ul> : g.said.join(', ') }))}
    />
  );
  // The policy's id is a value to copy, never read out whole: the kit id chip, masked, with its copy button.
  const effective = status.rev !== null ? <IdChip id={String(status.rev)} label={t('sb.effective.revLabel')} /> : c && restricts(c) ? t('sb.effective.notValid') : t('sb.effective.none');
  const live =
    status.firewall === 'degraded'
      ? t('sb.live.degraded')
      : status.firewall === 'draining'
        ? t('sb.live.draining')
        : status.firewall === 'ok'
          ? t('sb.live.ok', { count: status.live.rules.length })
          : t('sb.live.none');

  return (
    <Stack gap={3}>
      {/* The plate is for the one thing that is wrong now: a degraded inbound firewall. */}
      {inboundWeak && (
        <Verdict label={t('sb.now')}>
          <VerdictMark tone="warn">{t('sb.hostFirewall')}</VerdictMark>
        </Verdict>
      )}
      {/* What a system or a turned-off program means for the policy is a quiet note. A turned-off system program says both
          in one sentence: view only, and when the policy applies. */}
      {(system || off) && <RowNote>{system && off ? t('sb.systemOff') : system ? t('sb.system') : t('sb.disabled')}</RowNote>}
      {/* Critical warnings (unconfined copy or missing runtime parts) stay prominent as a danger band. */}
      {(unconfined.length > 0 || missing.length > 0) && (
        <Band tone="danger" icon="warn" /* noDetails: daemon safety report shown directly */>
          <Stack gap={1}>
            {unconfined.length > 0 && <Line>{t('sb.unconfined')}</Line>}
            {unconfined.map((u) => (
              <Line key={u} problem>{u}</Line>
            ))}
            {missing.length > 0 && <Line>{t('sb.missing', { parts: partsText(t, missing) })}</Line>}
          </Stack>
        </Band>
      )}
      {/* The computer's own lines, each in view, under a neutral heading. */}
      {reported.length > 0 && (
        <Band tone="warn" icon="warn" /* noDetails: the computer's report, shown line by line */>
          <Stack gap={1}>
            <Line>{t('sb.problems')}</Line>
            {reported.map((p) => (
              <Line key={p} problem>{p}</Line>
            ))}
          </Stack>
        </Band>
      )}
      {/* The live table changed outside the Hub: the plain sentence, with the computer's words behind Details. */}
      {drift.length > 0 && (
        <Stack gap={2}>
          <StatusPill tone="warn" dot wrap>{t('sb.problemsPlain')}</StatusPill>
          <Disclosure title={t('sb.problemsDetails')}>
            <Stack gap={1}>
              {drift.map((p) => (
                <Line key={p} problem>{p}</Line>
              ))}
            </Stack>
          </Disclosure>
        </Stack>
      )}
      {configured}
      {status.firewall === 'draining' && <RowNote>{live}</RowNote>}
      {/* The whole sentence of each shortened rule, and why the running program is not reported. */}
      <Stack gap={0}>
      <Disclosure title={t('sb.full')}>
        <Facts
          layout="spec"
          columns={1}
          label={t('sb.full')}
          items={[
            ...shortened.map((g) => ({ label: t(g.name), value: <ul className={css.rules}>{longLines(g).map((line) => <li key={line}><Line>{line}</Line></li>)}</ul> })),
            { label: t('sb.row.process'), value: <ul className={css.rules}><li><Line>{t('sb.process.unconfirmed')}</Line></li></ul> },
          ]}
        />
      </Disclosure>
      {/* What the computer uses now. Where that is not what was saved, a plain sentence above already says so. */}
        <Disclosure title={t('sb.tech')}>
          <Stack gap={2}>
            <Facts
              layout="spec"
              columns={1}
              label={t('sb.tech')}
              items={[
                { label: t('sb.row.effective'), value: effective },
                ...(status.firewall === 'draining' ? [] : [{ label: t('sb.row.live'), value: live }]),
              ]}
            />
            {status.effective && status.effective.bwrap.length > 0 && <CodeBlock label={t('sb.tech.launch')} code={status.effective.bwrap.join('\n')} wrap lang="plain" // reason: the launcher's arguments one per line, not a command to run
            />}
            {status.effective && status.effective.scope.length > 0 && <CodeBlock label={t('sb.tech.limits')} code={status.effective.scope.join('\n')} wrap lang="plain" // reason: resource limit settings, data not code
            />}
            {status.effective && !status.live.tablePresent && <Line>{t('sb.tech.noTable')}</Line>}
            {status.live.chain && <Line>{t('sb.tech.chain', { chain: status.live.chain })}</Line>}
            {status.live.rules.length > 0 && <CodeBlock label={t('sb.tech.rules')} code={JSON.stringify(status.live.rules, null, 2)} wrap lang="json" />}
          </Stack>
        </Disclosure>
      </Stack>
    </Stack>
  );
}

interface SaveNoteProps {
  askDismiss?: boolean;
  shown: Shown | null;
  hold: ReturnType<typeof sandboxHold>;
  checking: boolean;
  busy: boolean;
  onCheck: () => void;
  onDismiss: () => void;
  onClear: () => void;
  onReapply: (() => void) | undefined;
  name: string;
  onRestart: (() => void) | undefined;
  restartHeld: boolean;
}

/** The outcome of the last save, where the person sees the policy (unknown-outcome words for "may have gone through"). */
function SaveNote({ askDismiss, shown, hold, checking, busy, onCheck, onDismiss, onClear, onReapply, name, onRestart, restartHeld }: SaveNoteProps) {
  const t = useStrings(strings);
  // Capture just the attempt already shown on entry. A later hold cannot inherit the request.
  const [ask] = useState(() => askDismiss && (hold ? hold.own : shown?.outcome.kind === 'unclear') ? onDismiss : null);
  useEffect(() => { ask?.(); }, [ask]);
  if (hold && !hold.own) return <OutcomeBanner kind="pending" title={t('sb.out.unknownT')} body={t('sb.out.elsewhere')} />;
  const unknownBody = (note?: Shown['note']) => (note ? t(`sb.out.${note}` as Key) : t('sb.out.unknown'));
  if (hold) {
    return (
      <OutcomeBanner
        kind="pending"
        title={t('sb.out.unknownT')}
        body={unknownBody(shown?.note)}
        onCheck={onCheck}
        checking={checking}
        onDismiss={onDismiss}
        dismissWarned
      />
    );
  }
  if (!shown) return null;
  const o: SaveOutcome = shown.outcome;
  if (o.kind === 'unclear') {
    return (
      <OutcomeBanner
        kind="pending"
        title={t('sb.out.unknownT')}
        body={unknownBody(shown.note)}
        onCheck={onCheck}
        checking={checking}
        onDismiss={onDismiss}
        dismissWarned
      />
    );
  }
  if (o.kind === 'saved') {
    if (!shown.wasRunning || shown.reapply) return <OutcomeBanner kind="done" body={shown.reapply ? t('sb.out.reapplied') : t('sb.out.saved')} onDismiss={onClear} />;
    return (
      <Stack gap={2}>
        <OutcomeBanner kind="done" body={t('sb.out.savedRunning', { name })} onDismiss={onClear} />
        {onRestart && (
          <Row>
            <Button variant="secondary" onPress={onRestart} isDisabled={restartHeld}>
              {t('sb.restartNow')}
            </Button>
          </Row>
        )}
      </Stack>
    );
  }
  if (o.kind === 'savedNotApplied') {
    return (
      <Stack gap={2}>
        {/* A removal is known by the send's own fingerprint: sentBlock null may only mean the block is not held
            here (another tab's save, a reload). */}
        {shown.sentFp === fingerprint(null) ? (
          <OutcomeBanner kind="failed" title={t('sb.out.removeNotAppliedT')} body={o.text ? t('sb.out.removeNotApplied', { text: o.text }) : t('sb.out.removeNotAppliedPlain')} onDismiss={onClear} />
        ) : (
          <OutcomeBanner kind="failed" title={t('sb.out.notAppliedT')} body={o.text ? t('sb.out.notApplied', { text: o.text }) : t('sb.out.notAppliedPlain')} onDismiss={onClear} />
        )}
        {shown.reapplyReadFailed && <OutcomeBanner kind="not_sent" body={t('sb.out.reapplyReadFailed')} />}
        {onReapply && (
          <Row>
            <Button variant="secondary" onPress={onReapply} isDisabled={busy}>
              {t('sb.reapply')}
            </Button>
          </Row>
        )}
      </Stack>
    );
  }
  // A re-apply's refusal lands here (the editor shows its own).
  if (shown.reapplyChanged) return <OutcomeBanner kind="not_sent" body={t('sb.out.reapplyChanged')} onDismiss={onClear} />;
  if (o.kind === 'refused')
    return (
      <OutcomeBanner
        kind="failed"
        body={o.tooLarge ? t('sb.out.tooLarge') : o.text ? t('sb.out.refused', { text: o.text }) : t('sb.out.refusedPlain')}
        onDismiss={onClear}
      />
    );
  if (o.kind === 'notSent') return <OutcomeBanner kind="not_sent" body={t('sb.out.notSentGeneric')} onDismiss={onClear} />;
  if (o.kind === 'stale') return <OutcomeBanner kind="stale" body={t('sb.out.stale')} onDismiss={onClear} />;
  // 'pending' without a hold: the hold was settled elsewhere (another tab's Check); nothing to show.
  return null;
}
