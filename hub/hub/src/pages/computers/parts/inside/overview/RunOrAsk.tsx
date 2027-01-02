// One field for one line: a command that runs once on the computer, or a question or task for its agent. The person says which of
// the two it is; nothing guesses it from the words. Output is untrusted and is drawn as text.
import { ActionMenu, Button, CodeBlock, ConfirmDialog, InfoTip, OutcomeBanner, SegmentedControl, SignText, StatusPill, TextField, askOn, openOutside, useIsPhone, useSearch, useStrings, useWindow } from '@kit';
import { FolderPick, PickField } from '../../../../../kit/pick';
import { SoftRow } from '@kit/controls/SoftRow';
import { Area } from '@kit/look';
import { useEffect, useId, useRef, useState } from 'react';
import { BoardAddButton } from '../../../../board/links';
import { LIMITS, looksSecret, type CwdCode } from '../../../cmd-logic';
import { subjectOf } from '../../../data';
import { useFolderPathReads } from '../../../snapshots/files';
import pageStrings from '../../../strings.en.json';
import type { Computer } from '../../../types';
import { programUrl, temporaryTerminalUrl } from '../../../urls';
import { useAsCurrent } from '../../elsewhere';
import { Held } from '../../Held';
import { Asking, AskTitle, hasChoice, useAskedOne } from './Asking';
import s from './overview.module.css';
import strings from './strings.en.json';
import { useRun, type Shown } from './useRun';

// Three commands that only read, for someone who has never typed one: each only fills the field.
const TRIES = [{ id: 'disk', command: 'df -h' }, { id: 'memory', command: 'free -h' }, { id: 'uptime', command: 'uptime' }] as const;
const FOLDER_REFUSED = { INVALID_CWD: 'run.folder.refused.missing', CWD_PERMISSION_DENIED: 'run.folder.refused.denied', CWD_PREPARE_FAILED: 'run.folder.refused.failed' } as const satisfies Record<CwdCode, string>;

/** Asking stands there first; a command is one press away in the same place. `running`: the computer is up; without it there is no
 *  command, and asking says what is missing. `onCheck`: reads the computers again after an uncertain run. */
export function RunOrAsk({ c, running, onCheck }: { c: Computer; running: boolean; onCheck: () => void }) {
  const t = useStrings(strings);
  const asks = askOn();
  // On a phone the switch stands on the title's line.
  const phone = useIsPhone();
  const run = useRun(c);
  // The command stands first where the address asks for it, where one is typed or its folder picked already, and where one ended
  // without a certain answer: that is never behind the question. It stays there once it is settled.
  const byAddress = useSearch().tab === 'run';
  const [picked, setMode] = useState<'run' | 'ask' | null>(() => (byAddress || run.text !== '' || run.folder !== '' ? 'run' : null));
  if (picked === null && run.held) setMode('run');
  const mode = !asks ? 'run' : running ? picked ?? 'ask' : 'ask';
  const who = useAskedOne(c, running && asks);
  if (!asks && !running) return null;
  const modes = asks && running ? <span className={s.modes}><SegmentedControl label={t('say.mode')} value={mode} onChange={setMode} items={[{ id: 'ask', label: t('say.ask') }, { id: 'run', label: t(phone ? 'say.run.short' : 'say.run') }]} /></span> : null;
  return (
    <Area {...(mode === 'ask' && hasChoice(who) ? { title: <AskTitle c={c} who={who} />, name: t('ask.titleWho', { who: who.name || t('ask.anAgent'), name: c.name }) } : { title: t(mode === 'ask' ? 'ask.title' : 'say.title', { name: c.name }) })} action={modes} actionStays className={s.say ?? ''}>
      {mode === 'run' ? <Command c={c} run={run} onCheck={onCheck} /> : <Asking c={c} running={running} who={who} />}
    </Area>
  );
}

/** Enter that picks an input method's candidate is the input method's, and one held down is one press. */
const sends = (e: { key: string; repeat: boolean; keyCode: number; nativeEvent: { isComposing: boolean } }) => e.key === 'Enter' && !e.repeat && !e.nativeEvent.isComposing && e.keyCode !== 229;

function Command({ c, run, onCheck }: { c: Computer; run: ReturnType<typeof useRun>; onCheck: () => void }) {
  const t = useStrings(strings);
  const tp = useStrings(pageStrings);
  const asCurrent = useAsCurrent(c);
  const reads = useFolderPathReads(c);
  const help = useId();
  const box = useRef<HTMLInputElement | null>(null);
  const [clearAsk, setClearAsk] = useWindow('clear-history');
  useEffect(() => { if (clearAsk && !run.history.length) setClearAsk(false); }, [clearAsk, run.history.length, setClearAsk]);
  // How a run ended is brought into view, or it would look as if nothing had happened.
  const status = useRef<HTMLDivElement | null>(null);
  useEffect(() => { if (run.shown.kind === 'result' || run.shown.kind === 'outcome') status.current?.scrollIntoView?.({ block: 'nearest' }); }, [run.shown]);
  const typed = run.text.trim() !== '';
  const terminal = temporaryTerminalUrl(c);
  const history = run.history.length
    ? [
        ...run.history.map((h, i) => ({ id: `h${i}`, icon: 'history' as const, label: h.length > 70 ? `${h.slice(0, 69)}…` : h, onAction: () => run.setText(h) })),
        '-' as const,
        { id: 'clear', label: tp('run.historyClear'), icon: 'trash' as const, tone: 'danger' as const, opens: true, onAction: () => setClearAsk(true) },
      ]
    : [{ id: 'none', label: tp('run.historyEmpty'), isDisabled: true, disabledReason: tp('run.historyEmptyWhy', { name: c.name || tp('computer.this') }), onAction: () => undefined }];
  const folderFault = run.refused ? tp(FOLDER_REFUSED[run.refused], { name: c.name }) : !run.folderChecked.ok ? tp(`run.folder.invalid.${run.folderChecked.why}`) : null;
  const hint = !run.checked.ok && typed ? tp(`run.invalid.${run.checked.why}`) : run.text && looksSecret(run.text) ? tp('run.secretHint') : null;
  return (
    <>
      <div className={s.line}>
        <TextField
          width="full" mono aria-label={tp('run.label')} placeholder={tp('run.placeholder')} value={run.text} onChange={run.setText} inputRef={box} isDisabled={!run.running}
          onKeyDown={(e) => { if (sends(e)) run.submit(); }}
          isInvalid={!run.checked.ok && typed ? true : undefined}
          {...(hint ? { 'aria-describedby': help } : {})}
          suffix={<ActionMenu size="toolbar" label={tp('run.history')} icon="history" items={history} />}
        />
        <Button chip={false} icon="play" busy={run.busy} isDisabled={!run.canRun} onPress={run.submit}>{tp('run.go')}</Button>
      </div>
      {hint ? <p id={help} className={s.none}>{hint}</p> : null}
      <div className={s.under}>
        {/* The folder counts only for a command: it comes with the first letter. One that was picked before is never hidden. */}
        {typed || run.folder ? (
          <span className={s.folder}>
            <span className={s.folderWord} aria-hidden="true">{t('say.in')}</span>
            <PickField label={t('say.in')} labelHidden errorMessage={folderFault ?? undefined}>
              {(field) => <FolderPick {...field} value={run.folder && `${run.folder.replace(/\/+$/u, '')}/`} onChange={(v) => run.setFolder(v.replace(/\/$/u, ''))} reads={reads} computer={c.id} computerName={c.name} isDisabled={!run.running} />}
            </PickField>
          </span>
        ) : null}
        {run.running && !run.held && run.shown.kind === 'none' && !typed && !run.folder ? (
          <SoftRow className={s.tries}>
            <span>{tp('run.try.title')}</span>
            {TRIES.map((x) => <Button key={x.id} size="xs" variant="ghost" onPress={() => { run.setText(x.command); box.current?.focus(); }}>{tp(`run.try.${x.id}`)}</Button>)}
          </SoftRow>
        ) : null}
        {/* A terminal for more than one line. How long it lasts is behind the "?". */}
        <span className={s.terminal}>
          <Button size="sm" variant="ghost" iconEnd="external" isDisabled={!run.running || !terminal} onPress={() => openOutside(terminal)}>{t('say.temporary')}</Button>
          <InfoTip text={`${tp('run.terminalLife')} ${tp('run.terminalWhy')}`} subject={t('say.temporary')} />
          <BoardAddButton computer={subjectOf(c)} program="terminal" session="new" what={tp('program.terminal')} isDisabled={!run.running || !programUrl(c, 'terminal')} {...asCurrent.off} />
        </span>
      </div>
      {run.held || run.shown.kind !== 'none' ? (
        <div className={s.answer}>
          <div ref={status}>
            {run.held
              ? <Held kind="run" name={c.name} onCheck={async () => { await run.readBack(); onCheck(); }} onDismiss={run.dismissHeld} />
              : <Ended shown={run.shown} onCheck={async () => { await run.readBack(); onCheck(); }} />}
          </div>
          {run.shown.kind === 'result' ? <Output shown={run.shown} /> : null}
        </div>
      ) : null}
      <ConfirmDialog sign="terminal" overlayId="computers-overview-run-confirm" isOpen={run.confirm !== null} onOpenChange={(o) => { if (!o) run.cancel(); }}
        title={tp('run.confirm.title')} confirmIcon="play" confirmLabel={tp('run.go')} tone="danger" onConfirm={run.confirmed}
        body={<><div><SignText sign={{ computer: c.color }} weight="strong">{c.name}</SignText></div><div>{tp('run.confirm.body', { name: c.name })}</div></>}
      >
        <CodeBlock code={run.confirm?.command ?? ''} label={tp('run.label')} wrap lang="shell" />
        <CodeBlock code={run.confirm?.cwd ?? ''} label={tp('run.folder')} wrap lang="plain" // reason: a folder path, not code
        />
      </ConfirmDialog>
      <ConfirmDialog sign="terminal" overlayId="computers-overview-history-clear" isOpen={clearAsk && run.history.length > 0} onOpenChange={setClearAsk}
        title={tp('run.historyClear.title')} body={tp('run.historyClear.body', { name: c.name })} confirmIcon="trash" confirmLabel={tp('run.historyClear.go')} tone="danger"
        onConfirm={() => { setClearAsk(false); run.clearHistory(); }}
      />
    </>
  );
}

function Output({ shown }: { shown: Extract<Shown, { kind: 'result' }> }) {
  const tp = useStrings(pageStrings);
  const { out, err } = shown.result;
  return (
    <div role="group" aria-label={tp('run.result')} className={s.answer}>
      {out ? <CodeBlock code={out} label={tp('run.stdout')} wrap lang="ansi" /> : null}
      {err ? <CodeBlock code={err} label={tp('run.stderr')} wrap lang="ansi" /> : null}
      {!out && !err ? <p className={s.none}>{tp('run.noOutput')}</p> : null}
    </div>
  );
}

/** How the run ended, how long it took and where it ran. */
function Ended({ shown, onCheck }: { shown: Shown; onCheck: () => Promise<void> }) {
  const t = useStrings(strings);
  const tp = useStrings(pageStrings);
  if (shown.kind === 'none') return null;
  // A command that hangs needs no Stop here: the terminal program ends it at this limit, and the answer shows what it printed.
  if (shown.kind === 'running') return <p className={s.ended} role="status"><StatusPill plain dot tone="info">{t('say.running', { seconds: LIMITS.runSeconds })}</StatusPill><span>{t('say.longer')}</span></p>; // reason: one-line running hint
  if (shown.kind === 'outcome') {
    return shown.outcome === 'pending'
      ? <OutcomeBanner kind="pending" title={tp('run.unknownShort')} body={tp('run.unknown.body')} onCheck={onCheck} />
      : <OutcomeBanner kind={shown.outcome} title={tp(shown.outcome === 'failed' ? 'run.failed' : 'run.notSent')} error={shown.error} />;
  }
  const r = shown.result;
  const ok = r.state === 'exit' && r.code === 0;
  const place = r.cwd === null ? tp('run.folder.unreported') : r.cwd === shown.sent ? tp('run.ranIn', { cwd: r.cwd }) : tp('run.ranInAsked', { cwd: r.cwd, sent: shown.sent });
  return (
    <p className={s.ended} role="status"> {/* reason: one-line exit summary */}
      <StatusPill plain dot tone={ok ? 'ok' : 'danger'}>{ok ? tp('run.exit.ok') : r.state === 'timeout' ? tp('run.exit.timeout') : r.state === 'signal' ? tp('run.exit.signal', { signal: r.signal }) : tp('run.exit.code', { code: r.code ?? '?' })}</StatusPill>
      {r.time ? <span>{r.time}</span> : null}
      <span>{place}</span>
      {r.outCut || r.errCut ? <span>{tp('run.cut')}</span> : null}
      {r.state === 'timeout' ? <span>{t('say.longer')}</span> : null}
    </p>
  );
}
