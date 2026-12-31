// Run shows the folder, command, result and temporary terminal.
// An uncertain result stays held. Output is untrusted and renders as text.
import { ActionMenu, AnatomySection, Button, CodeBlock, SignText, ConfirmDialog, FieldRow, OutcomeBanner, PathField, Row, RowNote, Stack, StatusPill, TextField, Why, useStrings, useWindow, type OutcomeKind, type SectionState, openOutside } from '@kit';
import { useWakeWord } from '@kit/pick/useWakeWord';
import { onAuthPurge, usePrefUpdate } from '@core';
import { useEffect, useId, useRef, useState } from 'react';
import { addHistory, historyDoc, check, checkFolder, destructive, isCwdCode, looksSecret, readHistory, type CwdCode } from '../cmd-logic';
import { subjectOf, useRunCommand } from '../data';
import { BoardAddButton } from '../../board/links';
import { Held } from './Held';
import { TabColumn } from './TabA';
import { useAsCurrent } from './elsewhere';
import { asUnknown, useHeldChangeOf } from './runner';
import { pageFaq } from '../faq';
import { bucket } from '../logic';
import { noStartReason } from './menu';
import { useFolderPathReads } from '../snapshots/files';
import { FactSep } from './FactSep';
import strings from '../strings.en.json';
import type { CommandResult, Computer } from '../types';
import { programUrl, temporaryTerminalUrl } from '../urls';
import s from './parts.module.css';
import css from './Run.module.css';

const READY: SectionState = { kind: 'ready' };

// Three read-only commands for someone who has never typed one: each only fills the Command box.
const TRIES = [
  { id: 'disk', command: 'df -h' },
  { id: 'memory', command: 'free -h' },
  { id: 'uptime', command: 'uptime' },
] as const;

// The last commands per computer: core's account preference (the hub_qcmd_v1 document).
type Doc = { v: 1; c: string[] };
// Read through cmd-logic's one reading: an entry another writer stored that would not be kept here is dropped too.
const parseHistory = (raw: unknown): Doc => ({ v: 1, c: readHistory(raw) });

// `sent`: the folder the run asked for, which the result's own folder is compared with.
type Shown = { kind: 'none' } | { kind: 'running' } | { kind: 'result'; result: CommandResult; sent: string } | { kind: 'outcome'; outcome: OutcomeKind; error?: unknown };

// The Folder per computer for this visit of the app (never stored): switching computers brings back that computer's
// last folder, else the top folder. Gone at sign-out: the next account may have the same computer shared with it.
const folders = new Map<string, string>();
onAuthPurge(() => folders.clear());
/** Tests only: the folders kept now. */
export const runFoldersForTests = folders;
// The same for a command that was typed and not run: it is there again after a look at another tab or computer. Never stored: it
// may hold a password. A command that ran is in the history.
const commands = new Map<string, string>();
onAuthPurge(() => commands.clear());
/** Tests only: the commands kept now. */
export const runCommandsForTests = commands;
const FOLDER_REFUSED = { INVALID_CWD: 'run.folder.refused.missing', CWD_PERMISSION_DENIED: 'run.folder.refused.denied', CWD_PREPARE_FAILED: 'run.folder.refused.failed' } as const satisfies Record<CwdCode, string>;
/** The program's refusal of a folder: kept with the folder and the computer it was about. */
type Refused = { code: CwdCode; cwd: string; computer: string };

/** Compose a one-off command and keep its result or recovery actions with the form. */
export function Run({ c, canStart, onStart, onCheck }: { c: Computer; canStart: boolean; onStart: () => void; onCheck: () => void }) {
  const t = useStrings(strings);
  const wake = useWakeWord();
  const { byId } = pageFaq(t);
  const asCurrent = useAsCurrent(c);
  const onLine = t('run.confirm.on', { name: '\u0001' }).split('\u0001');
  const run = useRunCommand();
  const running = bucket(c.status) === 'running';
  // The band's own held change: its hold token is what Dismiss frees (this render's, never read at press time).
  const heldChange = useHeldChangeOf('computer.run', (i) => i.computer === c.id);
  const held = heldChange ? ((heldChange.identity ?? {}) as Record<string, unknown>) : null;
  // Each computer has its own form (the detail's key): what is read here once is this computer's.
  const [text, setTextNow] = useState(() => commands.get(c.id) ?? '');
  function setText(v: string) {
    commands.set(c.id, v);
    setTextNow(v);
  }
  // The line under the Command box: the hint, or why the command is not accepted (the box's description).
  const helpId = useId();
  // The Folder field's text, written from the top folder (PathField shows the "/" before it).
  const [folder, setFolderText] = useState(() => folders.get(c.id) ?? '');
  const [refused, setRefused] = useState<Refused | null>(null);
  const reads = useFolderPathReads(c);
  useEffect(() => {
    setFolderText(folders.get(c.id) ?? '');
  }, [c.id]);
  function setFolder(v: string) {
    folders.set(c.id, v);
    setFolderText(v);
  }
  const folderChecked = checkFolder(folder);
  // A refusal shows only while the field holds the folder it refused, on that computer: one that comes back after the
  // field changed is about a folder no longer shown.
  const refusedHere = refused && refused.computer === c.id && folderChecked.ok && folderChecked.cwd === refused.cwd ? refused : null;
  // Every change is a function of the value core holds (usePrefUpdate): a clear and a send, or two tabs, compose
  // instead of one writing back a list it read earlier. A list the browser refused to store is core's page-only value
  // (prefs.ts), which core also drops when the account or this browser's settings end: the page keeps no copy.
  const { value: stored, update } = usePrefUpdate<Doc>('hub_qcmd_v1', parseHistory, { scope: 'account+computer', part: c.id });
  const history = stored.c;
  function changeHistory(fn: (list: readonly string[]) => string[]) {
    update((d) => historyDoc(fn(d.c)));
  }
  const [shown, setShown] = useState<Shown>({ kind: 'none' });
  // What a run ended as is said under the output, which may be below the fold (a short window, a terminal): when an
  // answer arrives (a result, or that it failed, was not sent or may have gone through) its row is brought into view,
  // by the nearest edge, so a run never ends looking as if nothing happened. Focus stays where it is; nothing else
  // (typing, hovering, a held change found on arrival) scrolls.
  const statusRow = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (shown.kind === 'result' || shown.kind === 'outcome') statusRow.current?.scrollIntoView?.({ block: 'nearest' });
  }, [shown]);
  // The destructive command's question keeps the command and folder of the press: confirming sends exactly those.
  const [confirm, setConfirm] = useState<{ command: string; cwd: string } | null>(null);
  const [clearAsk, setClearAsk] = useWindow('clear-history');
  useEffect(() => {
    if (clearAsk && !history.length) setClearAsk(false);
  }, [clearAsk, history.length, setClearAsk]);
  const checked = check(text);
  // The Command box: a command to try is put in it and it takes the focus, so Enter runs what is shown.
  const commandBox = useRef<HTMLInputElement | null>(null);
  // The full terminal is a temporary one: a new session that closes after its window does. The Board button keeps a
  // numbered terminal that stays.
  const terminal = temporaryTerminalUrl(c);
  const boardTerminal = programUrl(c, 'terminal');

  // One run out at a time from this tab: a second press that lands before the first render (a confirm pressed twice)
  // is dropped here, so it never asks core for a second send and never writes "not sent" over the run that is out.
  const out = useRef(false);
  async function send(command: string, cwd: string) {
    if (out.current) return;
    out.current = true;
    try {
      await sendOnce(command, cwd);
    } finally {
      out.current = false;
    }
  }
  async function sendOnce(command: string, cwd: string) {
    setShown({ kind: 'running' });
    setRefused(null);
    commands.delete(c.id);
    // Kept before the send's answer: a Clear while it runs is never undone by it.
    changeHistory((list) => addHistory(list, command));
    const r = asUnknown(await run.mutateAsync({ ...subjectOf(c), command, cwd }).catch(() => ({ outcome: 'pending' as OutcomeKind, code: undefined, data: undefined })));
    // A refused folder is the program's answer before anything ran: a definite failure. A 5xx naming the same code
    // proves nothing (core holds every 5xx as may-have-run), so it stays the held "may have run".
    if (r.outcome === 'failed' && isCwdCode(r.code)) setRefused({ code: r.code, cwd, computer: c.id });
    if (r.outcome === 'done' && r.data) setShown({ kind: 'result', result: r.data as CommandResult, sent: cwd });
    else setShown({ kind: 'outcome', outcome: r.outcome === 'done' ? 'pending' : r.outcome, ...(r.outcome === 'failed' ? { error: r } : {}) });
  }

  /** Empties this computer's list (the same per-computer preference); a refused store keeps it empty for this visit. */
  function clearHistory() {
    changeHistory(() => []);
  }

  function submit() {
    if (!running || held || shown.kind === 'running' || !checked.ok || !folderChecked.ok) return;
    if (destructive(checked.command)) setConfirm({ command: checked.command, cwd: folderChecked.cwd });
    else void send(checked.command, folderChecked.cwd);
  }

  return (
    <TabColumn gap={2}>
      {!running ? (
        <OutcomeBanner
          kind="stale"
          title={t('run.stopped', { name: c.name })}
          body={
            canStart ? (
              // Secondary: the detail's header holds the one yuzu Start of a stopped computer.
              <Button size="sm" variant="secondary" icon="play" onPress={onStart}>
                {wake(bucket(c.status))}
              </Button>
            ) : (
              noStartReason(c, t)
            )
          }
        />
      ) : null}

      {/* The command form is a kit section like the Temporary terminal under it and every other tab's blocks; its output
          and status follow it. */}
      <AnatomySection headingStyle="group" id="run-command" title={t('run.title')} description={t('run.lede', { name: c.name })} state={READY}>
        <Stack gap={1}>
          <div className={css.box}>
            <div className={css.composer}>
              <PathField
                label={t('run.folder')}
                value={folder}
                onChange={(v) => setFolder(v.replace(/^\/+/, ''))}
                read={reads}
                mode="folder"
                rootLabel="/"
                computerName={c.name}
                isDisabled={!running}
                {...(refusedHere ? { errorMessage: t(FOLDER_REFUSED[refusedHere.code], { name: c.name }) } : !folderChecked.ok ? { errorMessage: t(`run.folder.invalid.${folderChecked.why}`) } : {})}
              />
              <FieldRow wrap={false}>
                <TextField
                  width="full"
                  label={t('run.label')}
                  placeholder={t('run.placeholder')}
                  mono
                  value={text}
                  onChange={setText}
                  inputRef={commandBox}
                  isDisabled={!running}
                  // An Enter that picks an input method's candidate (Chinese, Japanese, Korean) is the IME's: it never
                  // runs the half-typed command (Safari reports it as keyCode 229 instead of isComposing). An Enter held down
                  // is one press: the command stays in the field, so its repeats would run it again after every answer.
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.repeat && !e.nativeEvent.isComposing && e.keyCode !== 229) submit();
                  }}
                  isInvalid={!checked.ok && text.trim() ? true : undefined}
                  aria-describedby={helpId}
                  suffix={
                    <ActionMenu
                      size="toolbar"
                      label={t('run.history')}
                      icon="history"
                      items={
                        history.length
                          ? [
                              ...history.map((h, i) => ({ id: `h${i}`, icon: 'history' as const, label: h.length > 70 ? `${h.slice(0, 69)}…` : h, onAction: () => setText(h) })),
                              '-' as const,
                              { id: 'clear', label: t('run.historyClear'), icon: 'trash' as const, tone: 'danger' as const, opens: true, onAction: () => setClearAsk(true) },
                            ]
                          : [{ id: 'none', label: t('run.historyEmpty'), isDisabled: true, disabledReason: t('run.historyEmptyWhy', { name: c.name || t('computer.this') }), onAction: () => undefined }]
                      }
                    />
                  }
                />
                <Button size="toolbar" variant={shown.kind === 'outcome' && shown.outcome === 'pending' ? 'secondary' : 'primary'} icon="play" busy={shown.kind === 'running'} isDisabled={!running || !checked.ok || !folderChecked.ok} onPress={submit}>
                  {t('run.go')}
                </Button>
              </FieldRow>
            </div>
          </div>
          <p id={helpId} className={s.help}>{!checked.ok && text.trim() ? t(`run.invalid.${checked.why}`) : text && looksSecret(text) ? t('run.secretHint') : t('run.hint')}</p>
          {/* Nothing has run and the box is empty: three harmless commands to start from. A press only fills the box. */}
          {running && !held && shown.kind === 'none' && !text ? (
            <Row gap={2} wrap>
              <RowNote>{t('run.try.title')}</RowNote>
              {TRIES.map((x) => (
                <Button key={x.id} size="xs" variant="ghost" onPress={() => { setText(x.command); commandBox.current?.focus(); }}>
                  {t(`run.try.${x.id}`)}
                </Button>
              ))}
            </Row>
          ) : null}
          {held || shown.kind !== 'none' ? (
            <Stack gap={1}>
              {/* How it ended comes first, then what it printed. Dismiss names this computer (the lock is per computer):
                  with no variables core would take only the current computer's change. Another page's change is never this
                  page's to forget. */}
              <div ref={statusRow}>
                {held ? <Held kind="run" name={c.name} onCheck={async () => { await run.readBack().catch(() => false); onCheck(); }} onDismiss={async () => { const hold = heldChange?.hold; if (!hold) return; const v = { ...subjectOf(c), command: '', cwd: '' }; if (await run.heldByOther(v).catch(() => true)) return; await run.dismiss(v, hold); setShown({ kind: 'none' }); }} /> : <RunStatus shown={shown} onCheck={async () => { if (await run.readBack().catch(() => false)) setShown({ kind: 'none' }); onCheck(); }} />}
              </div>
              {shown.kind === 'result' ? (
                <div role="group" aria-label={t('run.result')}>
                  <Stack gap={2}>
                    {shown.result.out ? <CodeBlock code={shown.result.out} label={t('run.stdout')} wrap lang="ansi" /> : null}
                    {shown.result.err ? <CodeBlock code={shown.result.err} label={t('run.stderr')} wrap lang="ansi" /> : null}
                    {!shown.result.out && !shown.result.err ? <p className={s.faint}>{t('run.noOutput')}</p> : null}
                  </Stack>
                </div>
              ) : !held && shown.kind === 'outcome' && shown.outcome === 'pending' ? (
                <p className={s.faint}>{t('run.noOutputCame')}</p>
              ) : null}
            </Stack>
          ) : null}
        </Stack>
      </AnatomySection>

      {/* The temporary terminal is a kit section. How long it lasts, said before it is opened, is its description. */}
      <AnatomySection headingStyle="group" id="run-terminal" title={t('run.terminalTitle')} description={t('run.terminalLife')}>
        <Row wrap>
          <Button size="sm" variant="secondary" iconEnd="external" isDisabled={!running || !terminal} onPress={() => openOutside(terminal)}>
            {t('run.openTerminal')}
          </Button>
          {/* A new terminal on the Board: the Board gives it the next free number when it takes the link. */}
          <BoardAddButton computer={subjectOf(c)} program="terminal" session="new" what={t('program.terminal')} labelled isDisabled={!running || !boardTerminal} {...asCurrent.off} />
        </Row>
        {running && (!terminal || !boardTerminal) ? <RowNote>{t('menu.noTerminal')}</RowNote> : null}
        {/* The rest of how a terminal lasts, folded: its answer ends with the page's question about shells. */}
        <Why question={t('run.terminalMore')} faq={{ item: byId.sshAndTerminal, label: t('run.terminalFaq') }}>
          {t('run.terminalWhy')}
        </Why>
      </AnatomySection>

      <ConfirmDialog sign="terminal" overlayId="computers-run-confirm"
        isOpen={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={t('run.confirm.title')}
        body={
          <>
            {/* Which computer the command runs on, with its colour mark between "On" and the name (the name always
                stays beside the mark). The template is split at the name so the mark sits where the name starts. */}
            <div className={s.idRow}>
              {onLine[0]}
              <SignText sign={{ computer: c.color }} weight="strong">{c.name}</SignText>
              {onLine[1]}
            </div>
            <div>{t('run.confirm.body', { name: c.name })}</div>
          </>
        }
        confirmIcon="play"
        confirmLabel={t('run.go')}
        tone="danger"
        onConfirm={() => {
          const ask = confirm;
          setConfirm(null);
          if (ask) void send(ask.command, ask.cwd);
        }}
      >
        <CodeBlock code={confirm?.command ?? ''} label={t('run.label')} wrap lang="shell" />
        <CodeBlock code={confirm?.cwd ?? ''} label={t('run.folder')} wrap lang="plain" // reason: a folder path, not code
        />
      </ConfirmDialog>

      <ConfirmDialog sign="terminal" overlayId="computers-run-history-clear"
        isOpen={clearAsk && history.length > 0}
        onOpenChange={setClearAsk}
        title={t('run.historyClear.title')}
        body={t('run.historyClear.body', { name: c.name })}
        confirmIcon="trash"
        confirmLabel={t('run.historyClear.go')}
        tone="danger"
        onConfirm={() => {
          setClearAsk(false);
          clearHistory();
        }}
      />
    </TabColumn>
  );
}

function RunStatus({ shown, onCheck }: { shown: Shown; onCheck: () => void | Promise<void> }) {
  const t = useStrings(strings);
  if (shown.kind === 'none') return null;
  if (shown.kind === 'running') return <p className={s.runStatus} role="status"><StatusPill plain dot tone="info">{t('run.running')}</StatusPill></p>; // reason: one-line running hint
  if (shown.kind === 'outcome') {
    return shown.outcome === 'pending' ? (
      <OutcomeBanner kind="pending" title={t('run.unknownShort')} body={t('run.unknown.body')} onCheck={onCheck} />
    ) : (
      <OutcomeBanner kind={shown.outcome} title={shown.outcome === 'failed' ? t('run.failed') : t('run.notSent')} error={shown.error} />
    );
  }
  const r = shown.result;
  const ok = r.state === 'exit' && r.code === 0;
  return (
    <p className={s.runStatus} role="status"> {/* reason: one-line exit summary */}
      <StatusPill plain dot tone={ok ? 'ok' : 'danger'}>{ok ? t('run.exit.ok') : r.state === 'timeout' ? t('run.exit.timeout') : r.state === 'signal' ? t('run.exit.signal', { signal: r.signal }) : t('run.exit.code', { code: r.code ?? '?' })}</StatusPill>
      <FactSep />
      {/* How long it took and where it ran: the folder the program reports, said against the one asked for. */}
      <span className={s.faint}>{[r.time, r.cwd === null ? t('run.folder.unreported') : r.cwd === shown.sent ? t('run.ranIn', { cwd: r.cwd }) : t('run.ranInAsked', { cwd: r.cwd, sent: shown.sent })].filter(Boolean).join(' · ')}</span>
      {r.outCut || r.errCut ? <><FactSep /><span className={s.faint}>{t('run.cut')}</span></> : null}
    </p>
  );
}
