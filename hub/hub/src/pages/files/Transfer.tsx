// Copy / Move to the other side, both sides on ONE computer.
//
// The dialog shows From and To in full (computer and whole path) and sends one change through data.ts
// useFilesChange (core's unknown-outcome lock, one change at a time on the computer): never twice, a lost answer is
// "may have gone through" with Check again, which only reads. A name taken when Files checked is never the target: the
// item goes under the Keep-both name, shown in full before the press, and Cancel is Skip; there is no Replace.
// The send is create-only; a copy takes its name atomically, a move is the program's check then rename.
//
// A move is refused before it is sent when the two folders are on different places (a storage, a shared folder,
// this computer's own disk), with the reason under the title and Copy instead as the footer primary; the files
// program's own 409 FILE_MOVE_CROSSES_DEVICES gets the same footer primary. A system path (either end) is moved only
// after its name is typed, and a folder holding an open storage is never moved; both are judged where the paths
// resolve, read fresh.
//
// One press sends once: it freezes the destination, and from then on the dialog shows only that and its outcome.
// The one exception is a move refused here because the item had changed since it was chosen (nothing left): a second press, in words
// of its own ("as it is now"), sends that same move by the item's name and kind alone.
// A lost answer settled by a read says what this tab's read proved for this very send: done closes; not copied,
// another item at the name, or not moved stays shown (verdictWords); settled elsewhere (another tab's Check again)
// says only that, never done. A file that became a folder before the copy reached it is copied whole by the files
// program: a done answer that left items out groups them by reason in folded lists and stays shown.
//
// A folder copy first walks the folder, read fresh (data.ts useTreeWalk, tree.ts): the press is armed
// only once the whole tree is read and fits what the Hub can check (at most 2,000 items, 200 folders,
// names it can read back, a files program that lists each entry's type). It says how many items go and which it
// cannot copy (pipes, sockets, devices). A lost answer, or the program's 409 COPY_INCOMPLETE, is "may have gone
// through"; its pending outcome shows the partial count in one body-font line alongside Check again.
//
// One change at a time on a computer (data.ts FILES_LOCK): while any change there may have gone through, the dialog
// says so before the press.
import { newKey } from '@core';
import { Band, Dialog, Disclosure, ItemList, RowNote, SubSection, TextField, useStrings, type ItemProps } from '@kit';
import { useEffect, useMemo, useRef, useState } from 'react';
import { shownOutcome } from './changes';
import { SKIP_LIST_MAX, skippedOf, reasonKind, verdictWords, partWords, walkRefusal } from './Transfer.pure';
import type { Result, Skipped, SkipReasonKind } from './Transfer.pure';
export { SKIP_LIST_MAX, skippedOf, verdictWords, partWords, useTransferCheck } from './Transfer.pure';
export type { TransferKind } from './Transfer.pure';
import type { TransferKind } from './Transfer.pure';
import { CHANGED, matchOf, readBackShown, transferDestOk, useCanChange, useFilesChange, useFolder, useHeldOn, usePlanReads, usePartial, useTreeWalk, verdictOf, type ChangeVars, type FilesComputer } from './data';
import { displayName, joinPath, parentOf, type Entry } from './logic';
import { useWriteOff } from './places/off';
import { Where } from './places/Where';
import placeWords from './places/where.strings.en.json';
import { ToPick } from './places/WherePick';
import { keepBothName, nameProblem, placeOf, renameTyped, storageIn } from './plan';
import type { Walk } from './tree';
import again from './again.strings.en.json';
import fileStrings from './strings.en.json';
import strings from './Transfer.strings.en.json';

export interface TransferProps {
  readonly kind: TransferKind;
  readonly c: FilesComputer;
  /** The folder the item is in, and the item as the listing showed it (its version is what the person approved). */
  readonly folder: string;
  readonly entry: Entry;
  /** The folder it opens with (the other side's, or the one asked for), on the same computer; another one can be chosen until the press. */
  readonly destFolder: string;
  /** It was made for certain, under this name in this folder: said once, right before the dialog closes. */
  readonly onMade?: (how: TransferKind, name: string, op: string, folder: string) => void;
  readonly onClose: () => void;
}

/** Modal dialog for copying or moving one item to the other pane on the same computer. */
export function TransferDialog(p: TransferProps) {
  const t = useStrings(strings);
  const tf = useStrings(fileStrings);
  const tw = useStrings(placeWords);
  const ta = useStrings(again);
  const [kind, setKind] = useState<TransferKind>(p.kind);
  const { c, folder, entry, onMade, onClose } = p;
  const [destFolder, setDestFolder] = useState(p.destFolder);
  const computer = c.name || tf('computer.this');
  const copy = useFilesChange('copy');
  const move = useFilesChange('move');
  const change = kind === 'copy' ? copy : move;
  const src = joinPath(folder, entry.name);
  const canChange = useCanChange();
  const held = useHeldOn(c.id);

  // The other side's names, read now (the pane's own read when it shows them): a taken name gets the Keep-both name.
  const dest = useFolder(c, destFolder, true);
  const taken = dest.data && !dest.isError ? dest.data.entries.map((e) => e.name) : null;
  const newName = taken ? (taken.includes(entry.name) ? keepBothName(entry.name, taken, entry.dir) : entry.name) : null;
  const nameBad = newName !== null && nameProblem(newName, destFolder, [], true) !== null;
  const target = newName !== null && !nameBad ? joinPath(destFolder, newName) : null;
  // Why nothing can go into the folder shown: said under its field.
  const off = useWriteOff(c)(destFolder) ?? (dest.isError ? tw('unread') : null);

  // A move: where both ends resolve and which storages are open, read fresh.
  const realPaths = useMemo(() => (kind === 'move' ? (destFolder === '/' ? [src] : [src, destFolder]) : []), [kind, destFolder, src]);
  const plan = usePlanReads(c, realPaths, kind === 'move');
  const realSrc = plan.real?.get(src);
  const realDest = destFolder === '/' ? '/' : plan.real?.get(destFolder);
  const mountsKnown = !!plan.mounts && plan.mounts.complete;
  const mountsList = plan.mounts ? plan.mounts.items : [];
  const holds = kind === 'move' && entry.dir && realSrc !== undefined && plan.mounts ? storageIn(src, realSrc, mountsList) : undefined;
  const fromPlace = realSrc !== undefined && plan.mounts ? placeOf(realSrc, mountsList) : null;
  const toPlace = realDest !== undefined && plan.mounts ? placeOf(realDest, mountsList) : null;
  const placesDiffer = !!fromPlace && !!toPlace && fromPlace.key !== toPlace.key;
  const mustType = kind === 'move' && ((realSrc !== undefined && renameTyped(realSrc)) || (realDest !== undefined && destFolder !== '/' && renameTyped(realDest)));
  const [typed, setTyped] = useState('');
  // The name typed for one folder is no word for another.
  const goTo = (next: string) => { setDestFolder(next); setTyped(''); };

  const [sent, setSent] = useState<{ kind: TransferKind; dest: string; name: string; op: string } | null>(null);
  const [result, setResult] = useState<Result>(null);
  const once = useRef(false);
  const heldRow = sent ? held.find((h) => h.identity.kind === sent.kind && h.identity.path === src && h.identity.dest === sent.dest) : undefined;
  const heldHere = !!heldRow;
  const overlap = !sent && held.length > 0;
  // A folder copy: its tree, read fresh until the press (tree.ts walkTree), towards the destination shown.
  const folderCopy = kind === 'copy' && entry.dir;
  const walk = useTreeWalk(c, src, target ?? '', folderCopy && !!target && !sent);

  const placeName = (pl: { key: string; label: string }) => (pl.key === '' ? c.name : pl.label || t('move.aShare'));
  let refusal: string | null = null;
  let offerCopy = false;
  if (!sent) {
    if (overlap) refusal = tf('changes.overlap', { name: computer });
    else if (taken && newName === null) refusal = t('takenNoName', { name: displayName(entry.name), folder: displayName(destFolder) });
    else if (nameBad) refusal = t('badName', { folder: displayName(destFolder) });
    else if (kind === 'move') {
      // A folder that can't be read says so under its field already.
      if (plan.failed) refusal = off === null ? t('move.checkFailed') : null;
      else if (holds) refusal = t('move.holdsMount', { name: holds.label || t('move.aStorage'), computer });
      else if (entry.dir && plan.mounts !== undefined && !mountsKnown) refusal = t('move.mountsUnknown', { computer });
      else if (placesDiffer) { refusal = t('move.places', { from: placeName(fromPlace!), to: placeName(toPlace!) }); offerCopy = true; }
    } else if (folderCopy) refusal = walkRefusal(t, walk, displayName(entry.name));
    // Changes off in this session: said as the refusal when nothing else refuses (the press is off either way).
    if (!refusal && !canChange) refusal = tf('changes.off');
  }
  // The files program's own refusal of a move across disks: the same offer, from its code.
  if (result?.kind === 'failed' && result.code === 'FILE_MOVE_CROSSES_DEVICES') offerCopy = true;
  const moveReady = kind !== 'move' || (realSrc !== undefined && realDest !== undefined && plan.mounts !== undefined && (!mustType || typed === entry.name));
  const walkReady = !folderCopy || walk.state === 'done';
  const busy = change.state === 'running';
  const ready = !sent && canChange && off === null && !!target && !refusal && moveReady && walkReady && transferDestOk(src, target ?? undefined);

  const changed = !!sent && result?.code === CHANGED;
  const send = async () => {
    // Single use: a second press or a re-render never sends this again; the destination shown is the one sent.
    if (once.current || !ready || !target || newName === null) return;
    once.current = true;
    await sendAs({ kind, dest: target, name: newName, op: newKey() }, matchOf(entry.dir, realSrc, plan.mounts));
  };
  const sendAgain = () => {
    if (!sent || !changed || busy || !canChange) return;
    setResult(null);
    void sendAs({ ...sent, op: newKey() }, 'name');
  };
  const sendAs = async (frozen: NonNullable<typeof sent>, match: ChangeVars['match']) => {
    setSent(frozen);
    const r = await change.run({ c, path: src, dest: frozen.dest, op: frozen.op, dir: entry.dir, size: entry.size, modified: entry.modified, match });
    // A done copy that left items out: a folder copy's pipes, sockets or devices, or a file that had become a folder.
    const skipped = r.outcome === 'done' && frozen.kind === 'copy' ? skippedOf(r.data) : undefined;
    setResult({ kind: r.outcome, ...(r.code ? { code: r.code } : {}), ...(skipped ? { skipped } : {}) });
  };
  // Done: whoever opened the dialog says it where the listing can't show it, and the dialog closes; one that left items out stays.
  const told = useRef(false);
  const close = () => {
    if (sent && !told.current) onMade?.(sent.kind, sent.name, sent.op, parentOf(sent.dest));
    told.current = true;
    onClose();
  };
  const closeNow = useRef(close);
  useEffect(() => { closeNow.current = close; });
  const done = result?.kind === 'done' && !result.skipped;
  useEffect(() => { if (done) closeNow.current(); }, [done]);
  // A pending send settled by a read (core's own read-back, or the held band's Check again): proved made, it closes;
  // proved NOT made, it stays and says what the read found (verdictWords). The verdict is the frozen send's.
  const settled = result?.kind === 'pending' && !heldHere;
  const sentId = sent ? { kind: sent.kind, computer: c.id, path: src, dest: sent.dest, op: sent.op } : null;
  const verdict = settled && sentId ? verdictOf(sentId) : undefined;
  const madeHere = verdict?.verdict === 'applied';
  const partial = usePartial(sentId);
  // Proved NOT made here, or settled where this tab cannot see what was proved: it stays and says so.
  const notMade = settled && !madeHere;
  useEffect(() => { if (madeHere) closeNow.current(); }, [madeHere]);
  // Copy instead (a move across places): a fresh, unsent copy dialog over the same item and folder.
  const toCopy = () => { setKind('copy'); setResult(null); setSent(null); once.current = false; };

  const shownName = sent?.name ?? newName ?? entry.name;
  const shownDest = sent?.dest ?? target ?? joinPath(destFolder, entry.name);
  const pending = !!sent && result?.kind === 'pending' && !settled;
  // Stays open with only Close (no greyed Copy/Move button): pending, proved not made, settled elsewhere, or left items out.
  const stays = notMade || !!result?.skipped || pending;
  const outcome = result?.skipped ? undefined : notMade && sentId && verdict ? { kind: 'failed' as const, message: verdictWords(t, sentId, verdict) }
    // Proved made: nothing is unknown any more, so the closing window leaves no "may have gone through".
    : notMade || madeHere ? undefined
    : result ? shownOutcome(result.kind, result.code, (key) => tf(key, { name: computer })) : undefined;
  const failedWords = result?.kind === 'failed' && result.code === 'DESTINATION_EXISTS' ? t('exists', { name: displayName(shownName), folder: displayName(destFolder) })
    : result?.kind === 'failed' && result.code === 'FILE_MOVE_CROSSES_DEVICES' ? t('move.crosses') : null;
  const finished = (!!result && result.kind !== 'pending') || notMade;
  // Fold partial-copy status into the pending outcome line instead of stacking a second box above it.
  const pendingDetail = pending && partial !== undefined ? partWords(t, sent.dest, partial) : undefined;

  const renamed = !sent && !!taken && newName !== null && newName !== entry.name && !nameBad;
  const walkShown = !sent && folderCopy && !refusal && !!target && walk.state === 'done' ? walk : null;
  const opaque = !!walkShown && walkShown.opaque.length > 0;
  const takenBody = renamed && newName !== null ? t(kind === 'copy' ? 'copy.taken' : 'move.taken', { name: displayName(entry.name), folder: displayName(destFolder), newName: displayName(newName) }) : null;
  // One body-font status line under the title: move-across-places reason, checking, folder plan, or settled elsewhere.
  const statusLine = sent
    ? (notMade && !verdict ? t('verdict.elsewhere', { folder: displayName(parentOf(sent.dest)) }) : null)
    : offerCopy && refusal ? refusal
      : refusal ? null
        : kind === 'move' && realSrc === undefined && !plan.failed ? t('move.checking')
          : folderCopy && target && walk.state === 'reading' ? t('walk.reading', { name: displayName(entry.name) })
            : walkShown ? planWords(t, walkShown, entry.name) : null;
  const dialogBody = takenBody ?? statusLine ?? undefined;
  const extraStatus = takenBody && statusLine ? statusLine : null;
  // Move across places shows the reason under the title and offers Cancel · Copy instead in the footer.
  const bandRefusal = refusal && !offerCopy ? refusal : null;
  const footerProps = offerCopy
    ? {
        primaryIcon: 'copy' as const,
        primaryLabel: t('copyInstead'),
        onPrimary: toCopy,
        primaryDisabled: false,
        cancelLabel: finished ? t('close') : undefined,
      }
    : stays
      ? { cancelLabel: t('close') }
    : changed
      ? { primaryIcon: 'arrow-right' as const, primaryLabel: ta('move'), onPrimary: sendAgain, primaryDisabled: busy || !canChange || held.length > 0, cancelLabel: t('close') }
      : {
          primaryIcon: (kind === 'copy' ? 'copy' : 'arrow-right') as 'copy' | 'arrow-right',
          primaryLabel: t(kind === 'copy' ? 'copy.primary' : 'move.primary'),
          onPrimary: () => void send(),
          primaryDisabled: !ready || busy,
          cancelLabel: finished ? t('close') : undefined,
        };

  return (
    <Dialog sign="folder" overlayId="files-transfer"
      centered
      isOpen
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={t(kind === 'copy' ? 'copy.title' : 'move.title', { name: displayName(entry.name) })}
      size="lg"
      {...(dialogBody ? { body: dialogBody } : {})}
      {...footerProps}
      busy={busy}
      // Never on the folder's button, the window's first control: Enter would open its chooser.
      initialFocus="cancel"
      // The page's own words replace the code's (the kit would map a code before a message).
      outcome={outcome ? (failedWords ? { kind: outcome.kind, message: failedWords } : outcome) : undefined}
      {...(pendingDetail ? { outcomeDetail: pendingDetail } : {})}
      // Check again only reads; what it proved decides (the settled effect closes a proved change, a not-made one stays).
      onCheck={() => readBackShown(change.readBack, heldRow ? [heldRow.hold] : [])}
    >
      <Where c={c} folder={src} label={t('from')} />
      {sent ? <Where c={c} folder={shownDest} label={t('to')} />
        : <ToPick c={c} label={t('to')} items={[{ path: src, name: entry.name, dir: entry.dir, size: entry.size, modified: entry.modified }]} folder={destFolder} onFolder={goTo} name={shownName} off={off} />}
      {extraStatus ? <RowNote>{extraStatus}</RowNote> : null}
      {/* With links it cannot compare, a lost answer cannot be checked: one quiet line below the paths. */}
      {opaque ? <RowNote>{t('walk.opaque')}</RowNote> : null}
      {/* Why links stay links is detail; what the copy leaves out stays in view (it can decide the press). */}
      {walkShown && walkShown.links.length + walkShown.opaque.length ? <Disclosure title={t('walk.linksMore')}>{t('walk.links')}</Disclosure> : null}
      {walkShown && walkShown.left.length ? <WalkLeft left={walkShown.left} /> : null}
      {bandRefusal ? <Band tone="warn" size="table" /* noDetails: a refusal the page decided (no rejection to show); the dialog's fields fix it */>{bandRefusal}</Band> : null}
      {result?.skipped && sent ? <SkippedList skipped={result.skipped} name={sent.name} folder={parentOf(sent.dest)} wasFolder={entry.dir} /> : null}
      {mustType && !sent ? (
        <TextField label={t('move.typeName', { name: entry.name })} description={t('move.protected')} value={typed} onChange={setTyped} mono autoComplete="off" />
      ) : null}
    </Dialog>
  );
}

/** What a walked folder copy will do, in words: how many items go, and whether a lost answer can be checked. */
function planWords(t: ReturnType<typeof useStrings<typeof strings>>, walk: Walk & { state: 'done' }, name: string): string {
  const count = walk.dirs.length - 1 + walk.files.length + walk.links.length + walk.opaque.length;
  const words = { name: displayName(name), count: String(count) };
  return t(count === 0 ? 'walk.planEmpty' : walk.opaque.length ? 'walk.planUnchecked' : count === 1 ? 'walk.planOne' : 'walk.plan', words);
}

/** How many of `all` rows a list leaves unshown past SKIP_LIST_MAX (`total`: the program's count when it named fewer
 *  than it left out). */
const moreOf = (all: readonly ItemProps[], total = 0) => Math.max(total, all.length) - Math.min(all.length, SKIP_LIST_MAX);

/** A copy that left items out: grouped by reason in folded lists so the dialog stays short. */
function SkippedList({ skipped, name, folder, wasFolder }: { skipped: Skipped; name: string; folder: string; wasFolder: boolean }) {
  const t = useStrings(strings);
  const words = { name: displayName(name), folder: displayName(folder), count: String(skipped.count) };
  const groups: { kind: SkipReasonKind; paths: string[] }[] = [];
  for (const x of skipped.list) {
    const k = reasonKind(x.reason);
    let g = groups.find((entry) => entry.kind === k);
    if (!g) {
      g = { kind: k, paths: [] };
      groups.push(g);
    }
    g.paths.push(x.path);
  }
  const unlisted = Math.max(0, skipped.count - skipped.list.length);
  return (
    <SubSection title={t('left.title')} state={{ kind: 'ready' }}
      description={wasFolder ? t(skipped.count === 1 ? 'skipped.folderOne' : 'skipped.folderTitle', words) : t(skipped.count === 1 ? 'skipped.one' : 'skipped.title', words)}>
      {groups.map((g) => {
        const title = t(`skipped.group.${g.kind}`, { count: g.paths.length });
        const rows: ItemProps[] = g.paths.slice(0, SKIP_LIST_MAX).map((path) => ({ id: path, title: displayName(path), mono: true }));
        const extra = g.paths.length - rows.length;
        return (
          <Disclosure key={g.kind} title={title}>
            <ItemList label={title} items={rows} />
            {extra > 0 ? <RowNote>{t('skipped.more', { count: String(extra) })}</RowNote> : null}
          </Disclosure>
        );
      })}
      {unlisted > 0 ? <RowNote>{t('skipped.more', { count: String(unlisted) })}</RowNote> : null}
    </SubSection>
  );
}

/** What a folder copy leaves out (pipes, sockets, devices), from its walk, before the press. */
function WalkLeft({ left }: { left: readonly string[] }) {
  const t = useStrings(strings);
  const rows = left.map((rel) => ({ id: rel, title: displayName(rel), mono: true }));
  const more = moreOf(rows);
  return (
    <SubSection title={t('left.title')} state={{ kind: 'ready' }} description={t('walk.left')}>
      <ItemList label={t('left.title')} items={rows.slice(0, SKIP_LIST_MAX)} />
      {more > 0 ? <RowNote>{t('skipped.more', { count: String(more) })}</RowNote> : null}
    </SubSection>
  );
}
