// Extract an archive into a new folder beside it: the dialog, a held extract's
// line in the held band, and the results kept until the person closes them. Every send goes through data.ts
// useFilesChange('extract'), core's unknown-outcome lock. The files program merges into a folder that is there and replaces its
// files, so:
//   - the folder is always a new one: the send reads the archive's folder fresh and sends nothing when the name is
//     there now (DEST_TAKEN) or the folder can't be read (DEST_UNREAD); the dialog then offers the next free name;
//   - an answer whose replaced[] is not empty (a folder made between that read and the run) says plainly that files
//     there were replaced, never a plain "Extracted"; a failure says what its answer says it left in the folder;
//   - only the send's own answer settles it (data.ts sendExtract). A lost answer, or one that does not read whole or
//     names another folder or part of the archive, stays held: "may or may not have run. Look in the folder.", with
//     Check again (reads the folder) and Stop tracking. No read of the computer's extractions settles it: they name
//     no client attempt;
//   - what an answer said is kept by realm and computer until closed (data.ts keepExtractResult): leaving Browse or
//     switching computer mid-send loses nothing; the band shows what no dialog shows.
import { useHeldQuestion } from './questionAddress';
import { Band, ConfirmDialog, Dialog, Outcome, Row, Spinner, TextButton, useStrings, type OutcomeLike } from '@kit';
import { newKey, onBump, useShownRealm } from '@core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { extractFolderName, type ExtractDone, type ExtractRun } from './archive';
import { shownOutcome } from './changes';
import { dropExtractResult, extractChangedOf, extractDoneOf, extractSent, useSentExtracts, freshListing, keepExtractResult, showingInDialog, stopExtract, useCanChange, useExtractAllowed, useExtractResults, useExtractRun, wasStopped, useFilesChange, useFolder, type ChangeIdentity, type ExtractWords, type FilesComputer } from './data';
import { blockedPath, displayName, joinPath, parentOf, partsOf } from './logic';
import { PathNameField } from '../../kit/path/PlaceLine';
import { Where } from './places/Where';
import { nameProblem } from './plan';
import { ResultBand } from './reach/reach';
import reachStrings from './reach/strings.en.json';
import s from './files.module.css';
import filesStrings from './strings.en.json';
import strings from './Archive.strings.en.json';

const leaf = (path: string) => displayName(partsOf(path).at(-1) ?? '');

type T = ReturnType<typeof useStrings<typeof strings>>;
type TF = ReturnType<typeof useStrings<typeof filesStrings>>;
/** A send's result: words (kept until closed), an outcome (pending: the held band says it; or a failure that changed
 *  nothing), or a refusal before anything went (the dialog says it). */
type Sent = { words: ExtractWords } | { outcome: OutcomeLike } | { refused: 'DEST_TAKEN' | 'DEST_UNREAD' };

/** What a done answer says, in the page's words: the counts, entries left out, and files replaced in a folder that
 *  was there (the warning, never plain "Extracted"). */
export function doneWords(t: T, d: ExtractDone, dest: string): ExtractWords {
  const where = leaf(dest);
  const words = [
    d.replaced > 0 ? t('extract.replaced', { count: d.replaced, dest: where }) : t('extract.done', { count: d.files, dest: where }),
    ...(d.skipped > 0 ? [t('extract.skipped', { count: d.skipped })] : []),
  ].join(' ');
  return { tone: d.replaced > 0 ? 'warn' : 'ok', words };
}

/** One extract sent; what came back, in the page's words. A failure whose answer says it changed files in the folder
 *  says what; one whose lists do not read says files there may have changed. */
async function sendOne(change: ReturnType<typeof useFilesChange>, c: FilesComputer, archive: string, to: string, op: string, t: T, tf: TF): Promise<Sent> {
  const r = await change.run({ c, path: archive, to, op });
  const dest = joinPath(parentOf(archive), to);
  if (r.outcome === 'done') {
    const d = extractDoneOf(r.data);
    return d ? { words: { ...doneWords(t, d, dest), dest } } : { outcome: { kind: 'pending' } };
  }
  if (r.outcome === 'not_sent' && (r.code === 'DEST_TAKEN' || r.code === 'DEST_UNREAD')) return { refused: r.code };
  if (r.outcome === 'failed') {
    const changed = extractChangedOf(r.details);
    const name = leaf(archive), where = leaf(dest);
    const ended = wasStopped(c, dest) ? 'extract.stopped' as const : 'extract.failed' as const;
    if (ended === 'extract.stopped' && changed && changed !== 'unknown' && (changed === 'none' || changed.created + changed.replaced === 0)) return { words: { tone: 'ok', words: `${t(ended, { name })} ${t('extract.stoppedClean')}` } };
    if (changed === 'unknown') return { words: { tone: 'warn', words: `${t(ended, { name })} ${t('extract.mayHaveChanged', { dest: where })}` } };
    if (changed && changed !== 'none' && changed.created + changed.replaced > 0) {
      return {
        words: {
          tone: 'warn',
          words: [
            t(ended, { name }),
            ...(changed.created > 0 ? [t('extract.leftAdded', { count: changed.created, dest: where })] : []),
            ...(changed.replaced > 0 ? [t('extract.leftReplaced', { count: changed.replaced, dest: where })] : []),
          ].join(' '),
          dest,
        },
      };
    }
  }
  return { outcome: shownOutcome(r.outcome, r.code, (key) => tf(key, { name: c.name || tf('computer.this') })) ?? { kind: r.outcome === 'pending' ? 'pending' : 'failed' } };
}

/** How far a running extract is, with the way to stop it. The computer takes a moment to stop; the send's answer then says how it
 *  ended. */
function useStop(c: FilesComputer, run: ExtractRun | undefined) {
  const t = useStrings(strings);
  const [asked, setAsked] = useState<'stopping' | 'failed' | null>(null);
  const canChange = useCanChange();
  const stop = () => {
    if (!run) return;
    setAsked('stopping');
    void stopExtract(c, run).then((ok) => { if (!ok) setAsked('failed'); });
  };
  return {
    words: asked === 'failed' ? t('extract.stopFailed') : asked ? t('extract.stopping') : null,
    button: run && canChange ? <TextButton isDisabled={asked === 'stopping'} onPress={stop}>{t('extract.stop')}</TextButton> : null,
  };
}

/** Extract `path` (an archive) into a new folder beside it. `taken`: the names the folder shows now; `onOpenFolder`: the pane
 *  goes to a folder (the one it made, once it is done). */
export function ExtractDialog({ c, path, taken, onOpenFolder, onClose }: { c: FilesComputer; path: string; taken: readonly string[]; onOpenFolder?: (path: string) => void; onClose: () => void }) {
  const t = useStrings(strings);
  const tf = useStrings(filesStrings);
  const tr = useStrings(reachStrings);
  const realm = useShownRealm();
  const folder = parentOf(path);
  const change = useFilesChange('extract');
  const listing = useFolder(c, folder, true);
  const names = useMemo(() => (listing.data && !listing.isError ? listing.data.entries.map((e) => e.name) : taken), [listing.data, listing.isError, taken]);
  const [name, setName] = useState(() => extractFolderName(partsOf(path).at(-1) ?? '', taken, folder) ?? '');
  // The name the dialog filled in itself, at the start or after a refusal: anything else in the field was typed.
  const [filled, setFilled] = useState(name);
  // This press's id: its result is kept under it (data.ts keepExtractResult) and shown here while the dialog is open.
  const [op, setOp] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<OutcomeLike | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const kept = useExtractResults(realm, c.id, false).find((r) => r.op === op);
  const run = useExtractRun(c, path, joinPath(folder, name), sending);
  const stopping = useStop(c, run);
  useEffect(() => {
    if (!op) return undefined;
    showingInDialog(op, true);
    return () => showingInDialog(op, false);
  }, [op]);
  const canChange = useCanChange();
  // The program's history read answers 403 where extract is off on that computer: then nothing can be sent.
  const allowed = useExtractAllowed(c, true);
  const problem = name === '' ? 'empty' : nameProblem(name, folder, names);
  const busy = sending || change.state === 'running';
  const shown = !!kept || !!outcome;
  const locked = busy || shown;
  const ready = canChange && allowed === true && !locked && !problem;

  const send = async () => {
    if (!ready) return;
    setNote(null);
    setSending(true);
    const id = newKey();
    setOp(id);
    // Kept whether or not this dialog still shows when the answer comes.
    const computer = c.id;
    const answered = extractSent({ op: id, realm, computer, path, dest: joinPath(folder, name) });
    try {
      const r = await sendOne(change, c, path, name, id, t, tf);
      if ('words' in r) { keepExtractResult(realm, computer, id, r.words); return; }
      if ('outcome' in r) { setOutcome(r.outcome); return; }
      // The name is there now, or the folder could not be read: nothing was sent. Read it again and offer a free name.
      setOp(null);
      if (r.refused === 'DEST_TAKEN') {
        const now = await freshListing(c, folder);
        const next = now === 'failed' ? null : extractFolderName(partsOf(path).at(-1) ?? '', now.entries.map((e) => e.name), folder);
        setName(next ?? '');
        setFilled(next ?? '');
        setNote(next ? t('extract.taken') : t('extract.noName'));
      } else setNote(t('extract.unread'));
    } finally { answered(); setSending(false); }
  };
  // The person closes the dialog: its result goes with it. A pending one stays in the held band. A context end (a
  // switch, a realm fallback, sign-out) closes it too (kit useCloseOnContextEnd): that keeps the result, and the band
  // shows it once the dialog is gone. Bump listeners run in one pass, the kit's first, so the drop waits a microtask
  // and is skipped when that pass marked an end.
  const ended = useRef(false);
  useEffect(() => onBump((reason) => { if (reason !== 'late') ended.current = true; }), []);
  const close = () => {
    if (op && kept) {
      const shut = op;
      queueMicrotask(() => { if (!ended.current) dropExtractResult(realm, c.id, shut); });
    }
    onClose();
  };
  const dest = kept?.words.dest;
  const made = onOpenFolder && dest !== undefined && !blockedPath(dest) ? dest : undefined;
  // Once the computer says that it runs, nobody has to wait here: the page's own line goes on saying how far it is.
  const buttons = !shown ? { ...(run ? { cancelLabel: t('extract.close') } : {}), primaryLabel: t('extract.primary'), onPrimary: () => void send(), primaryDisabled: !ready || busy }
    : made ? { cancelLabel: t('extract.close'), primaryLabel: tr('browse'), onPrimary: () => { close(); onOpenFolder?.(made); } }
    : { cancelLabel: t('extract.close') };
  const said = outcome ? { outcome } : {};

  return (
    <Dialog sign="folder" centered primaryIcon={made ? 'files' : 'download'}
      overlayId="files-extract"
      isOpen
      onOpenChange={(open) => { if (!open) close(); }}
      title={t('extract.title', { name: leaf(path) })}
      size="sm"
      {...buttons}
      busy={busy && !run}
      guardParams={['win', 'asel', 'bsel', 'ap', 'bp', 'a', 'b', 'acid', 'bcid', 'place', 'tab']}
      dirty={!shown && name !== filled}
      {...said}
    >
      <Where c={c} folder={folder} />
      {kept ? (
        <Band tone={kept.words.tone === 'warn' ? 'warn' : 'neutral'} size="table" /* noDetails: an answer's own words; no rejection to show */>{kept.words.words}</Band>
      ) : (
        <PathNameField
          label={t('extract.field')}
          folder={displayName(folder)}
          shown={displayName(name)}
          value={name}
          onChange={(v) => { setName(v); setNote(null); }}
          isDisabled={locked}
          errorMessage={name !== '' && problem ? tf(`name.${problem}`) : undefined}
        />
      )}
      {sending && run ? (
        <Row gap={2} justify="between">
          <Row gap={2}><Spinner /><span>{stopping.words ?? t('extract.running', { count: run.files })}</span></Row>
          {stopping.button}
        </Row>
      ) : null}
      {note ? <p className={s.note}>{note}</p> : null}
      {!canChange && !shown ? <p className={s.note}>{t('extract.changesOff')}</p> : null}
      {canChange && !shown && allowed !== true ? <p className={s.note}>{allowed === false ? t('extract.off', { name: c.name || tf('computer.this') }) : t('extract.checking')}</p> : null}
    </Dialog>
  );
}

/** One held extract in the held band: "may or may not have run", Check again (re-reads the folders shown, so the
 *  person can look; it settles nothing) and Stop tracking, warned first (core dismissOne: frees this one hold). A hold
 *  shown without its token gets no Stop tracking: nothing names the send it would free. */
export function HeldExtract({ c, id, onCheck, onStop }: { c: FilesComputer; id: ChangeIdentity; onCheck: () => Promise<void>; onStop?: () => void }) {
  const t = useStrings(strings);
  // While the computer still runs it, the line says so and can stop it; only after that is it one that may have run.
  const run = useExtractRun(c, id.path, id.dest ?? '', true);
  const stopping = useStop(c, run);
  const [asked, setAsked] = useState(false);
  useHeldQuestion('extract', asked, () => setAsked(false));
  const dest = leaf(id.dest ?? '');
  if (run) return <Band tone="neutral" size="table" actions={stopping.button}>{`${t('held.running', { name: leaf(id.path), dest })} ${stopping.words ?? t('extract.running', { count: run.files })}`}</Band>;
  return (
    <>
      <Outcome
        outcome={{ kind: 'pending' }}
        /* noDetails: a held change carries no rejection, only an unknown outcome, so there is no error to pass */
        variant="line"
        wrap
        title={t('held.extract', { name: leaf(id.path), dest })}
        onCheck={onCheck}
        {...(onStop ? { onStop: () => setAsked(true) } : {})}
      />
      {onStop ? (
        <ConfirmDialog sign="folder" confirmIcon="x"
          overlayId="files-extract-stop"
          isOpen={asked}
          onOpenChange={setAsked}
          title={t('held.stopTitle')}
          body={t('held.stopBody', { dest })}
          confirmLabel={t('held.stop')}
          onConfirm={() => { setAsked(false); onStop(); }}
        />
      ) : null}
    </>
  );
}

/** The extracts this tab sent that still run, each with how far it is and Stop. Until the computer lists one there is nothing to say. */
export function RunningExtracts({ c, realm }: { c: FilesComputer; realm: string }) {
  return <>{useSentExtracts(realm, c.id).map((x) => <RunningExtract key={x.op} c={c} path={x.path} dest={x.dest} />)}</>;
}
function RunningExtract({ c, path, dest }: { c: FilesComputer; path: string; dest: string }) {
  const t = useStrings(strings);
  const run = useExtractRun(c, path, dest, true);
  const stopping = useStop(c, run);
  if (!run) return null;
  return <Band tone="neutral" size="table" actions={stopping.button}>{`${t('held.running', { name: leaf(path), dest: leaf(dest) })} ${stopping.words ?? t('extract.running', { count: run.files })}`}</Band>;
}

/** The results kept on this computer that no dialog shows, each until the person closes it. */
export function ExtractResults({ c, realm }: { c: FilesComputer; realm: string }) {
  const kept = useExtractResults(realm, c.id, true);
  return (
    <>
      {kept.map((r) => {
        const tone = r.words.tone === 'warn' ? 'warn' : 'neutral';
        const drop = () => dropExtractResult(realm, c.id, r.op);
        if (r.words.dest) return <ResultBand key={`xres:${r.op}`} computer={c} path={r.words.dest} tone={tone} words={r.words.words} onDismiss={drop} />;
        return (
          <Band key={`xres:${r.op}`} tone={tone} size="table" onDismiss={drop} /* noDetails: an answer's own words; no rejection to show */>
            {r.words.words}
          </Band>
        );
      })}
    </>
  );
}
