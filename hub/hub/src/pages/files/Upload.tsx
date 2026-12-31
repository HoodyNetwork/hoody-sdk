// Upload reviews the plan, follows the batch and keeps uncertain uploads available for a read-only check.
import { useHeldQuestion } from './questionAddress';
import { Band, Button, Dialog, formatBytes, IconButton, ItemList, Outcome, RadioGroup, Row, RowNote, Spinner, Stack, TextButton, useIsPhone, useStrings } from '@kit';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { uploadBlocks, useCanChange, useFolder, useHeldOn, useUploadsOn, type FilesComputer, type HeldUpload } from './data';
import { displayName, joinPath, partsOf } from './logic';
import { useWriteOff } from './places/off';
import { usePlaceChoice } from './places/placeChoice';
import { useDrive, Where } from './places/Where';
import { WherePick } from './places/WherePick';
import { MAX_UNKNOWN, planOf, sendName, type Choice, type PlanRow } from './upload';
import { batchEnd, forgetItems, forgetNote, setBackground, useBatch, useBatches, useCheckNotes, useUpload, type Batch, type Item } from './uploadRun';
import { ResultBand } from './reach/reach';
import reachStrings from './reach/strings.en.json';
import strings from './Upload.strings.en.json';
import { filesIn, pathOfPick, type FolderFiles } from './uploadFolders';

type T = ReturnType<typeof useStrings<typeof strings>>;
const folderName = (c: { name: string }, folder: string) => (folder === '/' ? c.name : displayName(folder));

/** The toolbar's Upload: a button that opens the browser's file picker (several files). */
export function UploadButton({ compact, primary, isDisabled, disabledReason, onFiles }: { compact: boolean; primary?: boolean; isDisabled: boolean; disabledReason?: string; onFiles: (files: readonly File[]) => void }) {
  const reason = disabledReason ? { disabledReason } : {};
  const t = useStrings(strings);
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      {compact
        ? <IconButton variant={primary ? 'primary' : 'secondary'} icon="upload" label={t('action.upload')} isDisabled={isDisabled} {...reason} onPress={() => input.current?.click()} />
        : <Button variant={primary ? 'primary' : 'secondary'} icon="upload" chipIcon="up" isDisabled={isDisabled} {...reason} onPress={() => input.current?.click()}>{t('action.upload')}</Button>}
      <input
        ref={input}
        hidden
        type="file"
        multiple
        tabIndex={-1}
        aria-label={t('pick.label')}
        onChange={(e) => { const fs = Array.from(e.target.files ?? []); e.target.value = ''; if (fs.length) onFiles(fs); }}
      />
    </>
  );
}

// A long list leads with conflicts or files needing attention. Showing more never changes the batch.
function UploadRows<X extends { i: number; size: number }>({ rows, priority, name, note }: {
  rows: readonly X[];
  priority: (x: X) => boolean;
  name: (x: X) => string;
  note: (x: X) => string | null;
}) {
  const t = useStrings(strings);
  const first = useIsPhone() ? 5 : 8;
  const [extra, setExtra] = useState(0);
  const limit = first + extra;
  // Keep only the rows we can show, even when a progress update concerns thousands of files.
  const urgent: X[] = [];
  const rest: X[] = [];
  for (const row of rows) {
    if (rows.length > first && priority(row)) {
      urgent.push(row);
      if (urgent.length === limit) break;
    } else if (rest.length < limit) {
      rest.push(row);
    }
  }
  const visible = urgent.concat(rest.slice(0, limit - urgent.length));
  const left = rows.length - limit;
  return (
    <Stack gap={2}>
      <ItemList
        label={t('list.label')}
        items={visible.map((row) => {
          const detail = note(row);
          const size = formatBytes(row.size);
          return { id: String(row.i), title: displayName(name(row)), meta: detail ? [size, detail] : [size] };
        })}
      />
      {left > 0 ? (
        <Row wrap justify="between">
          <RowNote>{t('rows.more', { count: left })}</RowNote>
          <Button size="sm" variant="ghost" onPress={() => setExtra((n) => n + 20)}>{t('rows.showMore')}</Button>
        </Row>
      ) : null}
    </Stack>
  );
}

const ROW_KEY = { queued: 'row.queued', hashing: 'row.hashing', sending: 'row.sending', done: 'row.done', taken: 'row.taken', refused: 'row.refused', unknown: 'row.unknown', notSent: 'row.notSent' } as const;
const itemWords = (t: T, x: Item) => t(ROW_KEY[x.state]);
/** What a Check again that settled nothing says it found (uploadRun check): none of it is a proof. */
const CHECK_KEY = { absent: 'checkAbsent', partial: 'checkPartial', other: 'checkOther' } as const;
const badWords = (t: T, r: PlanRow) => (r.bad === 'tooBig' ? t('bad.tooBig') : r.bad === 'noKeepName' ? t('bad.noKeepName') : r.bad === 'deep' ? t('bad.deep') : t('bad.name'));
const OVERLAP = new Set(['HELD_OVERLAP', 'HELD', 'READ_BACK_FIRST', 'HELD_BY_OTHER', 'BUSY']);

/** What a batch did, in words (the dialog's end and the band's paused line). */
export function resultWords(t: T, b: Batch): string {
  if (b.phase === 'notSent') return OVERLAP.has(b.code ?? '') ? t('result.overlap', { computer: b.computerName }) : b.code === 'CHANGES_OFF' ? t('result.off') : t('result.notSentAll');
  const n = (st: Item['state']) => b.items.filter((x) => x.state === st).length;
  const failed = n('taken') + n('refused');
  return [
    ...(n('done') ? [t('result.done', { count: n('done') })] : []),
    ...(n('unknown') ? [t('result.unknown', { count: n('unknown') })] : []),
    ...(failed ? [t('result.failed', { count: failed })] : []),
    ...(n('notSent') ? [t('result.notSent', { count: n('notSent') })] : []),
  ].join(' ');
}

function progressOf(b: Batch) {
  const fin = b.items.filter((x) => x.state !== 'queued' && x.state !== 'hashing' && x.state !== 'sending');
  return { done: fin.length, count: b.items.length, bytes: fin.reduce((a, x) => a + x.size, 0), total: b.items.reduce((a, x) => a + x.size, 0) };
}

/** The Upload dialog: the plan, then the batch it started. `taken`: the names the folder lists now. `folders`: the
 *  folders dropped with the files; what is in them is read first and goes with its paths. `onOpenFolder`: goes to the folder the files went into,
 *  given only when that is not the one shown (a drop on a folder's row). `c` and `folder`: the place it opens with; another one can be
 *  chosen until it starts. */
export function UploadDialog({ c: first, folder: goal, files: loose, folders, onOpenFolder: openGoal, onClose }: { c: FilesComputer; folder: string; files: readonly File[]; folders?: readonly FileSystemEntry[]; onOpenFolder?: (() => void) | undefined; onClose: () => void }) {
  const t = useStrings(strings);
  const tr = useStrings(reachStrings);
  const up = useUpload();
  const canChange = useCanChange();
  // The dialog says which computer the files go to, whole path and all (WherePick), and stops when nothing may go there.
  const at = usePlaceChoice(first, goal);
  const { c, folder, off } = at;
  const onOpenFolder = at.moved ? at.open : openGoal;
  // The names the folder holds now (the folder shown, or the folder a drop on its row named): the plan waits for them.
  const listing = useFolder(c, folder, !at.waiting);
  const entries = at.waiting || listing.isError ? undefined : listing.data?.entries;
  const taken = useMemo(() => (entries ?? []).map((e) => e.name), [entries]);
  const [choice, setChoice] = useState<Choice>('keep');
  const [found, setFound] = useState<FolderFiles | null>(null);
  const reading = !!folders?.length && !found;
  useEffect(() => {
    if (!folders?.length) return;
    let gone = false;
    void filesIn(folders, () => gone).then((x) => { if (!gone) setFound(x); });
    return () => { gone = true; };
  }, [folders]);
  const files = useMemo(() => (found ? [...found.files, ...loose] : loose), [found, loose]);
  const plan = useMemo(() => planOf(folder, taken, files.map((f) => ({ name: pathOfPick(f), size: f.size })), choice), [folder, taken, files, choice]);
  const [batchId, setBatchId] = useState<string | undefined>();
  const [starting, setStarting] = useState(false);
  const batch = useBatch(batchId);
  const where = folderName(c, folder);
  // The whole path stands right below the title (Where).
  const drive = useDrive(c, folder);
  const short = drive?.path === folder ? drive.name : folderName(c, partsOf(folder).at(-1) ?? '/');
  const picks = plan.rows.flatMap((r) => { const as = sendName(r, choice); return as ? [{ as, file: files[r.i]! }] : []; });
  const anyTaken = plan.rows.some((r) => r.taken && !r.bad);
  const takenFolders = anyTaken && plan.rows.every((r) => !r.taken || r.name.includes('/'));
  const bad = plan.rows.filter((r) => r.bad).length;

  // The batch is in this tab's store from the press on (before its hold is admitted); start() answers only when it
  // ends, so the dialog follows the newest batch of this folder until then.
  const start = async () => {
    setStarting(true);
    const b = await up.start(c, folder, picks);
    setBatchId(b.id);
    setStarting(false);
  };
  const live = useBatches(c.id).filter((b) => b.folder === folder).at(-1);
  const shown = batch ?? (starting ? live : undefined);
  // This dialog gone while its batch still runs (closed, or the page went on): the page says how it ended.
  const out = shown?.phase === 'running' ? shown.id : null;
  const last = useRef(out);
  useEffect(() => { last.current = out; }, [out]);
  useEffect(() => () => { if (last.current !== null) setBackground(last.current, true); }, []);

  if (shown) {
    const running = shown.phase === 'running';
    const p = progressOf(shown);
    // Closed once it ended, the person has read here what was not uploaded: the page's band does not say it again.
    const close = () => { onClose(); if (!running) forgetItems(shown.id, ['refused', 'taken']); };
    const leads = !running && onOpenFolder && shown.items.some((x) => x.state === 'done');
    return (
      <Dialog sign="folder" centered overlayId="files-upload-progress"
        isOpen
        onOpenChange={(open) => { if (!open) close(); }}
        title={t('title', { folder: short })}
        size="lg"
        cancelLabel={t('close')}
        {...(running ? { primaryLabel: t('cancel'), primaryVariant: 'secondary' as const, primaryChip: false, onPrimary: () => up.cancel(shown.id) } : leads ? { primaryLabel: tr('browse'), primaryIcon: 'files' as const, onPrimary: () => { close(); onOpenFolder(); } } : {})}
      >
        <Stack>
          <Where c={c} folder={folder} />
          {running
            ? <Row gap={2}><Spinner /><span>{t('progress', { done: String(p.done), count: p.count, bytes: formatBytes(p.bytes), total: formatBytes(p.total) })}</span></Row>
            : <p>{resultWords(t, shown)}</p>}
          {running ? <RowNote>{t('background')}</RowNote> : null}
          <UploadRows
            key={shown.id}
            rows={shown.items}
            priority={(x) => x.state !== 'done' && x.state !== 'queued'}
            name={(x) => x.as}
            note={(x) => itemWords(t, x)}
          />
        </Stack>
      </Dialog>
    );
  }

  // `off` stands in the row of the place already.
  const problem = off ? null : (listing.isError ? t('problem.unlisted') : reading ? null : !files.length && found?.empty ? t('folders.nothing') : plan.problem ? t(`problem.${plan.problem}`) : null);
  return (
    <Dialog sign="folder" centered overlayId="files-upload"
      isOpen
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={t('title', { folder: short })}
      size="lg"
      primaryIcon="upload"
      primaryLabel={t('primary', { count: picks.length })}
      onPrimary={() => void start()}
      primaryDisabled={!!off || !!problem || reading || !entries || !picks.length || !canChange || starting}
      busy={starting}
      // Never on the place's button, the window's first control: Enter would open its chooser.
      initialFocus="cancel"
    >
      <Stack>
        <WherePick at={at} isDisabled={starting} />
        {reading ? <Row gap={2}><Spinner /><span>{t('folders.reading')}</span></Row> : <p>{t('summary', { count: files.length, bytes: formatBytes(plan.bytes) })}{bad ? ` ${t('bad.count', { count: bad })}` : ''}</p>}
        {problem ? <Band tone="warn" size="table" /* noDetails: a limit of the plan, nothing was sent */>{problem}</Band> : null}
        {found?.empty && files.length ? <RowNote>{t('folders.empty')}</RowNote> : null}
        {found?.unread ? <Band tone="warn" size="table" /* noDetails: the browser could not read them, nothing was sent */>{t('folders.unread', { count: found.unread })}</Band> : null}
        {anyTaken ? (
          <RadioGroup variant="cards" columns={2} orientation="vertical"
            label={t('taken.title', { folder: where })}
            options={[{ value: 'keep' as const, label: t(takenFolders ? 'choice.keepFolder' : 'choice.keep') }, { value: 'skip' as const, label: t('choice.skip') }]}
            value={choice}
            onChange={(v) => setChoice(v as Choice)}
          />
        ) : null}
        <UploadRows
          rows={plan.rows}
          priority={(r) => !!r.bad || r.taken}
          name={(r) => r.name}
          note={(r) => {
            const as = sendName(r, choice);
            return r.bad ? badWords(t, r) : r.taken ? (as ? t('row.as', { name: displayName(as) }) : t('row.skip')) : null;
          }}
        />
      </Stack>
    </Dialog>
  );
}

// ── the band ─────────────────────────────────────────────────────────────────────────────────────────────
/** Names a line spells out before "And N more files". */
const NAMED = 5;
/** Every upload line of one computer: this tab's batches, the held batch, and what a Check again found. */
export function HeldUploads({ c }: { c: FilesComputer }) {
  const t = useStrings(strings);
  const held = useUploadsOn(c.id);
  const mine = useBatches(c.id);
  const notes = useCheckNotes(c.id);
  const up = useUpload();
  // Continue is offered only while changes are on (uploadGate refuses CHANGES_OFF at send time too).
  const canChange = useCanChange();
  // While another change on the computer is out or may have gone through, Continue would be refused: it is off and says so.
  const waits = useHeldOn(c.id).length > 0 || held.some(uploadBlocks);
  const offIn = useWriteOff(c);
  const lines: ReactNode[] = [];
  for (const b of mine) {
    if (b.phase === 'running') {
      const p = progressOf(b);
      lines.push(<Band key={`run:${b.id}`} tone="neutral" size="table" actions={<TextButton onPress={() => up.cancel(b.id)}>{t('cancel')}</TextButton>}>{t('held.running', { folder: folderName(c, b.folder), done: String(p.done), count: p.count })}</Band>);
    }
  }
  for (const h of held) lines.push(<HeldUploadLine key={`held:${h.hold.id}`} c={c} held={h} />);
  const ends = mine.map((b, i) => ({ b, end: batchEnd(b, mine.slice(i + 1)) }));
  for (const { b, end: { left } } of ends) {
    // Files this tab did not send, with nothing held for them (the hold went): Continue sends them.
    if (!left || held.some((h) => h.meta?.batch === b.id)) continue;
    lines.push(<Band key={`left:${b.id}`} tone="warn" size="table" /* noDetails: files this tab never sent; there is no rejection */ actions={canChange ? <TextButton isDisabled={waits || offIn(b.folder) !== null} disabledReason={offIn(b.folder) ?? t('result.overlap', { computer: c.name })} onPress={() => void up.resume(c, b.id)}>{t('continue')}</TextButton> : undefined} onDismiss={() => forgetItems(b.id, ['notSent'])}>{t('held.paused', { count: left, folder: folderName(c, b.folder) })}</Band>);
  }
  // What a batch that ended with no dialog over it uploaded, into which folder, with the way there (as the dialog's own end has).
  for (const { b, end: { done } } of ends) {
    if (!done) continue;
    const words = [t('title', { folder: folderName(c, b.folder) }), t('result.done', { count: done })].join(': ');
    lines.push(<ResultBand key={`done:${b.id}`} computer={c} path={b.folder} tone="ok" words={words} onDismiss={() => setBackground(b.id, false)} />);
  }
  // Files the computer did not take, for a person who closed the dialog while the upload ran; not one a later upload put there.
  for (const { b, end } of ends) {
    for (const why of ['refused', 'taken'] as const) {
      const names = end[why].map((x) => displayName(joinPath(b.folder, x.as)));
      if (!names.length) continue;
      const more = names.length - NAMED;
      const said = [`${t(ROW_KEY[why])} (${names.slice(0, NAMED).join(', ')})`, more > 0 ? t('rows.more', { count: more }) : ''].join(' ').trim();
      lines.push(<Band key={`${why}:${b.id}`} tone="warn" size="table" onDismiss={() => forgetItems(b.id, [why])} /* noDetails: the row's own words, as in the dialog; the batch keeps no rejection */>{said}</Band>);
    }
  }
  for (const n of notes) {
    const name = displayName(partsOf(n.path).at(-1) ?? n.path);
    const folder = displayName('/' + partsOf(n.path).slice(0, -1).join('/'));
    lines.push(<Band key={n.key} tone="neutral" size="table" onDismiss={() => forgetNote(n.key)} /* noDetails: a read settled it; there is no rejection */>{t(`note.${n.found}`, { name, folder })}</Band>);
  }
  return lines.length ? <>{lines}</> : null;
}

function HeldUploadLine({ c, held }: { c: FilesComputer; held: HeldUpload }) {
  const t = useStrings(strings);
  const up = useUpload();
  const mine = useBatches(c.id);
  const canChange = useCanChange();
  const waits = useHeldOn(c.id).length > 0;
  const off = useWriteOff(c)(held.meta?.folder ?? '/');
  // The Stop tracking question belongs to the hold it was opened on (this send, this version of its record): when
  // another tab's Check again or Continue moves the record under the open question, the question is dropped, never
  // answered for the newer state (AGENTS.md "Attempts bind to their target"). The person asks again on what shows now.
  const [asked, setAsked] = useState<HeldUpload | null>(null);
  const stopping = asked !== null && asked.hold.incarnation === held.hold.incarnation && asked.hold.metaVersion === held.hold.metaVersion;
  if (asked !== null && !stopping) setAsked(null);
  const setStopping = (on: boolean) => setAsked(on ? held : null);
  useHeldQuestion('upload', stopping, () => setStopping(false));
  // The last Check again decided nothing: a read failed ('read'), the folder holds none of the names now ('absent': no
  // proof, an upload still arriving may yet land), a file there is shorter than the one sent ('partial'), or a name holds other bytes ('other').
  const [failed, setFailed] = useState<false | 'read' | 'absent' | 'partial' | 'other'>(false);
  const m = held.meta;
  if (m && held.hold.inFlight === 'here') return null; // this tab's running batch has its own line
  if (m && held.hold.inFlight === 'elsewhere') return <Band tone="neutral" size="table">{t('held.elsewhere', { folder: folderName(c, m.folder) })}</Band>;
  const stop = stopping && asked ? <StopUploads c={c} held={asked} onClose={() => setStopping(false)} /> : null;
  if (!m) {
    return (
      <>
        <Band tone="warn" size="table" actions={<TextButton onPress={() => setStopping(true)}>{t('stop')}</TextButton>} /* noDetails: an unreadable hold; there is no rejection */>{t('held.unreadable', { computer: c.name })}</Band>
        {stop}
      </>
    );
  }
  const where = folderName(c, m.folder);
  const own = mine.find((b) => b.id === m.batch);
  const leftHere = own ? own.items.filter((x) => x.state === 'notSent' && x.code !== 'NOT_PICKED').length : 0;
  const names = m.files.map((f) => displayName(partsOf(f.path).at(-1) ?? f.path)).join(', ');
  const unknownWords = `${t('held.unknown', { count: m.files.length, folder: where, names })} ${t('held.blocks', { computer: c.name })}`;
  const stopWords = leftHere ? (m.files.length >= MAX_UNKNOWN ? t('held.tooMany') : t('held.paused', { count: leftHere, folder: where })) : m.left ? t('held.left', { count: m.left }) : null;
  return (
    <>
      {m.files.length ? (
        <Outcome
          outcome={{ kind: 'pending' }}
          /* noDetails: an unknown outcome carries no rejection, only the files that may have gone through */
          variant="line"
          wrap
          detail={failed && failed !== 'read' ? `${t(CHECK_KEY[failed], { folder: where })} ${unknownWords}` : failed ? `${t('checkFailed')} ${unknownWords}` : unknownWords}
          onCheck={async () => { const ok = await up.check(c, held); setFailed(ok === true ? false : ok === false ? 'read' : ok); }}
        />
      ) : null}
      <Band
        tone="warn"
        size="table"
        /* noDetails: the batch's own words say what is where; there is no rejection object to show */
        actions={(
          <>
            {canChange && leftHere && m.files.length < MAX_UNKNOWN ? <TextButton isDisabled={waits || off !== null} disabledReason={off ?? t('result.overlap', { computer: c.name })} onPress={() => void up.resume(c, m.batch)}>{t('continue')}</TextButton> : null}
            {m.files.length
              ? <TextButton onPress={() => setStopping(true)}>{t('stop')}</TextButton>
              /* Only files never sent: nothing may have gone through, so no warning is needed to stop remembering them. */
              : <TextButton onPress={() => void up.stopTracking(held).then((ok) => { if (ok) forgetItems(m.batch, ['notSent']); })}>{t('dismiss')}</TextButton>}
          </>
        )}
      >
        {stopWords ?? t('held.tracking', { folder: where })}
      </Band>
      {stop}
    </>
  );
}

/** The warned Stop tracking: frees the batch's hold (only the version shown, never while a send is out). */
function StopUploads({ c, held, onClose }: { c: FilesComputer; held: HeldUpload; onClose: () => void }) {
  const t = useStrings(strings);
  const up = useUpload();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const folder = held.meta ? folderName(c, held.meta.folder) : '/';
  return (
    <Dialog sign="folder" centered overlayId="files-upload-stop"
      isOpen
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={t('stopTitle')}
      body={t('stopBody', { computer: c.name, folder })}
      size="sm"
      primaryLabel={t('stop')}
      onPrimary={() => { setBusy(true); void up.stopTracking(held).then((ok) => { setBusy(false); if (ok) onClose(); else setFailed(true); }); }}
      busy={busy}
      outcome={failed ? { kind: 'failed', message: t('stopFailed') } : undefined}
    />
  );
}
