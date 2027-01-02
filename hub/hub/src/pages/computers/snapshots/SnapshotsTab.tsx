// The Snapshots tab of one computer (snapshots and folder downloads; `backups` in addresses): At a glance first
// (SnapshotsGlance), then the kept snapshots as a table (Take snapshot in the card head opens a drawer; Restore is the
// one button of each row and the rest is in its ⋯ menu; every held change and outcome shows in the card's notices),
// then Download folders (ZipBackup): chosen folders downloaded through the files program as .zip files. The computer
// menu's "Take a snapshot…" opens this tab with `take=1`: once the list is read the Take drawer opens (when Take is on),
// and the key is dropped so a reload does not reopen it.
//
// Contract, in plain words:
//   - Take sends one POST with the typed name as the alias (a valid name is kept whole), never twice. A lost answer
//     holds the change under its lock (computer.snapshot): the form is replaced by the held band until a fresh
//     snapshots read shows that name (Check again, reads only) or the person dismisses exactly the shown hold.
//   - "New computer from this" opens the copy form for that snapshot in a drawer (the API's copy with
//     source_snapshot and the snapshot's created time). Its lost answer is held the same way (computer.copy_snapshot)
//     until a fresh computers list shows a new row naming exactly that origin, handed to the host (logic.ts
//     copyFromProved), or the person dismisses it. The tab shows a held copy above the list, and the drawer, opened
//     again or remounted, shows the held change, never a fresh form.
//   - Delete asks first, naming the snapshot, then sends one DELETE (computer.snapshot_delete). A lost answer is held
//     the same way and proved only by a fresh list without that name. At the cap Take is off, with the reason and a
//     pointer to Delete.
//   - Restore asks first, saying what is lost, then sends one PATCH (computer.snapshot_restore) with a fresh request
//     id. A lost answer is held the same way until the computer's receipt names that request id (Check again reads
//     the computer: logic.ts restoreProved) or the person dismisses it.
//   - Restore, Rename and New computer send the snapshot's created time as the list returned it: the API answers
//     SNAPSHOT_REPLACED when the name now holds another snapshot (nothing done); the tab says so and reads the list.
//   - Rename opens a small form for the snapshot's label (the API's alias; empty removes it) and sends one PATCH
//     (computer.snapshot_rename); held and proved by the new label in a fresh list.
//   - Take can name how many days to keep the snapshot (optional, 1 to 3650).
//   - Refusals keep their code's sentence and their Details; an unknown outcome is never shown as failed (core's
//     runner).
//   - A session without the snapshots permission sees why, and nothing is read or sent. `canWrite` (the page's
//     account right) gates making a computer.
import { useWindowRequest } from '../parts/DetailView.windows';
import { NotAllowed } from '../parts/NotAllowed';
import { TabColumn } from '../parts/TabA';
import { AnatomySection, artSnapshot, Band, Beside, Button, ConfirmDialog, createColumnHelper, DataTable, Drawer, Drawing, EmptyState, flagged, Form, FormSection, formatBytes, formatDate, formatDateTime, FormFooter, HeldBand, IconMark, NumberTextField, Outcome, OutcomeBanner, RowNote, Select, Stack, Tag, TextField, When, useCopyEntry, useSearchParam, useStrings, type ActionSpec, type OutcomeLike, type RowActionEntry, type SectionState } from '@kit';
import { hostEnv, readBeforeSend, useCan, useCore } from '@core';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { pressBefore, pressRealm, useAllProjects, useComputers, useHostRealm, useProjects, usePlaceServers, useShownRealm } from '../data';
import { bucket, copyRoom, copyWait, selOf, serverWords, validName } from '../logic';
import { CopyWays } from '../parts/create/CopyWays';
import { PaidNotice } from '../parts/create/PaidNotice';
import { CopyRulesGroup } from '../parts/CopyRules';
import { useCopyRules } from '../parts/CopyRules.pure';
import { ServerPick } from '../../../kit/pick';
import pageStrings from '../strings.en.json';
import ruleStrings from '../parts/CopyRules.strings.en.json';
import { useNewProject } from '../beside';
import { ProjectPick, realmProject, realmRefused } from '../parts/ProjectPick';
import { sharedWithMe } from '../parts/projectPerms.logic';
import { refusal, useRunner } from '../parts/runner';
import { useOut } from '../parts/useOut';
import type { Computer, Project } from '../types';
import { COPY_FROM_LOCK, DROP_LOCK, RENAME_LOCK, RESTORE_LOCK, SNAP_LOCK, newRequestId, type CopyFromVars, type RenameVars, type RestoreVars, type TakeVars, useCopyFromSnapshot, useDropSnapshot, useRenameSnapshot, useRestoreReceipt, useRestoreSnapshot, useSnapshots, useTakeSnapshot } from './data';
import { MAX_LABEL, canTakeNow, restoreOvertaken, cleanExpiry, cleanLabel, copyNameFrom, defaultSnapName, freeName, validSnapName, type Snapshot, type SnapshotList } from './logic';
import { SnapshotsGlance } from './Glance';
import { ZipBackup } from './ZipBackup';
import strings from './strings.en.json';

const CODES = [
  'COMPUTER_SNAPSHOT_LIMIT', 'SNAPSHOT_OPERATION_IN_PROGRESS', 'SNAPSHOT_INVENTORY_UNAVAILABLE', 'COMPUTER_NAME_IN_USE',
  'COMPUTER_NETWORK_POLICY_MISSING', 'COMPUTER_OPERATION_IN_PROGRESS', 'COMPUTER_QUARANTINED', 'SNAPSHOT_REPLACED',
  'COMPUTER_CHANGED_DURING_REQUEST', 'SNAPSHOT_RESTORED_NOT_STARTED',
] as const;
type Code = (typeof CODES)[number];
const isCode = (c: unknown): c is Code => (CODES as readonly unknown[]).includes(c);
type Shown = (OutcomeLike & { data?: unknown }) | undefined;
const col = createColumnHelper<Snapshot>();
// A time the server sent that is not a time is shown as it came, never thrown on.
const when = (at: string) => (Number.isNaN(Date.parse(at)) ? at : formatDateTime(at));
// The day alone, for a row's quiet line (its exact time is the note's tooltip).
const day = (at: string) => (Number.isNaN(Date.parse(at)) ? at : formatDate(at));
const SEP = ' · ';

/** A restore refused because this computer shares a folder: the kit's words say both ways on, and the buttons open them
 *  (a new computer from the refused snapshot, this computer's shared folders). `ways` false: the words alone. */
function SharesRefused({ error, ways, busy, onNew, onShares }: { error: unknown; ways: boolean; busy: boolean; onNew: (() => void) | null; onShares: (() => void) | null }) {
  const t = useStrings(strings);
  const actions = ways ? (
    <>
      {onNew ? <Button size="sm" icon="plus" {...(busy ? { isDisabled: true, disabledReason: t('row.busy') } : {})} onPress={onNew}>{t('snap.row.new')}</Button> : null}
      {onShares ? <Button size="sm" onPress={onShares}>{t('restore.openShares')}</Button> : null}
    </>
  ) : undefined;
  return <OutcomeBanner kind="failed" error={error} actions={actions} />;
}

/** What a place that draws the snapshots itself gets: the list and its state, the notices, and every action as this tab
 *  offers it (`draw`). The windows, the sends and their checks stay here. */
export interface SnapshotParts {
  allowed: boolean;
  list: SnapshotList | undefined;
  items: readonly Snapshot[];
  state: SectionState;
  notices: ReactNode;
  take: ActionSpec;
  actions: (x: Snapshot) => RowActionEntry[];
}

/** Show saved snapshots, the actions available for each and the folder download tools. */
export function SnapshotsTab({ computer: c, canWrite, shownProjects, draw }: { computer: Computer; canWrite: boolean; shownProjects?: readonly Project[] | undefined; draw?: ((p: SnapshotParts) => ReactNode) | undefined }) {
  const t = useStrings(strings);
  const pageWords = useStrings(pageStrings);
  const copyEntry = useCopyEntry();
  const ruleWords = useStrings(ruleStrings);
  const canSnap = useCan('computers.features.snapshots');
  const canCopy = canWrite && canSnap;
  const out = useOut();
  const account = useCore().account;
  const id = c.id;
  const list = useSnapshots(id, canSnap);
  const computers = useComputers();
  const projects = useProjects();
  const shownRealm = useShownRealm();
  const hostRealm = useHostRealm();
  // The servers a computer may go on: a paid server too (its subscription's), not only the servers list.
  const serverRead = usePlaceServers();
  const servers = serverRead.data;
  const take = useRunner(useTakeSnapshot(), {
    lock: SNAP_LOCK,
    change: 'take',
    pick: (i) => i.computer === id,
    vars: (i): TakeVars => ({ id: String(i.computer ?? ''), name: String(i.name ?? '') }),
  });
  const copy = useRunner<CopyFromVars>(useCopyFromSnapshot(), {
    lock: COPY_FROM_LOCK,
    change: 'copyFrom',
    pick: (i) => i.computer === id,
    vars: (i) => ({ id: String(i.computer ?? ''), snapshot: String(i.snapshot ?? ''), createdAt: String(i.createdAt ?? ''), name: String(i.name ?? ''), project: String(i.project ?? ''), server: '', rules: { firewall: false, network: false } }),
  });
  const drop = useRunner(useDropSnapshot(), {
    lock: DROP_LOCK,
    change: 'drop',
    pick: (i) => i.computer === id,
    vars: (i) => ({ id: String(i.computer ?? ''), name: String(i.name ?? '') }),
  });
  const restore = useRunner<RestoreVars>(useRestoreSnapshot(), {
    lock: RESTORE_LOCK,
    change: 'restore',
    pick: (i) => i.computer === id,
    vars: (i) => ({ id: String(i.computer ?? ''), name: String(i.name ?? ''), requestId: String(i.requestId ?? ''), createdAt: String(i.createdAt ?? '') }),
  });
  // A held restore's computer row: Check again reads its receipt (data.ts restoreComputer). Read only while one is held.
  const receipt = useRestoreReceipt(id, canSnap && restore.held !== null);
  // The receipt names another restore (the API moves it only forward): this one can never be confirmed here, and the
  // band says so. The hold stays until the warned Stop tracking.
  const overtaken = restoreOvertaken(restore.held, receipt.data);
  const rename = useRunner<RenameVars>(useRenameSnapshot(), {
    lock: RENAME_LOCK,
    change: 'rename',
    pick: (i) => i.computer === id,
    vars: (i) => ({ id: String(i.computer ?? ''), name: String(i.name ?? ''), alias: typeof i.alias === 'string' ? i.alias : null, createdAt: String(i.createdAt ?? '') }),
  });
  // The snapshot the delete or restore question names: confirming acts on exactly it, never a row that moved under it.
  const [asking, setAsking] = useState<Snapshot | null>(null);
  const [restoring, setRestoring] = useState<Snapshot | null>(null);
  // The snapshot the last restore was sent for: a refusal for shared folders offers a new computer from exactly it.
  const [tried, setTried] = useState<Snapshot | null>(null);
  // The snapshot whose label is being edited, the typed label, and whether it was changed from the current one.
  const [renaming, setRenaming] = useState<Snapshot | null>(null);
  const [label, setLabel] = useState('');
  const [days, setDays] = useState('');
  // The Take drawer is open. It closes on a proved snapshot; a held one keeps its band in the drawer and in the card.
  const [taking, setTaking] = useState(false);
  // A delete that failed because another session had already removed the snapshot: named only once a fresh, complete
  // list confirms it is gone.
  const [gone, setGone] = useState<string | null>(null);
  // A delete asks the server's list first, as a restore does: what stopped it, in words (nothing was sent).
  const [dropStop, setDropStop] = useState<{ kind: 'changed' | 'unread'; name: string } | null>(null);
  // A restore asks the server's list first: what stopped it, in words (nothing was sent), and the read in flight.
  const [stopped, setStopped] = useState<{ kind: 'missing' | 'changed' | 'unread'; name: string } | null>(null);
  // Take reads the list first: what stopped it, in words (nothing was sent), and the read in flight.
  const [takeStop, setTakeStop] = useState<{ kind: 'taken' | 'unread'; name: string } | null>(null);
  const [takeReading, setTakeReading] = useState(false);
  // The list read before a restore or a delete, while it is in flight: its band names which one waits on it.
  const [checking, setChecking] = useState<'restore' | 'drop' | null>(null);
  const items = useMemo(() => list.data?.items ?? [], [list.data]);
  const [name, setName] = useState('');
  // A typed name is the person's: a list read that moves (refetch, a new snapshot) never replaces it.
  const [typed, setTyped] = useState(false);
  const [from, setFrom] = useState<Snapshot | null>(null);
  const rules = useCopyRules(from ? id : '');
  // The new computer's project is picked from every project; the others are read once its form opens.
  const everyProject = useAllProjects(projects.data, from !== null);
  const [copyName, setCopyName] = useState('');
  const [project, setProject] = useState('');
  // The picked server; the one shown and sent is derived from the room below (`server`).
  const [picked, setServer] = useState('');
  // The copy form was changed from its suggestion: closing it asks before the change is lost.
  const [edited, setEdited] = useState(false);
  // A rename or a copy reads the list first (`formReading`) and sends only for the snapshot its form was opened on:
  // what stopped it, in words (nothing was sent).
  const [formStop, setFormStop] = useState<{ form: 'rename' | 'from'; kind: 'missing' | 'changed' | 'unread'; name: string } | null>(null);
  const [formReading, setFormReading] = useState(false);
  // Only the computer's own server: a new computer from a snapshot stays on its machine (copyRoom).
  const room = useMemo(() => copyRoom(servers, c), [servers, c]);
  // A paid server that takes no computer now says why (a payment due, on hold, being set up or changed), never "no room",
  // in the words Get a computer uses (the page's own strings).
  const wait = copyWait(servers, c);
  // Only a server the room offers NOW is shown and sent: a refresh that fills or drops the source's server leaves
  // nothing to send, and a list that arrives after the drawer opened picks its one server (copyRoom offers at most one).
  const server = room.some((x) => x.id === picked) ? picked : (room[0]?.id ?? ''); // always in the room, or ''
  // The room at the moment of sending, read after the snapshot recheck (an answer that arrives in between counts).
  const roomNow = useRef(room);
  roomNow.current = room;
  // A proved change moves the page's computers list (a count, a new row): read it again.
  const done = () => void computers.refetch();
  // A new computer also moves its server's room (computer_capacity), as the page's own create and copy (view.tsx reload).
  const made = () => {
    done();
    void serverRead.refetch();
  };

  // Nothing kept from another computer: the suggested name, the closed copy form, the last outcome.
  useEffect(() => {
    setFrom(null);
    setTyped(false);
    take.reset();
    copy.reset();
    drop.reset();
    restore.reset();
    rename.reset();
    setAsking(null);
    setRestoring(null);
    setTried(null);
    setRenaming(null);
    setDays('');
    setTaking(false);
    setGone(null);
    setDropStop(null);
    setStopped(null);
    setTakeStop(null);
    setChecking(null);
    setTakeReading(false);
    setFormStop(null);
    setFormReading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  // The computer the tab shows now (null once it is gone): a list read that answers after the tab moved to another
  // computer sends nothing and sets nothing.
  const shownId = useRef<string | null>(id);
  useEffect(() => {
    shownId.current = id;
    return () => {
      shownId.current = null;
    };
  }, [id]);
  useEffect(() => {
    if (!typed && !take.busy && !take.held) setName(freeName(defaultSnapName(), items));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, items, typed]);
  const pickFrom = (snap: Snapshot) => {
    const sug = copyNameFrom(c.name, snap.name);
    setCopyName(validName(sug) ? sug : '');
    setProject(c.project_id);
    setServer(room[0]?.id ?? '');
    rules.reset();
    copy.reset();
    setEdited(false);
    setFormStop(null);
    setFrom(snap);
  };

  // The form's name and days went out with a send of this drawer. A hold of another tab takes the form's place too, but
  // what was typed here was never sent then: it is still in the form when that hold ends.
  const sentHere = useRef(false);
  const unsentTake = () => !sentHere.current && (typed || days.trim() !== '');
  // A take or copy proved by Check again ends as a sent one does: its drawer closes, a later one opens on a fresh form.
  const closeTakeProved = () => {
    if (unsentTake()) return done();
    setTyped(false);
    setDays('');
    setTaking(false);
    done();
  };
  // Without a take on hold the drawer opens on a fresh form: a number of days left over in the field would delete the
  // next snapshot on a date nobody chose for it, and an old refusal is not about the new form. Asked at the close and
  // again at the open: a hold the drawer was closed over ends in the list (Check again, Stop tracking).
  const freshTake = (keep = false) => {
    if (take.held || take.busy || takeReading) return;
    take.reset();
    setTakeStop(null);
    if (keep) return;
    sentHere.current = false;
    setTyped(false);
    setName(freeName(defaultSnapName(), items));
    setDays('');
  };
  const closeTake = () => {
    freshTake();
    setTaking(false);
  };
  const openTake = () => {
    if (taking) return;
    freshTake(unsentTake());
    setTaking(true);
  };
  const closeCopyProved = () => {
    made();
    setFrom(null);
  };

  // The API refused because the name now holds another snapshot (nothing was done): the list is read again.
  const replaced = (r: { outcome: string; code?: string }) => r.outcome === 'failed' && r.code === 'SNAPSHOT_REPLACED';
  const shown = (o: Shown): Shown => (o && o.kind === 'failed' && isCode(o.code) ? { ...o, message: t(`err.${o.code}`) } : o);
  // The new computer is made in this realm, which refuses a project it does not hold (ProjectPick); a realm's refusal
  // also gets the note naming its possible rules. A refusal without the tab's own sentence keeps the kit's words.
  const pick = realmProject(everyProject.rows, projects.isError ? (projects.error ?? true) : undefined, projects.isFetching, project, shownRealm, c.project_id, everyProject.more);
  const adding = useNewProject((made) => { setEdited(true); setProject(made); }, from !== null && !copy.busy && !copy.held && !formReading);
  const copyRealm = realmRefused(copy.outcome, shownRealm);
  // Every refusal passes its facts to error= (Details, "Copy details for support"); one the tab has its own sentence for
  // shows that sentence in place of the kit's mapped one (`said`: the line's detail, the form's failedDetail).
  const errorOf = (o: Parameters<typeof refusal>[0]) => refusal(o);
  const said = (o: Shown) => (o?.kind === 'failed' && isCode(o.code) ? t(`err.${o.code}`) : undefined);
  const copyError = errorOf(copy.outcome);


  const snapAllowed = canTakeNow(c.status);
  const full = !!list.data && list.data.max !== null && list.data.count >= list.data.max;
  const expiry = cleanExpiry(days);
  const takeValid = validSnapName(name) && snapAllowed && !full && expiry !== undefined;
  const copyFilled = from !== null && validName(copyName) && pick.state === 'ok' && server !== '';
  const copyValid = copyFilled && !rules.reading;
  const heldSnap = copy.held ? String(copy.held.snapshot ?? '') : (from?.name ?? '');
  // Check again reads the computers list: a new row naming exactly the sent origin, handed to the host, proves it.
  const copyBand = copy.held ? (
    <HeldBand overlayId="computers-snapshots-tab-held-dismiss-copy" elsewhere={null} text={t('held.copyFrom', { name: String(copy.held.name ?? '') })} readOnly={copy.elsewhere !== null} attempt={copy.hold} onCheck={async () => { if (await copy.check()) closeCopyProved(); }} onDismiss={copy.dismiss} />
  ) : null;
  const canRestore = canWrite && canSnap;
  const rowsBusy = copy.held !== null || drop.held !== null || drop.busy || restore.held !== null || restore.busy || rename.held !== null || rename.busy || checking !== null;
  const newLabel = cleanLabel(label);
  const labelChanged = renaming !== null && newLabel !== undefined && newLabel !== (renaming.alias ?? null);
  const openRename = (snap: Snapshot) => {
    rename.reset();
    setLabel(snap.alias ?? '');
    setFormStop(null);
    setRenaming(snap);
  };
  /** The list read again for a send about to go: whole, or undefined and then nothing is sent (without a connection at once). */
  const readNow = async () => {
    const got = await readBeforeSend(list.refetch);
    return got?.data.complete ? got.data : undefined;
  };
  // A rename and a copy go by the snapshot's name, and the form was opened on a list that may be older than the
  // server's: send only for a snapshot a fresh, complete read still shows as the one the form was opened on (same
  // created time), never one replaced under that name since.
  const recheck = (form: 'rename' | 'from', snap: Snapshot, send: (cur: Snapshot) => void) => {
    setFormStop(null);
    setFormReading(true);
    void readNow().then((fresh) => {
      if (shownId.current !== id) return;
      setFormReading(false);
      const cur = fresh?.items.find((x) => x.name === snap.name);
      if (!fresh) return setFormStop({ form, kind: 'unread', name: snap.name });
      if (!cur) return setFormStop({ form, kind: 'missing', name: snap.name });
      if (cur.createdAt !== snap.createdAt) return setFormStop({ form, kind: 'changed', name: snap.name });
      send(cur);
    });
  };
  const sendCopy = () => {
    if (!from || !copyValid || copy.held || formReading) return;
    // Every computer the list shows now: only a row not among them proves a lost answer (copyFromProved).
    // And the realm it is sent under: only a row in it proves the copy (copyFromProved).
    const sent = { name: copyName, project: pick.dest, server, rules: rules.value, before: pressBefore(computers.data), realm: pressRealm(hostRealm) };
    recheck('from', from, (cur) => {
      // The source's server left the room during the recheck: nothing is sent, the field shows why.
      if (!roomNow.current.some((x) => x.id === sent.server)) return;
      void copy.run({ id, snapshot: cur.name, createdAt: cur.createdAt, ...sent }).then((r) => {
        if (r.outcome === 'done') {
          made();
          setFrom(null);
        } else if (replaced(r)) void list.refetch();
      });
    });
  };
  const stopBand = (form: 'rename' | 'from') =>
    formStop?.form === form ? <Band size="table" onDismiss={() => setFormStop(null)}>{t(`${form}.${formStop.kind}`, { name: formStop.name })}</Band> : null;
  const restoreNow = (snap: Snapshot) => {
    setRestoring(null);
    if (restore.held || restore.busy || checking) return;
    setStopped(null);
    setChecking('restore');
    // The question was opened on a list that may be older than the server's: send only for a snapshot a fresh, complete read
    // still shows as the one asked about, and take the baseline from that read, never from the older row.
    void readNow().then((fresh) => {
      if (shownId.current !== id) return;
      setChecking(null);
      const cur = fresh?.items.find((x) => x.name === snap.name);
      if (!fresh) return setStopped({ kind: 'unread', name: snap.name });
      if (!cur) return setStopped({ kind: 'missing', name: snap.name });
      if (cur.createdAt !== snap.createdAt) return setStopped({ kind: 'changed', name: snap.name });
      setTried(cur);
      void restore.run({ id, name: cur.name, requestId: newRequestId(), createdAt: cur.createdAt }).then((r) => {
        // Restored but off: the computer and its list have changed as after any restore.
        if (r.outcome === 'done' || r.code === 'SNAPSHOT_RESTORED_NOT_STARTED') {
          done();
          void list.refetch();
        } else if (replaced(r)) void list.refetch();
      });
    });
  };
  const dropNow = (snap: Snapshot) => {
    setAsking(null);
    if (drop.held || drop.busy || checking) return;
    setGone(null);
    setDropStop(null);
    setChecking('drop');
    // The question was opened on a list that may be older than the server's, and a delete goes by name: send only for a
    // snapshot a fresh, complete read still shows as the one asked about (same created time), never for one replaced
    // under that name since.
    void readNow().then((fresh) => {
      if (shownId.current !== id) return;
      setChecking(null);
      const cur = fresh?.items.find((x) => x.name === snap.name);
      if (!fresh) return setDropStop({ kind: 'unread', name: snap.name });
      if (!cur) return setGone(snap.name);
      if (cur.createdAt !== snap.createdAt) return setDropStop({ kind: 'changed', name: snap.name });
      void drop.run({ id, name: cur.name }).then(async (r) => {
        if (r.outcome === 'done') {
          done();
          void list.refetch();
        } else if (r.outcome === 'failed') {
          // The list may have moved since the read above: read it again, and say "already deleted" only if that read
          // succeeded just now, is whole and lacks the name (a failed read keeps the older list in the cache: it proves nothing).
          const fresh2 = await readNow();
          if (fresh2 && !fresh2.items.some((x) => x.name === snap.name)) {
            drop.reset();
            setGone(snap.name);
          }
        }
      });
    });
  };


  // Take is a drawer from the card head. The head button is off, with its reason, while a take is held, while the
  // computer is in a state that cannot take one, and at the most snapshots it can hold (the kit also keeps it off
  // until the list is read).
  const takeReason = take.held ? t('take.heldReason') : !snapAllowed ? t('take.state') : full ? t('take.fullReason') : undefined;
  const takeAction: ActionSpec = { id: 'take', label: t('take.go'), icon: 'plus', opens: 'dialog', busy: take.busy, onPress: openTake, ...(takeReason ? { disabledReason: takeReason } : {}) };
  // The menu's ask (`take=1`) waits for the list, as the head button does; then it opens the drawer only when Take is
  // on (a held take, a full list or the computer's state shows in the card instead) and the list is whole and fresh:
  // "full" judged from a partial or older list proves nothing, and the head button is off there too. Read once, then dropped.
  const listWhole = !!list.data && list.data.listed && list.data.complete && !list.isError;
  const [wantTake, setWantTake] = useSearchParam('take');
  const listRead = list.data !== undefined || list.isError;
  useEffect(() => {
    if (wantTake === undefined || (canSnap && !listRead)) return;
    setWantTake(undefined, { replace: true });
    if (canSnap && listWhole && !takeReason) openTake();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- openTake is made anew at every render
  }, [wantTake, setWantTake, canSnap, listRead, listWhole, takeReason]);
  const failed = list.isError && !list.data;
  const state: SectionState = failed
      ? { kind: 'failed', error: list.error, onRetry: () => void list.refetch(), busy: list.isFetching }
      : !list.data
        ? { kind: 'loading', rows: 3, variant: 'table' }
        : !list.data.listed
          ? { kind: 'unknown', text: t('snap.error'), onRecheck: () => void list.refetch(), busy: list.isFetching }
          : list.isError
            ? { kind: 'stale', shown: items.length, error: list.error, onRetry: () => void list.refetch(), busy: list.isFetching }
            // Rows the read could not take (or another computer's answer): never "No snapshots yet" or a whole count.
            : !list.data.complete
              ? { kind: 'partial', shown: items.length, onRecheck: () => void list.refetch(), busy: list.isFetching }
              : { kind: 'ready' };
  const nameOf = (x: Snapshot) => x.alias ?? x.name;
  const busyReason = rowsBusy ? t('row.busy') : undefined;
  const rowActions = (x: Snapshot): RowActionEntry[] => {
    const off = rowsBusy ? { isDisabled: true, disabledReason: busyReason } : {};
    return [
      ...(canRestore ? [{ id: 'restore', label: t('snap.row.restoreName', { name: nameOf(x) }), short: t('snap.row.restore'), inline: true, opens: true, onAction: () => setRestoring(x), ...off }] : []),
      // Offered with its reason when this session cannot make computers, never a drawer with no footer.
      { id: 'new', label: t('snap.row.new'), opens: true, onAction: () => pickFrom(x), ...(canCopy ? off : { isDisabled: true, disabledReason: t('from.noAccess') }) },
      { id: 'rename', label: t('snap.row.rename'), opens: true, onAction: () => openRename(x), ...off },
      ...copyEntry([{ kind: 'snapshotName', value: x.name, field: 'name' }, { kind: 'snapshotLabel', value: x.alias, field: 'alias' }, { kind: 'computerId', value: id, field: 'computer_id' }]),
      '-',
      { id: 'delete', label: t('snap.row.delete'), opens: true, tone: 'danger', onAction: () => setAsking(x), ...off },
    ];
  };
  useWindowRequest('snapshot-', canSnap && !listRead, (request) => {
    if (!canSnap || !listWhole || taking || wantTake !== undefined || asking || restoring || renaming || from) return;
    const rows = items.filter((x) => x.name === request.slice(request.indexOf('.') + 1));
    const row = rows[0];
    if (!row || rows.length !== 1) return;
    const action = rowActions(row).find((a) => a !== '-' && a.opens && request === `${a.id}.${row.name}`);
    if (action && action !== '-' && !action.isDisabled) action.onAction();
  });
  // One row per snapshot, in the Hub's row system: a mark, the label it goes by (semibold), what it holds as one quiet
  // word, then its facts on the second line. Restore is the row's one word; the rest is in its ⋯.
  const columns = [
    col.display({ id: 'mark', meta: { list: 'lead', table: false }, cell: () => <IconMark icon="camera" /> }),
    col.display({
      id: 'name',
      header: t('col.name'),
      meta: { pinned: true, list: 'primary', listWraps: true, label: t('col.name') },
      // A label with the snapshot's own name after it, as one text: the dialogs name it the same way.
      cell: (x) => {
        const r = x.row.original;
        return r.alias && r.alias !== r.name ? `${r.alias} (${r.name})` : r.name;
      },
    }),
    col.display({
      id: 'kind',
      header: t('col.kind'),
      meta: { size: 'fit', fitText: (r) => t(r.stateful ? 'kind.memory' : 'kind.disk'), list: 'status', label: t('col.kind') },
      cell: (x) => (x.row.original.stateful ? <Tag tip={t('kind.memory.tip')}>{t('kind.memory')}</Tag> : <Tag>{t('kind.disk')}</Tag>),
    }),
    // Line 2, one quiet note: when it was taken (the exact time on hover), its size, and when it deletes itself.
    col.display({
      id: 'facts',
      meta: { list: 'meta', listWraps: true, table: false },
      cell: (x) => {
        const r = x.row.original;
        return (
          <RowNote>
            {r.createdAt ? <When at={r.createdAt} text={t('row.taken', { when: day(r.createdAt) })} /> : null}
            {r.createdAt ? SEP : null}
            {r.size !== null ? `${formatBytes(r.size)}${SEP}` : null}
            {r.expiresAt ? <When at={r.expiresAt} text={t('row.expires', { when: day(r.expiresAt) })} /> : t('row.keeps')}
          </RowNote>
        );
      },
    }),
    col.display({
      id: 'taken',
      header: t('col.taken'),
      meta: { size: 'fit', fitText: (r) => (r.createdAt ? when(r.createdAt) : '—'), list: false, label: t('col.taken') },
      cell: (x) => (x.row.original.createdAt ? when(x.row.original.createdAt) : '—'),
    }),
    col.display({
      id: 'size',
      header: t('col.size'),
      meta: { size: 'fit', align: 'end', fitText: (r) => (r.size !== null ? formatBytes(r.size) : '—'), list: false, label: t('col.size') },
      cell: (x) => (x.row.original.size !== null ? formatBytes(x.row.original.size) : '—'),
    }),
    col.display({
      id: 'expires',
      header: t('col.expires'),
      meta: { size: 'fit', priority: 3, fitText: (r) => (r.expiresAt ? when(r.expiresAt) : t('expires.never')), list: false, label: t('col.expires') },
      cell: (x) => (x.row.original.expiresAt ? when(x.row.original.expiresAt) : t('expires.never')),
    }),
  ];

  // A restore refused because this computer shares a folder (SharesRefused). Only the owner may make the new computer or
  // turn the shares off: a member of someone else's project (it may restore) gets the words alone, and so does anyone
  // while the project is not read. `shownProjects`: the page's list, which also holds a project outside the shown realm.
  const home = (shownProjects ?? projects.data)?.find((p) => p.id === c.project_id);
  const owns = home !== undefined && !sharedWithMe(home, account);
  const sharesRefused = restore.outcome?.kind === 'failed' && restore.outcome.code === 'COMPUTER_SHARES_FOLDERS';
  // The restore is done and only the start failed: the line is headed as done, never "didn't go through".
  const restoredOff = restore.outcome?.kind === 'failed' && restore.outcome.code === 'SNAPSHOT_RESTORED_NOT_STARTED';

  // Every notice of the card, in one place: held changes first, then what a restore's check found, then outcomes.
  const notices = !canSnap ? (
    <Band size="table">{t('snap.noAccess')}</Band>
  ) : (
    <>
      {take.held && !taking ? <HeldBand overlayId="computers-snapshots-tab-held-dismiss-take" elsewhere={null} text={t('held.take', { name: String(take.held.name ?? '') })} readOnly={take.elsewhere !== null} attempt={take.hold} onCheck={async () => { if (await take.check()) done(); }} onDismiss={take.dismiss} /> : null}
      {from === null ? copyBand : null}
      {/* Check again reads the computer: its receipt naming this restore's request id proves it. */}
      {restore.held ? <HeldBand overlayId="computers-snapshots-tab-held-dismiss-restore" elsewhere={null} dismissBody={t('held.dismissBodyChange')} text={t('held.restore', { name: String(restore.held.name ?? '') })} {...(overtaken ? { note: t('held.restoreOvertaken') } : {})} readOnly={restore.elsewhere !== null} attempt={restore.hold} onCheck={async () => { if (await restore.check()) { done(); void list.refetch(); } }} onDismiss={restore.dismiss} /> : null}
      {drop.held ? <HeldBand overlayId="computers-snapshots-tab-held-dismiss-drop" elsewhere={null} dismissBody={t('held.dismissBodyChange')} text={t('held.drop', { name: String(drop.held.name ?? '') })} readOnly={drop.elsewhere !== null} attempt={drop.hold} onCheck={async () => { if (await drop.check()) done(); }} onDismiss={drop.dismiss} /> : null}
      {rename.held && renaming === null ? <HeldBand overlayId="computers-snapshots-tab-held-dismiss-rename" elsewhere={null} dismissBody={t('held.dismissBodyChange')} text={t('held.rename', { name: String(rename.held.name ?? '') })} readOnly={rename.elsewhere !== null} attempt={rename.hold} onCheck={async () => { if (await rename.check()) void list.refetch(); }} onDismiss={rename.dismiss} /> : null}
      {checking ? <Band size="table">{t(`${checking}.checking`)}</Band> : null}
      {stopped ? <Band size="table" onDismiss={() => setStopped(null)}>{t(`restore.${stopped.kind}`, { name: stopped.name })}</Band> : null}
      {list.data?.listed && !list.data.complete && list.isError ? <Band tone="warn" size="table" /* noDetails: rows the older read could not take, not a rejection; the stale state shows the newest read's error */>{t('snap.partialOld')}</Band> : null}
      {full && !take.held ? <Band tone="warn" size="table" /* noDetails: a count the list read, not a rejection */>{t('snap.full', { max: list.data?.max ?? 0 })}</Band> : null}
      {!taking && !take.held ? <Outcome outcome={shown(take.outcome)} doneText={t('take.done')} detail={said(take.outcome)} error={errorOf(take.outcome)} /> : null}
      {restore.held ? null : sharesRefused ? <SharesRefused error={errorOf(restore.outcome)} ways={canWrite && owns} busy={rowsBusy} onNew={canCopy && tried ? () => pickFrom(tried) : null} onShares={out.has.files ? () => out.sharedFolders(selOf(c), id) : null} /> : <Outcome outcome={shown(restore.outcome)} {...(restoredOff ? { title: t('restore.done') } : {})} doneText={t('restore.done')} detail={said(restore.outcome)} error={errorOf(restore.outcome)} />}
      {drop.held ? null : gone ? <Band size="table" onDismiss={() => setGone(null)}>{t('drop.gone', { name: gone })}</Band> : dropStop ? <Band size="table" onDismiss={() => setDropStop(null)}>{t(`drop.${dropStop.kind}`, { name: dropStop.name })}</Band> : <Outcome outcome={shown(drop.outcome)} doneText={t('drop.done')} detail={said(drop.outcome)} error={errorOf(drop.outcome)} />}
      {rename.held || renaming !== null ? null : <Outcome outcome={shown(rename.outcome)} doneText={t('rename.done')} detail={said(rename.outcome)} error={errorOf(rename.outcome)} />}
    </>
  );

  return (
    <TabColumn gap={2}>
      {draw ? draw({ allowed: canSnap, list: list.data, items, state, notices, take: takeAction, actions: rowActions }) : <><Stack gap={2}>
        {/* A session that cannot use snapshots has no facts to show: the notice in the section says why, alone. */}
        {canSnap ? <SnapshotsGlance list={list.data} failed={failed} /> : null}
        {canSnap ? (
          <AnatomySection headingStyle="group" id="snapshots" title={t('snap.list')} description={t('snap.lede')} actions={{ primary: takeAction }} notices={notices} state={state} flush>
            <DataTable
              label={t('snap.list')}
              data={items}
              columns={columns}
              getRowId={(x) => x.name}
              fill={false}
              bare
              noViewMenu
              presentation="list"
              density="compact"
              railLayout={{ standalone: true }}
              railTextWord
              sortParam={false}
              onRowAction={false}
              countLabel={(n) => t('snap.countRows', { count: n })}
              empty={<EmptyState icon="camera" size="sm" picture={<Drawing art={artSnapshot} />} title={t('snap.empty')} body={t('snap.emptyBody')} />}
              actions={rowActions}
            />
          </AnatomySection>
        ) : (
          <AnatomySection headingStyle="group" id="snapshots" title={t('snap.list')} description={t('snap.lede')} notices={notices} />
        )}
      </Stack>
      <ZipBackup computer={c} /></>}
      <Drawer sign="disk" why={t('snap.lede')} overlayId="computers-snapshots-tab-take" resizeKey="computers-snapshot-take"
        isOpen={taking && canSnap}
        // While the list is read before the send (`takeReading`), the take is on its way as while it is sent: the drawer
        // stays, and it does not ask to discard what is sent anyway.
        onOpenChange={(o) => { if (!o && !take.busy && !takeReading) closeTake(); }}
        title={t('take.title')}
        size="sm" height="fit"
        dirty={(typed || days.trim() !== '') && !take.held && !take.busy && !takeReading}
        guardParams={['sel', 'tab']}
        footer={
          take.held ? undefined : (
            <FormFooter
              dirty={typed || days.trim() !== ''}
              requireDirty={false}
              submitDisabled={!takeValid}
              busy={take.busy || takeReading}
              busyLabel={t('take.busy')}
              outcome={shown(take.outcome)}
              error={errorOf(take.outcome)}
              failedDetail={said(take.outcome)}
              onCheck={async () => { if (await take.check()) closeTakeProved(); }}
              submitLabel={t('take.go')}
              onSubmit={() => {
                if (!takeValid || take.held || takeReading) return;
                setTakeStop(null);
                setTakeReading(true);
                // The take is proved by the list showing its name, so a name the list already holds could never prove
                // it: send only after a fresh, complete read lacks the name (an older one the API would refuse).
                const sent = name;
                const sentExpiry = expiry;
                void readNow().then((fresh) => {
                  if (shownId.current !== id) return;
                  setTakeReading(false);
                  if (!fresh) return setTakeStop({ kind: 'unread', name: sent });
                  if (fresh.items.some((x) => x.name === sent || x.alias === sent)) return setTakeStop({ kind: 'taken', name: sent });
                  const vars: TakeVars = sentExpiry === null || sentExpiry === undefined ? { id, name: sent, fresh: true } : { id, name: sent, expiry: sentExpiry, fresh: true };
                  sentHere.current = true;
                  void take.run(vars).then((r) => {
                    // Refused, or never sent because another send is still unread: the words are unsent again.
                    if (r.outcome === 'failed' || r.outcome === 'not_sent' || r.code === 'HELD_BY_OTHER' || r.code === 'READ_BACK_FIRST') sentHere.current = false;
                    if (r.outcome === 'done') {
                      setTyped(false);
                      setDays('');
                      setTaking(false);
                      done();
                      void list.refetch();
                    }
                  });
                });
              }}
            />
          )
        }
      >
        {take.held ? (
          <HeldBand overlayId="computers-snapshots-tab-held-dismiss-take-form" elsewhere={null} text={t('held.take', { name: String(take.held.name ?? '') })} readOnly={take.elsewhere !== null} attempt={take.hold} onCheck={async () => { if (await take.check()) closeTakeProved(); }} onDismiss={take.dismiss} />
        ) : (
          <Stack>
            {/* Off while the take is on its way: a change made now would not be in what is sent, and would be lost. */}
            <TextField isDisabled={take.busy || takeReading} label={t('field.snapName')} value={name} onChange={(v) => { setTyped(true); setName(v); }} description={t('field.snapRule')} errorMessage={(name ? !validSnapName(name) : typed) ? t('field.snapRule') : undefined} />
            <NumberTextField isDisabled={take.busy || takeReading} label={t('take.expiry')} measure="day" placeholder={t('take.expiryNever')} minValue={1} maxValue={3650} value={days} onChange={setDays} description={t('take.expiryHelp')} errorMessage={expiry === undefined ? t('take.expiryHelp') : undefined} />
            {/* One Band: a full list is the stronger stop, then the computer's state, then what stopped the last press. */}
            {full ? (
              <Band tone="warn" size="table" /* noDetails: a count the list read, not a rejection */>{t('snap.full', { max: list.data?.max ?? 0 })}</Band>
            ) : !snapAllowed ? (
              <Band size="table">{t('take.state')}</Band>
            ) : takeStop ? (
              <Band size="table" onDismiss={() => setTakeStop(null)}>{t(`take.${takeStop.kind}`, { name: takeStop.name })}</Band>
            ) : null}
          </Stack>
        )}
      </Drawer>
      <ConfirmDialog sign="disk" overlayId="computers-snapshots-tab-drop"
        isOpen={asking !== null}
        onOpenChange={(o) => !o && setAsking(null)}
        title={t('drop.title', { name: asking?.name ?? '' })}
        lose={[{ sign: 'disk', text: t('drop.body', { name: asking?.name ?? '' }) }]}
        confirmIcon="trash"
        confirmLabel={t('drop.go')}
        tone="danger"
        onConfirm={() => { if (asking) dropNow(asking); }}
      />
      <ConfirmDialog sign="disk" overlayId="computers-snapshots-tab-restore"
        isOpen={restoring !== null}
        onOpenChange={(o) => !o && setRestoring(null)}
        title={t('restore.title', { name: restoring?.name ?? '' })}
        body={t('restore.body', { name: restoring?.name ?? '', computer: c.name })}
        // A running computer is stopped and started again by the restore; a stopped one stays stopped.
        consequences={bucket(c.status) === 'running' ? [t('restore.restarts')] : undefined}
        confirmIcon="history"
        confirmLabel={t('restore.go')}
        tone="danger"
        onConfirm={() => { if (restoring) restoreNow(restoring); }}
      />
      <Drawer sign="disk" overlayId="computers-snapshots-tab-rename" resizeKey="computers-snapshot-rename"
        isOpen={renaming !== null}
        onOpenChange={(o) => !o && !rename.busy && !formReading && setRenaming(null)}
        title={t('rename.title', { name: renaming?.name ?? '' })}
        subtitle={t('rename.lede', { name: renaming?.name ?? '' })}
        size="sm" height="fit"
        dirty={labelChanged && !rename.held && !rename.busy}
        guardParams={['sel', 'tab']}
        footer={
          rename.held ? undefined : (
            <FormFooter
              dirty={labelChanged}
              requireDirty={false}
              submitDisabled={!labelChanged}
              busy={rename.busy || formReading}
              busyLabel={t('rename.busy')}
              outcome={shown(rename.outcome)}
              error={errorOf(rename.outcome)}
              failedDetail={said(rename.outcome)}
              onCheck={async () => { if (await rename.check()) void list.refetch(); }}
              submitLabel={t('rename.go')}
              onSubmit={() => {
                if (!renaming || !labelChanged || newLabel === undefined || rename.held || formReading) return;
                const alias = newLabel;
                recheck('rename', renaming, (cur) => {
                  void rename.run({ id, name: cur.name, alias, createdAt: cur.createdAt }).then((r) => {
                    if (r.outcome === 'done') {
                      void list.refetch();
                      setRenaming(null);
                    } else if (replaced(r)) void list.refetch();
                  });
                });
              }}
            />
          )
        }
      >
        {rename.held ? (
          <HeldBand overlayId="computers-snapshots-tab-held-dismiss-rename-form" elsewhere={null} dismissBody={t('held.dismissBodyChange')} text={t('held.rename', { name: String(rename.held.name ?? '') })} readOnly={rename.elsewhere !== null} attempt={rename.hold} onCheck={async () => { if (await rename.check()) { void list.refetch(); setRenaming(null); } }} onDismiss={rename.dismiss} />
        ) : (
          <Stack>
            <TextField label={t('field.label')} value={label} onChange={setLabel} maxLength={MAX_LABEL * 2} description={t('field.labelRule')} errorMessage={newLabel === undefined ? t('field.labelRule') : undefined} />
            {stopBand('rename')}
          </Stack>
        )}
      </Drawer>
      <Drawer sign="computer" overlayId="computers-snapshots-tab-from" resizeKey="computers-snapshot-from"
        isOpen={from !== null && (canCopy || copy.held !== null)}
        onOpenChange={(o) => !o && !copy.busy && !formReading && setFrom(null)}
        title={t('from.title', { snap: heldSnap })}
        subtitle={t('from.lede', { snap: heldSnap, name: c.name })}
        size="sm" height="fit"
        dirty={edited && !copy.held && !copy.busy}
        guardParams={['sel', 'tab']}
        footer={
          canCopy && !copy.held ? (
            <FormFooter
              {...(copyFilled && rules.reading ? { reason: ruleWords('reading') } : {})}
              dirty={edited}
              requireDirty={false}
              submitDisabled={!copyValid}
              busy={copy.busy || formReading}
              busyLabel={t('from.busy')}
              outcome={copyRealm ? undefined : shown(copy.outcome)}
              error={copyRealm ? undefined : copyError}
              failedDetail={said(copy.outcome)}
              onCheck={async () => { if (await copy.check()) closeCopyProved(); }}
              submitLabel={t('from.go')}
              onSubmit={sendCopy}
            />
          ) : undefined
        }
      >
        {copy.held ? (
          copyBand
        ) : (
          // Locked while the copy is sent, as Copy's own form: a change would show but never be sent.
          <Form busy={copy.busy || formReading} onSubmit={sendCopy}>
            {copyRealm && !copy.busy ? <NotAllowed error={copyError}>{t('from.realmRefused')}</NotAllowed> : null}
            <TextField label={t('field.name')} value={copyName} onChange={(v) => { setEdited(true); setCopyName(v); }} description={t('field.nameRule')} errorMessage={copyName && !validName(copyName) ? t('field.nameRule') : undefined} />
            <FormSection title={pageWords('create.where')}>
              {/* The browser has the Hub's one server list; the terminal keeps its own. */}
              {hostEnv().browserPage === true ? (
                <ServerPick label={t('field.server')} servers={servers === undefined ? undefined : room} value={server || undefined} onChange={(v) => { setEdited(true); setServer(v); }} placeholder={room.length || servers === undefined || wait ? undefined : t('field.noRoom')} />
              ) : (
                <Select label={t('field.server')} value={server || undefined} onChange={(v) => { setEdited(true); setServer(v); }} options={room.map((x) => ({ value: x.id, label: flagged(x.cc, serverWords(x).label), description: serverWords(x).includesCity ? '' : x.place }))} description={room.length || servers === undefined || wait ? undefined : t('field.noRoom')} />
              )}
              {/* The way on opens beside this form, which keeps what was typed; the servers are read again on the return. */}
              {room.length || servers === undefined ? null : wait ? <PaidNotice wait={wait} onBack={serverRead.refetch} /> : <CopyWays source={c} servers={servers} onBack={serverRead.refetch} />}
              <ProjectPick pick={pick} onChange={(v) => { setEdited(true); setProject(v); }} onRetry={() => void projects.refetch()} error={projects.error} outsideText={t('from.projectOutside')} noneText={t('from.noProject')} sameText={t('from.sameProject', { name: c.name })} onNewProject={adding.add?.onPress} inRealm={shownRealm !== 'all'} />
            </FormSection>
            <CopyRulesGroup form={{ ...rules, set: (picked) => { setEdited(true); rules.set(picked); } }} source={c.name} snapshot />
            {stopBand('from')}
          </Form>
        )}
      </Drawer>
      <Beside panel={adding.panel} />
    </TabColumn>
  );
}
