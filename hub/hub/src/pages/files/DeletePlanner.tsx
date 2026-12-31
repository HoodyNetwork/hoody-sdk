// The one delete planner's dialog: every delete in pages/files opens this, and only this
// sends a delete (changes.test.tsx conformance). It reads, fresh, where each item resolves and the computer's open
// storages, asks plan.ts planDelete, then shows the refusal, a plain confirm, or a typed one. Items go one at a time
// through core's unknown-outcome lock; the first that does not end done stops the rest.
//
// One confirmed plan sends once. The press freezes what the person approved (title, lines, the typed words): from
// then on the dialog shows only that frozen plan and its outcome, never a later read, and Delete stays off for good.
// The one exception: an item that had changed since it was chosen was refused here, before anything left. A second press, in words of
// its own ("as it is now"), takes that one item by its name and kind alone and goes on with the
// same plan; an item after it that had changed too stops it again, so nothing goes that the dialog did not speak of.
// A run that stops says so: the item it stopped at keeps its own outcome (a lost answer stays "may have gone through",
// never "not sent"); only the items after it are counted as not sent. What is left is chosen again from a fresh
// listing in a new dialog, after checking that outcome, never sent from this one.
// A delete still held (it may have gone through) on these items shows its outcome and Check again, never a plan.
import { ConfirmDialog, Dialog, ErrorDetails, TextField, useStrings, type OutcomeLike } from '@kit';
import { useEffect, useRef, useState } from 'react';
export { useDeleteCheck } from './DeletePlanner.pure';
import { CHANGED, matchOf, readBackShown, useCanChange, useFilesChange, useHeldOn, usePlanReads, useRealPaths, type FilesComputer } from './data';
import { displayName, parentOf } from './logic';
import { planDelete, type DeleteItem } from './plan';
import { shownOutcome } from './changes';
import { useShares } from './shares/data';
import { sharesUiOn } from './shares/flag';
import again from './again.strings.en.json';
import strings from './strings.en.json';

type Result = { kind: OutcomeLike['kind']; code?: string } | null;
interface Sent { readonly lines: readonly string[]; readonly typed: string | null; readonly done: number; readonly running: boolean; readonly result: Result }

/** How many of several items are named; the rest is counted. */
const NAMED = 5;

interface PlannerProps {
  c: FilesComputer; items: readonly DeleteItem[]; onClose: () => void; onOpenStorage?: () => void;
  /** It went through, by its answer or by this window's own Check again: called before `onClose`. */
  onDone?: (() => void) | undefined;
}
/** What the plan knows of the folders this computer shares: their paths (and where each resolves), still being read, or
 *  a read that failed or came back with rows it could not read (`unresolved`: where a shared folder leads could not be
 *  read, so a link to it cannot be told apart; `blocked`: a shared folder whose path the Hub cannot send, so no read
 *  will ever answer while it is shared). */
type SharesKnown = { readonly paths: readonly string[] } | 'reading' | { readonly failed: true; readonly unresolved?: true; readonly blocked?: string; readonly error: unknown; readonly retry: () => void };

/** The folders this computer shares are always read before a plan is offered, whether or not this Hub draws the Shared
 *  folders section: deleting one, or anything in it, takes it from the other computer too, so the plan says so and
 *  asks for the typed confirm. The Shared folders switch (read once per opening) only chooses the words: with it off
 *  they name no sharing control, since this Hub shows none. */
export function DeletePlanner(p: PlannerProps) {
  const [sharesUi] = useState(() => sharesUiOn());
  return <SharedPlanner c={p.c} items={p.items} onClose={p.onClose} onDone={p.onDone} {...(p.onOpenStorage ? { onOpenStorage: p.onOpenStorage } : {})} sharesUi={sharesUi} />;
}

/** No plan until a whole list of what this computer shares was read since the dialog opened (a cached one may miss a
 *  share made since), and until each shared folder's own path was resolved where it can be. */
function SharedPlanner(p: PlannerProps & { sharesUi: boolean }) {
  const q = useShares('given', 'this', p.c.id, false);
  const { refetch } = q;
  useEffect(() => { void refetch(); }, [refetch]);
  const fresh = q.isFetchedAfterMount;
  const whole = fresh && !q.isError && q.data && q.data.dropped === 0 ? q.data : undefined;
  const sources = whole ? whole.rows.map((r) => r.sourcePath) : [];
  const resolved = useRealPaths(p.c, sources, !!whole);
  const shares: SharesKnown = fresh && (q.isError || (q.data !== undefined && q.data.dropped > 0))
    ? { failed: true, error: q.isError ? q.error : undefined, retry: () => void refetch() }
    : !whole || resolved === undefined ? 'reading'
    : 'failed' in resolved ? { failed: true, unresolved: true, ...(resolved.blocked?.[0] !== undefined ? { blocked: resolved.blocked[0] } : {}), error: resolved.error, retry: resolved.retry }
    : { paths: [...new Set([...sources, ...resolved.real.values()])] };
  return <Planner c={p.c} items={p.items} onClose={p.onClose} onDone={p.onDone} {...(p.onOpenStorage ? { onOpenStorage: p.onOpenStorage } : {})} shares={shares} sharesUi={p.sharesUi} />;
}

/** `sharesUi`: the Shared folders switch. Folders are shared (either way) with it off too, so every share rule always
 *  applies; only the words differ: with it off they name no sharing control, since this Hub shows none. */
function Planner({ c, items, onClose, onDone, onOpenStorage, shares, sharesUi }: PlannerProps & { shares: SharesKnown; sharesUi: boolean }) {
  const t = useStrings(strings);
  const computer = c.name || t('computer.this');
  const startName = c.name || t('computer.thisStart');
  const ta = useStrings(again);
  const del = useFilesChange('delete');
  const paths = items.map((i) => i.path);
  const reads = usePlanReads(c, paths, true);
  const [sent, setSent] = useState<Sent | null>(null);
  const once = useRef(false);
  const going = useRef(false);
  const [typedText, setTypedText] = useState('');
  // Read live: a token's capabilities can drop while the dialog is open (the send checks again).
  const canChange = useCanChange();
  const held = useHeldOn(c.id);
  const heldHere = held.filter((h) => h.identity.kind === 'delete' && paths.includes(h.identity.path));
  const allDone = sent?.result?.kind === 'done' && sent.done === items.length;
  const finish = useRef(onClose);
  const proved = useRef(false);
  finish.current = () => {
    if (allDone || proved.current) onDone?.();
    onClose();
  };
  useEffect(() => { if (allDone) finish.current(); }, [allDone]);
  // This dialog's own Check again, while it reads: what it answers decides (onCheck). State, not a ref: when the read
  // ends without a proof of its own and the holds went meanwhile, the effect runs again and closes as settled elsewhere.
  const [checking, setChecking] = useState(false);
  // Settled, here or elsewhere: the dialog draws once with no outcome, then closes. Closing unmounts it, and the kit's
  // leave watch moves the last outcome it saw to a "may have gone through" toast: never one already settled.
  const [over, setOver] = useState(false);
  useEffect(() => { if (over) finish.current(); }, [over]);
  // A pending delete settled elsewhere (the held band's Check again): nothing left to say here.
  const settled = sent?.result?.kind === 'pending' && heldHere.length === 0;
  useEffect(() => { if (settled && !checking) setOver(true); }, [settled, checking]);
  // Opened on items whose earlier delete may have gone through (below). When those holds go (proved, proved not made,
  // settled elsewhere) that view draws once more with no outcome before the plan takes its place, for the same reason.
  const heldNow = !sent && heldHere.length > 0;
  const [heldShown, setHeldShown] = useState(false);
  useEffect(() => { setHeldShown(heldNow); }, [heldNow]);

  const title = items.length === 1 ? t('delete.titleOne', { name: displayName(items[0]!.name) }) : t('delete.titleMany', { count: items.length });
  const close = (open: boolean) => { if (!open) onClose(); };
  // Proved deleted, it closes; proved NOT deleted by this read (core's stored release of every shown hold, never the
  // holds merely gone), the frozen plan stays and says it did not go through. It is never
  // sent again from here.
  const onCheck = async () => {
    const proof = { notApplied: false };
    setChecking(true);
    let ok = false;
    try { ok = await readBackShown(del.readBack, heldHere.map((h) => h.hold), proof); } finally { setChecking(false); }
    if (ok) proved.current = true;
    if (ok) setOver(true);
    else if (proof.notApplied) setSent((x) => (x && x.result?.kind === 'pending' ? { ...x, result: { kind: 'failed' } } : x));
    return ok;
  };

  // Opened on items whose earlier delete may have gone through: that outcome first; no plan, no send. Kept while its own
  // Check again reads (a hold it frees must not swap the view under the read) and until it closes. The outcome shows
  // only while a hold is here: one settled during that read (by the read or elsewhere) leaves nothing unknown to say.
  if (!sent && (heldNow || heldShown || checking || over)) {
    const pending = heldNow && !over;
    return <Dialog sign="folder" centered isOpen overlayId="files-delete-held" onOpenChange={close} title={title} role="alertdialog" body={t('delete.heldBody')} outcome={pending ? { kind: 'pending' } : undefined} onCheck={onCheck} cancelLabel={t('action.close')} />;
  }

  let view: { lines: readonly string[]; typed: string | null };
  if (sent) view = sent;
  else {
    // Still reading, or a read failed (the shared folders not read whole included): nothing can be judged yet, so
    // nothing can be sent. Check again only reads.
    const sharesFailed = shares !== 'reading' && 'failed' in shares ? shares : null;
    const refusedTitle = items.length === 1 ? t('delete.refusedTitleOne', { name: displayName(items[0]!.name) }) : t('delete.refusedTitleMany');
    const toStorage = onOpenStorage && (() => { onClose(); onOpenStorage(); });
    // A shared folder the Hub cannot read: reading again changes nothing, so its name and the way to where the sharing ends.
    if (!reads.failed && sharesFailed?.blocked !== undefined) {
      return (
        <Dialog sign="folder" centered isOpen overlayId="files-delete-blocked" onOpenChange={close} title={refusedTitle} role="alertdialog"
          body={t('delete.sharesBlocked', { folder: displayName(sharesFailed.blocked), name: startName, on: computer })} cancelLabel={t('action.close')}
          {...(toStorage && sharesUi ? { primaryLabel: t('delete.openStorage'), onPrimary: toStorage } : {})} />
      );
    }
    if (reads.failed || sharesFailed || reads.mounts === undefined || !reads.real || shares === 'reading') {
      const retry = reads.failed ? reads.retry : sharesFailed?.retry;
      return (
        <Dialog sign="folder" centered isOpen overlayId="files-delete-checking" onOpenChange={close} title={title} role="alertdialog"
          body={reads.failed ? t('delete.checkFailed') : sharesFailed ? t(sharesFailed.unresolved ? 'delete.sharesUnresolved' : 'delete.sharesFailed', { name: computer }) : t('delete.checking')}
          {...(retry ? { primaryLabel: t('action.checkAgain'), onPrimary: retry } : {})}>
          {/* noDetails: a list holding rows it could not read is no rejection; a failed read shows its own details. */}
          {!reads.failed && sharesFailed?.error ? <ErrorDetails error={sharesFailed.error} /> : null}
        </Dialog>
      );
    }
    const real = reads.real;
    const plan = planDelete(items, (p) => real.get(p) ?? p, reads.mounts, 'paths' in shares ? shares.paths : []);
    if (plan.refused) {
      const why = plan.refused === 'root' ? t('delete.root') : plan.refused === 'shareRoot' ? t(sharesUi ? 'delete.shareRoot' : 'delete.shareRootNoUi') : plan.refused === 'mountsUnknown' ? t('delete.mountsUnknown', { name: computer }) : t('delete.holdsMount', { name: plan.refused.mount || t('delete.aStorage'), computer });
      const offerStorage = toStorage && (typeof plan.refused === 'object' || (plan.refused === 'shareRoot' && sharesUi));
      return (
        <Dialog sign="folder"
          centered
          isOpen
          overlayId="files-delete-refused"
          onOpenChange={close}
          title={refusedTitle}
          role="alertdialog"
          body={why}
          cancelLabel={t('action.close')}
          {...(offerStorage ? { primaryLabel: t('delete.openStorage'), onPrimary: toStorage }
            : plan.refused === 'mountsUnknown' ? { primaryLabel: t('action.checkAgain'), onPrimary: reads.retry } : {})}
        />
      );
    }
    const folders = new Set(items.map((i) => parentOf(i.path)));
    const folder = folders.size === 1 ? [...folders][0]! : null;
    const leads = items.length === 1 ? real.get(items[0]!.path) : undefined;
    const target = leads !== undefined && leads !== items[0]!.path ? leads : null;
    const many = items.length > 1;
    view = {
      typed: plan.typed,
      lines: [
        // Another place is said of all of them only when all are there (a link in the pick may lead elsewhere).
        ...(plan.received ? [t(plan.mixed ? 'delete.receivedSome' : many ? 'delete.receivedMany' : 'delete.received')] : []),
        ...(plan.foreign ? [t(plan.mixed ? 'delete.inStorageSome' : many ? 'delete.inStorageMany' : 'delete.inStorage', { name: plan.foreign })]
          : plan.foreign !== null ? [t(plan.mixed ? 'delete.otherDiskSome' : many ? 'delete.otherDiskMany' : 'delete.otherDisk')] : []),
        ...(!plan.received && plan.foreign === null ? [t(many ? 'delete.onComputerMany' : 'delete.onComputer', { name: c.name })] : []),
        // Where it is: the folder every item is in (a pick is made in one folder), and for one item that is a link,
        // where the link leads, so a link into another place is named before it is deleted.
        ...(folder !== null ? [t('delete.inFolder', { folder })] : []),
        ...(target !== null ? [t('delete.leadsTo', { target: displayName(target) })] : []),
        ...(plan.shared ? [t('delete.shared', { name: startName })] : []),
        ...(plan.protected ? [t('delete.protected')] : []),
        ...(plan.unknownCount ? [t('delete.countUnknown')] : []),
        t('delete.noTrash'),
      ],
    };
  }

  // Stopped at an item that had changed: a second press deletes it as it is now, then goes on with those after it.
  const changed = !!sent && !sent.running && sent.result?.code === CHANGED;
  const armed = (!sent || changed) && canChange && (view.typed === null || typedText === view.typed);
  const run = async () => {
    // Single use: a second press, a retry after a partial run or a re-render never sends this plan again.
    if ((once.current && !changed) || going.current || !armed) return;
    once.current = true;
    going.current = true;
    const frozen = { lines: view.lines, typed: view.typed };
    let done = sent?.done ?? 0;
    setSent({ ...frozen, done, running: true, result: null });
    let last: Result = null;
    const first = changed ? done : -1;
    for (const [i, it] of items.entries()) {
      if (i < done) continue;
      const r = await del.run({ c, path: it.path, dir: it.dir, size: it.size, modified: it.modified, match: i === first ? 'name' : matchOf(it.dir, reads.real?.get(it.path), reads.mounts) });
      last = { kind: r.outcome, ...(r.code ? { code: r.code } : {}) };
      if (r.outcome !== 'done') break;
      done += 1;
    }
    going.current = false;
    setSent({ ...frozen, done, running: false, result: last });
  };
  // A run that stopped: the item it stopped at was sent, and its outcome (failed, or may have gone through) is shown
  // below, so it is never counted as not sent; only the items after it never left. One of several that had changed was not sent either.
  const stopped = !!sent && !sent.running && sent.done < items.length;
  const unsent = stopped ? items.length - sent.done - (changed && items.length > 1 ? 0 : 1) : 0;
  // What goes stands under "What you lose": of several each by its name (one is named in the title), then what goes with them. That
  // there is no trash is the foot's own sentence, and the folder they are in, which stays, is no loss: it stands in the first lines.
  const goes = [t('delete.shared', { name: startName }), t('delete.countUnknown')];
  const lose = [
    ...(items.length > 1 ? items.slice(0, NAMED).map((x) => ({ sign: x.dir ? 'folder' as const : 'instructions' as const, text: displayName(x.name) })) : []),
    ...(items.length > NAMED ? [{ sign: 'list' as const, text: t('delete.andMore', { count: items.length - NAMED }) }] : []),
    ...view.lines.slice(1).filter((line) => goes.includes(line)).map((text) => ({ sign: text === goes[0] ? 'share' as const : 'folder' as const, text })),
  ];
  const where = view.lines.find((line) => line === t('delete.inFolder', { folder: parentOf(items[0]?.path ?? '/') }));
  const consequences = [
    ...view.lines.slice(1).filter((line) => !goes.includes(line) && line !== where && line !== t('delete.noTrash')),
    ...(stopped && sent.done > 0 ? [t('delete.partial', { done: sent.done, count: items.length })] : []),
    ...(unsent > 0 ? [t('delete.unsent', { count: unsent })] : []),
    ...(!sent && !canChange ? [t('changes.off')] : []),
  ];
  return (
    <ConfirmDialog sign="folder" overlayId="files-delete"
      isOpen
      onOpenChange={close}
      title={title}
      tone="danger"
      body={where === undefined ? view.lines[0] : <span><span>{view.lines[0]}</span><br /><span>{where}</span></span> /* one text around both: side by side the terminal cuts them */}
      consequences={consequences}
      consequenceIcons={consequences.map(() => 'info')}
      lose={lose}
      safe={t('delete.noTrash')}
      confirmIcon="trash"
      confirmLabel={changed && sent ? ta(items.length - sent.done > 1 ? 'deleteOn' : 'delete') : t('action.delete')}
      onConfirm={() => void run()}
      confirmDisabled={!armed}
      busy={!!sent?.running}
      outcome={sent?.result && !over ? shownOutcome(sent.result.kind, sent.result.code, (key) => t(key, { name: computer })) : undefined}
      onCheck={onCheck}
      {...(sent && !sent.running ? { cancelLabel: t('action.close') } : {})}
      {...(view.typed !== null ? { typed: true } : {})}
    >
      {view.typed !== null ? (
        // Compared exactly: no trimming, so a name with spaces is typed as it is and nothing else arms Delete.
        <TextField label={t('delete.typeToConfirm', { text: view.typed })} value={typedText} onChange={setTypedText} isDisabled={!!sent} mono autoComplete="off" />
      ) : null}
    </ConfirmDialog>
  );
}
