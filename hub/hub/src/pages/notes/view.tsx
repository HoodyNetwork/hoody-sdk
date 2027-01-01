import { Faq, FreePlanAvailability, countryFlag, noServerYet, useServerStep, Drawing, artNotebook, formatNumber, useContainerNarrow, useWindow, useWindowTitleDetail } from '@kit';
// The recent notes of your computers, with the selected note filling the work area and a foldable list.
// useDataView owns search, the Computer filter, sort and the URL (?q, ?computer, ?sort,
// ?sel). Each computer's group row carries what Notes there said (and Try again) and Open Notes; the empty card or the page header owns New note.
// The Hub reads titles only: the note itself is the Notes program's own page for it, shown in a frame (parts/NoteFrame.tsx) or opened in a new tab.
import { capture, chooseComputer, computerChoiceRev, useOwnProject, computerSel, filterComputer, fixtureModeActive, hostEnv, isFramed, useAgentScopeFacts, useCore, useCurrentComputer } from '@core';
import { AgentHint, Band, BotMark, InfoTip, SrOnly, Button, IconButton, Disclosure, Facts, ComputerReads, type ComputerReadFailure, MarkCell, Monogram, PixelSign, Stack, StatusPill, When, ComputerMark, DataTable, EmptyState, LinkButton, ListDetailPage, ShutOutState, Skeleton, Notice, TextButton, useShutErrors, createColumnHelper, followPageLink, formatRelative, showErrorToast, showToast, useCopyEntry, useDataView, useGo, useLiveLocation, usePageLink, useSearchParam, useServerTips, useStrings, type RowActionEntry, type TableGroup, openOutside } from '@kit';
import { aboutEnded } from '@kit/askAboutEnded';
import { PageLead } from '@kit/look';
import { EmptyPicture } from '@kit/states/EmptyPicture';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { links as computersLinks } from '../computers/links';
import { noteCopies } from './copies';
import { shownOf, useApi, useComputers, useLinkedComputer, useNoteGone, useNotes, useSections } from './data';
import { pageFaq } from './faq';
import { fixturePageOf } from './fixtureApiSeam';
import { useInFlight, useNotesKept } from './holds';
import { ID, agentCommand, clean, createTarget, emptyIsError, emptyKinds, emptyNoneYet, emptyOpenTarget, emptyWays, isAway, isDenied, noteLink, noteUrl, type EmptyWay } from './logic';
import { sectionNamed } from './sections';
import { DeleteNote } from './parts/DeleteNote';
import { GroupNote } from './parts/GroupNote';
import { MoveNote } from './parts/MoveNote';
import { NewSection } from './parts/NewSection';
import { canFind, type Hit } from './find';
import { NoteFind } from './parts/NoteFind';
import { InMenu, NoteList, NotesAway, useMenuPlace } from './parts/NoteList';
import { NoteDetail, NoteMissing } from './parts/NoteDetail';
import { NoteIntro } from './parts/NoteIntro';
import { NoteRead } from './parts/NoteRead';
import { NewNote, notesUrl } from './parts/NewNote';
import { usePitched } from '../noserver/links';
import { NotesPitch } from './parts/NotesPitch';
import desk from './parts/desk.module.css';
import { DOWNLOAD_ELSEWHERE, OPEN_HERE_LABEL, STATE_FIRST_FOCUS } from './parts/notesPlan';
import { removeAttempts, type OnRemoveEnd, type RemoveTarget } from './remove';
import strings from './strings.en.json';
import type { Computer, Row } from './types';
import { useBoardAddEntry } from '../board/links';

/** A computer as the Board's Put on Board takes it. */
const boardComputer = (c: Computer | undefined) => c && { id: c.id, project: c.projectId, server: c.serverName };

const col = createColumnHelper<Row>();
/** A new core generation (account or realm switch) starts the page afresh: the rows and the dialog end with it; held creates stay in the account prefs. */
export default function NotesPage() {
  const { gen } = useCore();
  return <NotesBody key={gen} />;
}

function NotesBody() {
  const t = useStrings(strings);
  const copyEntry = useCopyEntry();
  const api = useApi();
  const computers = useComputers();
  const shown = useMemo(() => shownOf(computers.data), [computers.data]);
  // A linked note (?sel) on a computer past the first MAX_COMPUTERS: its Notes is read too, for that note only;
  // the table and its groups stay the shown computers'.
  const [selParam] = useSearchParam('sel');
  const selCid = selParam?.split('~')[0];
  // The list's first page holds at most 100 computers: a linked one past it is found by reading the later pages.
  const linked = useLinkedComputer(selCid, computers.data);
  const extra = selCid && !shown.some((c) => c.id === selCid) ? linked.computer : undefined;
  const read = useMemo(() => (extra ? [...shown, extra] : shown), [shown, extra]);
  // The linked computer as the newest render has it: a Refresh's page 1 can answer after the linked page brought a new row.
  const extraNow = useRef(extra);
  extraNow.current = extra;
  // The computers read for a list `all`: its shown ones, and the linked computer past them (as `read` is built), taken
  // when that list answers, so the set it names is the one the page shows then.
  const readOf = (all: readonly Computer[]): Computer[] => {
    const next = shownOf(all);
    const x = extraNow.current;
    if (!x || next.some((c) => c.id === x.id)) return next;
    return [...next, all.find((c) => c.id === x.id) ?? x];
  };
  const notes = useNotes(read, api);
  const sections = useSections(read, notes.loads, api, hostEnv().browserPage === true && !isFramed());
  const go = useGo();
  const live = useLiveLocation();
  const [newWindow, setNewOpen] = useWindow('new-note');
  const [stopNew] = useWindow('stop-new-note');
  const newOpen = newWindow || stopNew;
  const [deleteWindow] = useWindow('delete-note');
  const [stopDelete] = useWindow('stop-delete-note');
  const deleteOpen = deleteWindow || stopDelete;
  const [agentOpen, setAgentOpen] = useWindow('agent');
  const [sectionOpen, setSectionOpen] = useWindow('new-section');
  const [sectionFor, setSectionFor] = useState<Computer | null>(null);
  const [moveOpen, setMoveOpen] = useWindow('move-note');
  const [moving, setMoving] = useState<Row | null>(null);
  // Change a window and its selection in one history entry. Never leave a delete
  // question in the address while switching the note it belongs to.
  const navigateNotes = useCallback((patch: Record<string, string | undefined>, replace = false, gone = false) => {
    const now = live();
    if (now.pathname !== '/notes') return;
    const params = new URLSearchParams(now.searchStr);
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) params.delete(key);
      else params.set(key, value);
    }
    go(params.size ? `/notes?${params}` : '/notes', { replace, keepScroll: true, gone });
  }, [go, live]);
  const boardAdd = useBoardAddEntry();
  const computersLink = usePageLink('computers');
  const current = useCurrentComputer();
  const narrow = useContainerNarrow(600);
  // One pane only: the list, or the note over it. Above it a note always stands beside the list.
  const onePane = useContainerNarrow(620);
  // The dialog keeps the place it opened with: reading the computer's notes again must not close it.
  const [adding, setAdding] = useState<{ c: Computer; target: NonNullable<ReturnType<typeof createTarget>>; title?: string; section?: string | undefined } | null>(null);

  const { store, keep, release, settle, claim, move, answered } = useNotesKept();
  // The held create of the computer New note is open for has its send out (the Board's New page, any tab).
  const addingOut = useInFlight(adding ? store.holds[adding.c.id] : null);
  const kept = store.computer;
  // The note New note just proved created (its row id, the Notes user it was made as and the title it was made with): it opens at once, while its
  // computer's notes are read again, and its frame takes the focus once.
  const [fresh, setFresh] = useState<{ id: string; userId: string; name: string; nb: string } | null>(null);
  // Found in another notebook than their computer's usual one, or an entry of a table, by row id: they open as the person is known there.
  const [foreign, setForeign] = useState<Readonly<Record<string, Hit>>>({});
  // The note Delete was pressed on, captured then (its computer, notebook, id and title): the dialog and the delete are its own.
  const [deletion, setDeletion] = useState<{ question: RemoveTarget; previous: string | undefined } | null>(null);
  const removing = deletion?.question;

  const byId = useMemo(() => new Map([...(computers.data ?? []), ...(extra ? [extra] : [])].map((c) => [c.id, c])), [computers.data, extra]);
  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    for (const c of shown) {
      const l = notes.loads[c.id];
      if (l?.state !== 'ok' || !l.me) continue;
      for (const n of l.recent.items) {
        const id = `${c.id}~${n.id}`;
        // The note this page just proved keeps the person's id its create went out under when a list read then holds
        // it: a recovered hold may belong to another notebook than the one the computer reports now, and the open
        // frame (and the row's Open) must not move to that notebook's user.
        out.push({ id, computerId: c.id, computer: c.name, userId: fresh?.id === id ? fresh.userId : l.me.userId, note: n, title: n.title, section: n.section, at: n.at });
      }
    }
    return out;
  }, [shown, notes.loads, fresh]);

  // Whose project it is decides what the note's frame may do (NoteFrame): read while the list is read, so the note is not
  // kept waiting for it. The same one read, only earlier.
  useOwnProject(shown.find((c) => c.state === 'running')?.projectId ?? '');

  const placeOf = (c: Computer | undefined) => {
    const l = c ? notes.loads[c.id] : undefined;
    return createTarget(l);
  };
  const nbOf = (c: Computer) => { const l = notes.loads[c.id]; return l?.state === 'ok' ? l.me : null; };
  const reading = shown.some((c) => c.state === 'running' && (!notes.loads[c.id] || notes.loads[c.id]?.state === 'loading'));

  const startNew = (c: Computer | undefined, section?: string) => {
    const p = placeOf(c);
    if (c && p) {
      setAdding({ c, target: p, section });
      setNewOpen(true);
    }
  };
  const openNotes = (c: Computer | undefined) => {
    const u = c ? notesUrl(c) : null;
    if (u) openOutside(u);
  };
  // One note in its own tab: its own address when it can be built, else the computer's Notes.
  const openNote = (r: Row) => {
    const c = byId.get(r.computerId);
    const u = c ? noteUrl(notesUrl(c), r.userId, r.note.id) : null;
    if (u) openOutside(u);
    else openNotes(c);
  };
  const download = async (r: Row) => {
    const c = byId.get(r.computerId);
    const l = c ? notes.loads[c.id] : undefined;
    if (!c || l?.state !== 'ok' || !l.me) return;
    const from = capture();
    const d = await api.download(c, l.me.notebookId, r.note);
    if (d === 'saved') showToast({ title: clean(r.title, 80) ? t('toast.downloadedNamed', { title: clean(r.title, 80) }) : t('toast.downloaded'), tone: 'ok' });
    // Each error carries its fix: a note too big for a download still opens in its own tab; a failed download (a read,
    // nothing changed) can simply be tried again.
    else if (d !== 'dropped') {
      const fix = d === 'tooBig' ? { from, label: t('action.openNote'), onAction: () => openNote(r) } : { from, label: t('action.tryAgain'), onAction: () => { void download(r); } };
      showToast({ title: t(d === 'tooBig' ? 'toast.downloadTooBig' : 'toast.downloadFailed'), body: clean(r.title, 80), tone: 'error', action: fix });
    }
  };

  const columns = useMemo(
    () => [
      col.accessor('title', {
        header: t('col.title'),
        meta: { pinned: true, size: 'fill', label: t('col.title'), list: 'primary' },
        cell: (c) => (
          <MarkCell mark={hostEnv().browserPage ? <PixelSign name="book" size={20} /> : <Monogram size="md" name={c.getValue() || '—'} tintKey={c.row.original.id} />}>
            {c.getValue() || '—'}
          </MarkCell>
        ),
      }),
      // Measured columns: Section and Changed take their words' width (their declared widths
      // stay their floors), the title takes the rest. On narrow widths they join on line 2.
      col.accessor('section', {
        header: t('col.section'),
        meta: { width: '180px', size: 'fit', fitText: (r: Row) => r.section, priority: 2, label: t('col.section'), list: 'meta' },
        cell: (c) => c.getValue(),
      }),
      col.accessor((r) => r.at ?? 0, {
        id: 'at',
        header: t('col.changed'),
        meta: { width: '160px', align: 'end', size: 'fit', fitText: (r: Row) => (r.at === null ? '' : formatRelative(r.at)), priority: 1, label: t('col.changed'), list: 'meta' },
        // A time nobody told says so in a word; the terminal leaves it out.
        cell: (c) => {
          const { at, note } = c.row.original;
          const web = hostEnv().browserPage;
          const when = at !== null ? <When at={at} /> : web ? <span className={desk.unknown}>{t('list.noTime')}</span> : null;
          if (!note.bot || !web) return when;
          const by = t('list.byBot', { name: note.bot });
          return <span className={desk.changed}><InfoTip within mark={<BotMark name={note.bot} />} name={by} subject={note.bot} text={by} /><SrOnly>{by}</SrOnly><bdi className={desk.byBot} aria-hidden="true">{note.bot}</bdi>{when}</span>;
        },
      }),
    ],
    [t],
  );

  const rejected = (c: Computer) => {
    const load = notes.loads[c.id];
    return c.state === 'running' && load && load.state !== 'ok' && load.state !== 'loading' && load.readError
      && (load.state === 'unreachable' || load.state === 'cantTell' || load.state === 'unexpected' || load.state === 'busy') ? load : null;
  };
  const view = useDataView<Row>({
    rows: computers.data ? rows : undefined,
    columns,
    getRowId: (r) => r.id,
    search: (r) => [r.title, r.section, r.computer],
    filters: [{ id: 'computer', label: t('filter.computer'), value: (r) => r.computerId, options: shown.map((c) => ({ value: c.id, label: c.name, mark: <ComputerMark color={c.color} /> })) }],
    sort: '-at',
    pageSize: 50,
    isLoading: computers.isPending || (reading && rows.length === 0 && !shown.some(rejected)),
    error: computers.error,
  });

  // The computer chosen last time (per account and realm) comes back when the URL names none; the URL always wins.
  // `seen`: the computer the filter held on the last pass; leaving it for nothing is the person choosing "all computers".
  const seen = useRef<string | undefined>(undefined);
  const tried = useRef(false);
  // What the person last chose in the table's own Computer controls (`tableView` below): a computer id, '' for all
  // computers, undefined while they have chosen nothing. A choice is kept the moment it is made, whether or not its URL
  // write ever reaches the page (core applies it over a kept value that arrives later), and the restore's tries bring
  // back only that choice once there is one.
  const chose = useRef<string | undefined>(undefined);
  // Timers only act while mounted (a strict-mode remount must not cancel the one restore that is planned).
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const picked = view.filterValue('computer');
  const pick = picked?.kind === 'single' ? picked.value : undefined;
  useEffect(() => {
    if (!computers.data) return;
    // Leaving the page clears its filter from the URL first: that is not a choice of "all computers".
    if (live().pathname !== '/notes') return;
    if (pick !== undefined) {
      // A computer id carried over from another realm names nothing here: drop it, and never keep it as this realm's choice.
      if (!shown.some((c) => c.id === pick)) { view.setFilter('computer', undefined); return; }
      tried.current = true;
      seen.current = pick;
      if (pick !== kept && shown.some((c) => c.id === pick)) keep(pick);
      return;
    }
    if (!tried.current) {
      // The kept scope may arrive after the list; try again when it does.
      if (kept && shown.some((c) => c.id === kept)) {
        tried.current = true;
        // The shell may still be settling the URL after the menu click: ask again until the filter is there. Each try
        // brings back the person's own latest choice if they made one (already kept, `choose` below), else the kept
        // computer: "All computers" chosen before the tries or during them stays, a computer picked whose URL write was
        // lost comes back, and a URL that loses the filter on its own is still asked again.
        for (const ms of [0, 200, 600, 1500, 3000, 6000]) {
          setTimeout(() => {
            const want = chose.current ?? kept;
            const now = live();
            if (want !== '' && mounted.current && now.pathname === '/notes' && !/[?&]computer=/.test(now.searchStr)) view.setFilter('computer', { kind: 'single', value: want });
          }, ms);
        }
      }
      return;
    }
    if (seen.current !== undefined) {
      seen.current = undefined;
      if (kept !== '') keep('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follows the filter and the list only
  }, [pick, computers.data, kept]);
  const one = pick ? byId.get(pick) : undefined;
  // The agent prompt names the filtered computer, by its id while the list has not answered or failed; with no filter
  // the agent asks which one (filterComputer).
  const agentFilter = filterComputer(pick, one?.id);
  const agentFacts = useAgentScopeFacts(agentFilter.computer, agentFilter.ask);
  // New note goes to the filtered computer if set; otherwise prefers the current computer if it can take a note,
  // falling back to any computer that can take a note so the header action stays live whenever any computer accepts notes.
  const pickedTarget = one ?? (current ? shown.find((c) => c.id === current.container.id) : undefined);
  const target = (pickedTarget && placeOf(pickedTarget) ? pickedTarget : undefined) ?? (!one ? shown.find((c) => placeOf(c)) : undefined) ?? pickedTarget;
  const can = placeOf(target) !== null;
  // Why New note is off: the computer it would go to is not running or still being read, else its Notes gave no place
  // for a new note; with no such computer, none of them can take one.
  const offReason = (): string => {
    if (!target) return t('new.offAll');
    const l = notes.loads[target.id];
    if (target.state !== 'running') return t('empty.c.off', { names: target.name, count: 1 });
    if (!l || l.state === 'loading') return t('empty.c.reading', { names: target.name });
    return t('new.offHere', { computer: target.name });
  };

  // The list when no computer lists a note: one kit EmptyState, never a hand list.
  // With no computer: "Notes live on your computers" and Get a computer. With computers: a title and one sentence
  // naming them by what their Notes answered (emptyKinds; up to three names, then "and N more"), and the ways on, most
  // useful first (emptyWays): New note, Try again (the ones that gave no whole list), Computers (some aren't running),
  // Open Notes (emptyOpenTarget). The first is the primary, the next the secondary. "No notes yet" and "none of them"
  // only when every computer was read (emptyNoneYet's `unread`: the page reads the first MAX_COMPUTERS).
  const toComputers = computersLink ? () => (computersLink.kind === 'hub' ? go(computersLinks.list) : followPageLink(computersLink, go)) : null;
  const kinds = emptyKinds(shown, notes.loads);
  const unread = (computers.data?.length ?? 0) - shown.length;
  const noneYet = emptyNoneYet(kinds, unread);
  // A failed read only when no note is listed: a partial list that still lists notes shows them, without the
  // table's stale-answer band.
  const failedAll = shown.length > 0 && rows.length === 0 && emptyIsError(kinds);
  const unreadComputers = [...kinds.failed, ...kinds.off, ...kinds.blocked, ...kinds.reading];
  const reasonOf = (c: Computer): { word: string; tone: 'neutral' | 'warn' } => {
    if (c.state !== 'running') return { word: t(c.state === 'starting' ? 'stateShort.starting' : c.state === 'attention' ? 'stateShort.attention' : 'stateShort.stopped'), tone: c.state === 'attention' ? 'warn' : 'neutral' };
    const l = notes.loads[c.id];
    if (!l || l.state === 'loading') return { word: t('note.reading'), tone: 'neutral' };
    if (l.state !== 'ok') {
      const tone = l.state === 'unreachable' || l.state === 'cantTell' || l.state === 'unexpected' || l.state === 'busy' ? 'warn' : 'neutral';
      return { word: t(`stateShort.${l.state}` as 'stateShort.busy'), tone };
    }
    return { word: t('state.empty'), tone: 'neutral' };
  };
  const emptyLead = !shown.length
    ? t('empty.body')
    : noneYet
      ? t('empty.allNone')
      : unreadComputers.length === 1
        ? t('empty.unreadOne')
        : t('empty.unreadMany', { count: unreadComputers.length || shown.length });
  const failures: ComputerReadFailure[] = [];
  for (const c of one ? [one] : shown) {
    const load = rejected(c);
    if (load) failures.push({
      id: c.id, name: c.name, error: load.readError, busy: load.waiting,
      reason: load.noReply ? load.state === 'unreachable' ? 'timeout' : 'unreachable' : undefined,
      retry: () => notes.reload(c),
    });
  }
  // No note to list because the access rules keep the Hub out of every computer that was read: the empty place says it, with the way
  // out, and the banner leaves it to it. A Hub opened from disk can't read the refusal: there it is a call without an answer.
  const refused = useShutErrors(failures.map((f) => (f.reason === undefined || f.reason === 'unreachable' ? f.error : null)), (i) => failures[i]?.retry?.());
  const allShut = failedAll && !one && failures.length > 0 && refused.every((id) => id !== null) && kinds.failed.length === failures.length;
  const emptyBody = !shown.length || noneYet || unreadComputers.length === 0 ? (
    emptyLead
  ) : (
    <Stack gap={2}>
      <span>{emptyLead}</span>
      {unreadComputers.some((c) => !rejected(c)) && <Disclosure title={t('empty.details')}>
        <Facts
          layout="spec"
          columns={1}
          items={shown.filter((c) => !rejected(c)).map((c) => {
            const r = reasonOf(c);
            return { label: c.name, value: <StatusPill tone={r.tone}>{r.word}</StatusPill> };
          })}
        />
      </Disclosure>}
    </Stack>
  );
  const openable = emptyOpenTarget(kinds, notes.loads, notesUrl);
  const openUrl = openable ? notesUrl(openable) : null;
  const onNew = can && !isFramed() ? () => startNew(target) : null;
  // Each notice owns the retry for its target, including any server-requested wait.
  const otherFailures = kinds.failed.filter((c) => !failures.some((f) => f.id === c.id));
  const ways = shown.length ? emptyWays({ ...kinds, failed: otherFailures }, { canNew: onNew !== null, computers: toComputers !== null, open: openUrl !== null }) : [];
  const retry = () => {
    for (const c of otherFailures) notes.reload(c);
  };
  // The first way takes the first focus where the plan says so (the terminal: Enter then does what the key line says).
  // Open Notes names the computer it opens, as the sentence above it names each computer.
  const way = (w: EmptyWay | undefined, primary: boolean) => {
    const first = primary && STATE_FIRST_FOCUS ? ({ autoFocus: true } as const) : {};
    if (w === 'new' && onNew) return primary ? <Button variant="primary" icon="plus" onPress={onNew} {...first}>{t('action.new')}</Button> : <TextButton icon="plus" onPress={onNew}>{t('action.new')}</TextButton>;
    if (w === 'retry') return primary ? <Button variant="primary" icon="reload" onPress={retry} {...first}>{t('action.tryAgain')}</Button> : <TextButton icon="reload" onPress={retry}>{t('action.tryAgain')}</TextButton>;
    if (w === 'computers' && toComputers) return primary ? <Button variant="primary" onPress={toComputers} {...first}>{t('action.computers')}</Button> : <TextButton onPress={toComputers}>{t('action.computers')}</TextButton>;
    if (w === 'open' && openUrl && openable) return <LinkButton literal variant={primary ? 'primary' : 'secondary'} href={openUrl} iconEnd="external" {...first}>{t('action.openNotesOn', { computer: openable.name })}</LinkButton>;
    return null;
  };

  // The palette command is consumed once. Direct window links wait for the same destination.
  const [newParam, setNewParam] = useSearchParam('new');
  useEffect(() => {
    if (!newOpen && newParam === undefined) return;
    if (!computers.data || reading) return;
    if (newParam !== undefined) {
      if (can && !isFramed()) navigateNotes({ new: undefined, win: 'new-note' }, true);
      else setNewParam(undefined, { replace: true });
      return;
    }
    if (adding) return;
    const place = target && createTarget(notes.loads[target.id]);
    if (target && place && !isFramed()) setAdding({ c: target, target: place });
    else navigateNotes({ win: undefined }, true);
  }, [newOpen, newParam, adding, computers.data, reading, can, navigateNotes, setNewParam, target, notes.loads]);
  // Opened from an address, or its computer is gone since: such a window has nothing to be about.
  useEffect(() => { if (sectionOpen && !sectionFor) setSectionOpen(false); else if (!sectionOpen && sectionFor) setSectionFor(null); }, [sectionOpen, sectionFor, setSectionOpen]);
  useEffect(() => { if (moveOpen && !moving) setMoveOpen(false); else if (!moveOpen && moving) setMoving(null); }, [moveOpen, moving, setMoveOpen]);
  useEffect(() => {
    if (!newOpen) setAdding(null);
  }, [newOpen]);

  const serverTips = useServerTips();
  const sampleColours = __HUB_FIXTURES__ && fixtureModeActive() ? fixturePageOf()?.colours : undefined;
  const groups = useMemo<TableGroup[]>(
    () =>
      shown
        .filter((c) => (!one || c.id === one.id) && !rejected(c))
        .map((c) => {
          const l = notes.loads[c.id];
          const count = l?.state === 'ok' ? l.recent.items.length : 0;
          return {
            id: c.id,
            label: c.name,
            ...serverTips(c.id),
            // The same square and flag as in the menu beside it.
            computer: { name: c.name, color: c.color ?? sampleColours?.[c.name], flag: countryFlag(c.country) || undefined },
            extraEnd: true,
            // No list was read: its state says so, and no "0" stands for notes nobody counted (the terminal draws none either).
            ...(l?.state !== 'ok' && hostEnv().browserPage === true ? { countLabel: '' } : {}),
            // Hide empty groups on web while searching; keep unreadable groups on terminal so unsearched computers stay visible.
            showEmpty: hostEnv().browserPage === true ? view.q.trim() === '' : view.q.trim() === '' || l?.state !== 'ok',
            text: <GroupNote part="text" computer={c} load={l} count={count} onRetry={() => notes.reload(c)} onNew={null} />,
            extra: <GroupNote part="actions" computer={c} load={l} count={count} onRetry={() => notes.reload(c)} onNew={null} />,
          };
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- placeOf reads notes.loads
    [shown, notes.loads, one, view.q, serverTips],
  );

  const openHere = (r: Row) => {
    view.open(r.id);
  };
  // Copy link and Copy read-only link: the note's own address in its computer's Notes (logic.ts noteLink), the one Open
  // note opens; the read-only item says what read-only means there.
  const baseOf = (r: Row): string | null => {
    const c = byId.get(r.computerId);
    return c ? notesUrl(c) : null;
  };
  // No address (the computer's routing host or the proxy domain unknown): the item stays, disabled with this one reason,
  // which the menu says once for every item it disables.
  const noAddress = () => ({ isDisabled: true, disabledReason: t('action.noAddress') });
  const linkItems = (r: Row, inDetail = false): RowActionEntry[] => {
    const base = baseOf(r);
    const link = noteLink(base, r.userId, r.note.id);
    const readOnly = noteLink(base, r.userId, r.note.id, true);
    if (!base) {
      return inDetail
        ? [{ id: 'no-address', label: t('action.copyLink'), icon: 'link', ...noAddress(), onAction: () => undefined }]
        : [];
    }
    return [
      { id: 'copy', label: t('action.copyLink'), icon: 'link', ...(link ? { copy: link } : noAddress()), onAction: () => undefined },
      { id: 'copyReadOnly', label: t('action.copyReadOnly'), icon: 'eye', ...(hostEnv().browserPage ? { description: t('action.copyReadOnlyHint') } : {}), ...(readOnly ? { copy: readOnly } : noAddress()), onAction: () => undefined },
    ];
  };
  // A note found again by Check again can be in another notebook than the one its computer has now. Until that one is back, nothing
  // that asks Notes by notebook is offered for it: the answer would be another notebook's.
  const isElsewhere = useCallback((r: Row): boolean => {
    // The search said so itself: true also while the usual notebook's list is not there.
    if (fresh?.id !== r.id && foreign[r.id]?.notebook !== undefined) return true;
    const l = notes.loads[r.computerId];
    const nb = fresh?.id === r.id ? fresh.nb : foreign[r.id]?.notebookId;
    return nb !== undefined && l?.state === 'ok' && !!l.me && l.me.notebookId !== nb;
  }, [fresh, foreign, notes.loads]);
  // Copy for an agent: the command an agent on the note's computer runs to read it; disabled with its reason when an id
  // cannot be written as a command (logic.ts agentCommand).
  const agentOf = (r: Row): RowActionEntry[] => {
    const l = notes.loads[r.computerId];
    if (l?.state !== 'ok' || !l.me || isElsewhere(r)) return [];
    const cmd = agentCommand(r.computerId, l.me.notebookId, r.note.id);
    return [{
      id: 'agent',
      label: t('action.copyAgent'),
      ...(hostEnv().browserPage ? { description: t('action.copyAgentHint', { computer: r.computer }) } : {}),
      icon: 'copy',
      ...(cmd ? { copy: cmd } : { isDisabled: true, disabledReason: t('action.copyAgentNo') }),
      onAction: () => undefined,
    }];
  };
  // Delete: asked in a dialog that names the note (parts/DeleteNote.tsx). A framed Hub sends no change, so it offers none.
  // A note whose delete is on record (sent, answer unknown) opens the same dialog on that record: Check again only.
  const questionFor = useCallback((r: Row): RemoveTarget | null => {
    const held = removeAttempts.get(r.id);
    if (held) return held.target;
    const c = byId.get(r.computerId);
    const l = c ? notes.loads[c.id] : undefined;
    return c && l?.state === 'ok' && l.me && !r.entry && !isElsewhere(r) ? { key: r.id, computer: c, nb: l.me.notebookId, id: r.note.id, title: clean(r.title, 80), trash: l.trash === true, from: capture() } : null;
  }, [byId, notes.loads, isElsewhere]);
  const startRemove = (question: RemoveTarget | null) => {
    if (!question || isFramed()) return;
    setDeletion({ question, previous: new URLSearchParams(live().searchStr).get('sel') ?? undefined });
    navigateNotes({ sel: question.key, win: 'delete-note' });
  };
  // Into another section: this person's rights and who can read it then are asked in the window (parts/MoveNote.tsx).
  const moveItems = (r: Row): RowActionEntry[] => {
    const l = notes.loads[r.computerId];
    if (l?.state !== 'ok' || !l.me || !sections.of(r.computerId) || isElsewhere(r) || r.entry) return [];
    return [{ id: 'move', label: t('move.action'), icon: 'notes', opens: true, ...(l.moves === false ? { isDisabled: true, disabledReason: t('move.older', { computer: r.computer }) } : {}), onAction: () => { setMoving(r); setMoveOpen(true); } }];
  };
  const notebookOf = (r: Row): string | undefined => {
    const l = notes.loads[r.computerId];
    return l?.state === 'ok' && l.me && !isElsewhere(r) ? l.me.notebookId : undefined;
  };
  const removeItems = (r: Row): RowActionEntry[] =>
    // An entry of a table is moved and deleted in its table: the words here are for notes.
    isFramed() || r.entry || ((notes.loads[r.computerId]?.state !== 'ok' || isElsewhere(r)) && !removeAttempts.get(r.id)) ? [] : ['-', { id: 'delete', label: t('action.delete'), icon: 'trash', tone: 'danger', opens: true, onAction: () => startRemove(questionFor(r)) }];
  const actions = (r: Row, inDetail = false): readonly RowActionEntry[] => {
    const hasAddress = !!baseOf(r);
    const opening: RowActionEntry[] = inDetail
      ? []
      : hasAddress
        ? [
            { id: 'here', label: t(OPEN_HERE_LABEL), icon: 'arrow-right', onAction: () => view.open(r.id) },
            { id: 'open', label: t('action.openNote'), icon: 'external', onAction: () => openNote(r) },
            '-' as const,
          ]
        : [
            // The entry keeps its own name; its reason stands under it, once.
            { id: 'no-address', label: t('action.openNote'), icon: 'external', ...noAddress(), onAction: () => undefined },
            '-' as const,
          ];
    return [
      ...opening,
      ...linkItems(r, inDetail),
      ...agentOf(r),
      ...copyEntry(noteCopies(r.note.id, notebookOf(r), r.computerId)),
      ...moveItems(r),
      // Put on Board puts this note, not the whole Notes app: a notes tile on its page.
      ...boardAdd(boardComputer(byId.get(r.computerId)), { program: 'notes', open: { view: 'node', userId: r.userId, nodeId: r.note.id } }),
      // Download saves a file to the device, which only a web page can (core save): a terminal has no such item.
      // Where there is no page to save from (the terminal: notesPlan DOWNLOAD_ELSEWHERE), the item is off and says where to download.
      ...(r.note.hasBody && hostEnv().browserPage === true && !isElsewhere(r) ? [{ id: 'download', label: t('action.download'), icon: 'download' as const, onAction: () => void download(r) }] : []),
      ...(r.note.hasBody && hostEnv().browserPage !== true && DOWNLOAD_ELSEWHERE ? [{ id: 'download', label: t('action.download'), icon: 'download' as const, isDisabled: true, disabledReason: t('action.downloadElsewhere'), onAction: () => undefined }] : []),
      ...(computersLink && byId.get(r.computerId)
        ? [{
            id: 'computer',
            label: t('action.openComputer'),
            icon: 'computer' as const,
            onAction: () => {
              const c = byId.get(r.computerId);
              if (!c) return;
              if (computersLink.kind === 'hub') go(computersLinks.item(computerSel(c)));
              else followPageLink(computersLink, go);
            },
          }]
        : []),
      ...removeItems(r),
    ];
  };
  // A delete ended (from the dialog, or from Check again on the toast a closed dialog left). Told through a ref, so an
  // answer that comes late acts on the page as it is then. The dialog closes itself.
  const removeEnd = useRef<OnRemoveEnd>(() => undefined);
  useEffect(() => {
    removeEnd.current = (a, end) => {
      const { target } = a;
      // Every toast names the note: its title, or "This note" for one without a title.
      const note = target.title ? t('delete.noteNamed', { title: target.title }) : t('delete.noteUnnamed');
      if (end === 'removed' || end === 'gone') {
        // First the AI panel hears that this note is no more: a message that waits to go with it is held back.
        aboutEnded(target.key);
        // The list is read again, and the note stops being the open one. Only Notes' own answer to the delete is "deleted":
        // a note this notebook no longer holds may have been deleted or moved, and the toast says just that.
        notes.reload(target.computer);
        if (view.activeId === target.key) {
          if (deleteOpen) {
            setDeletion((d) => d?.previous === target.key ? { ...d, previous: undefined } : d);
          } else view.open(undefined);
        }
        if (end === 'removed') showToast({ title: t('toast.deleted', { note }), tone: 'ok' });
        else showToast({ title: t('toast.deleteGone', { note }), tone: 'info' });
      } else if (end === 'noNotebook') {
        // Notes cannot find the notebook: nothing is known about the note. The computer's notes are read again.
        notes.reload(target.computer);
        showToast({ title: t('toast.deleteNoNotebook', { note }), tone: 'info' });
      }
      // A refusal the attempt record judged definite (remove.ts: an unknown answer never ends a record), so it is never
      // shown as "may have gone through" (change: false). Try again opens the question again; it sends nothing itself.
      else showErrorToast(t('toast.deleteFailed', { note }), a.err, { retry: { ...(target.from ? { from: target.from } : {}), label: t('action.tryAgain'), onAction: () => startRemove(target) }, change: false });
    };
  });
  const onRemoveEnd = useCallback<OnRemoveEnd>((a, end) => removeEnd.current(a, end), []);

  const none = computers.data?.length === 0;
  // No computer at all: the way to one is the whole page, and a note opened by an old link is a line above it, never a second pane.
  // Where the whole list could not be read, the pane keeps the error and its Try again.
  const onlyStart = none && !byId.has(selCid ?? '') && !linked.failed;
  const step = useServerStep();
  const pitched = usePitched();
  // Only a settled empty or error state has its own primary action. While loading, the header owns New note.
  const listEmpty = rows.length === 0 && !computers.isPending && !reading;
  // The Computer filter on one computer with no search: what that computer's Notes answered, not the generic "nothing
  // matches these filters".
  const oneLine = (c: Computer): string => {
    const k = emptyKinds([c], notes.loads);
    if (k.none.length) return t('empty.c.none', { names: c.name, count: 1 });
    if (k.reading.length) return t('empty.c.reading', { names: c.name });
    if (k.failed.length) return t('empty.c.failed', { names: c.name });
    if (k.off.length) return t('empty.c.off', { names: c.name, count: 1 });
    return t(isDenied(notes.loads[c.id]) ? 'empty.c.denied' : 'empty.c.blocked', { names: c.name });
  };
  const noMatch = one && view.q === '' ? oneLine(one) : undefined;
  // That one computer's Notes gave no full list: the table's error state with Try again (reads it again), not "no match".
  const oneFailed = one && view.q === '' && emptyKinds([one], notes.loads).failed.length > 0 ? one : undefined;

  // The selected note (?sel=<computer id>~<note id>) opens beside the table, over it on a phone. A selection the table does not
  // hold is not "gone": the table lists only the recent notes of each computer.
  const unlistedRow = (id: string): Row | undefined => {
    const [cid = '', nid = '', ...rest] = id.split('~');
    const c = byId.get(cid);
    const l = c ? notes.loads[cid] : undefined;
    // A note this page just proved (created, or a held create Check again found) opens with the id its create went out
    // under, never the computer's current notebook's: a recovered hold may belong to another notebook.
    const userId = fresh?.id === id ? fresh.userId : foreign[id]?.userId ?? (l?.state === 'ok' ? l.me?.userId : undefined);
    if (rest.length || !c || !ID.test(nid) || userId === undefined) return undefined;
    const title = fresh?.id === id ? fresh.name : foreign[id]?.title ?? '';
    return { id, computerId: cid, computer: c.name, userId, note: { id: nid, title, section: '', at: null, hasBody: false }, title, section: '', at: null, ...(foreign[id]?.entry ? { entry: true as const } : {}) };
  };
  // A row menu can ask about another note without loading its frame or
  // taking the current editor away. Back restores the original selection.
  const chosen = deleteOpen && deletion ? deletion.previous : view.activeId;
  // Nothing chosen and room for both: the note changed last stands open, and stays the one while others change.
  const [allParam] = useSearchParam('all');
  const all = allParam === '1' && chosen === undefined;
  const [latest, setLatest] = useState<string | undefined>(undefined);
  const [waited, setWaited] = useState(false);
  const [waitedHere, setWaitedHere] = useState(false);
  useEffect(() => {
    const ids = [setTimeout(() => setWaited(true), 100), setTimeout(() => setWaitedHere(true), 1500)];
    return () => ids.forEach(clearTimeout);
  }, []);
  const hereId = current?.container.id;
  const hereLoad = hereId ? notes.loads[hereId]?.state : undefined;
  const hereReads = shown.some((c) => c.id === hereId && c.state === 'running') && (!hereLoad || hereLoad === 'loading');
  useEffect(() => {
    if (reading && (!waited || (hereReads && !waitedHere))) return;
    // The computer one works on first: opening Notes alone never moves to another one while it has notes.
    const mine = rows.filter((r) => r.computerId === (pick ?? hereId));
    const from = pick || mine.length ? mine : rows;
    if (latest && from.some((r) => r.id === latest)) return;
    setLatest(from.reduce<Row | undefined>((a, r) => (a && (a.at ?? 0) >= (r.at ?? 0) ? a : r), undefined)?.id);
  }, [rows, pick, reading, waited, waitedHere, hereReads, hereId, latest]);
  // Room for the menu beside the page: the open note has the whole page, the menu's panel lists the others.
  const desked = hostEnv().browserPage === true && !onePane;
  const place = useMenuPlace(hostEnv().browserPage === true && !isFramed());
  const inMenu = desked && place !== null && !none;
  // One field over all notes: in the menu's panel, or over the list where no menu stands beside it (a phone); the table's own search
  // gives way to it. A link (?find=, from the top search) fills the field, and never sends anything.
  const [findParam] = useSearchParam('find');
  const [q, setQ] = useState(findParam ?? '');
  // Somebody who looks for a note keeps the field, also while it is empty or holds one letter: no last note opens by itself then.
  const [looks, setLooks] = useState(!!findParam);
  const filled = useRef(findParam);
  useEffect(() => {
    if (findParam === filled.current) return;
    filled.current = findParam;
    if (findParam) { setQ(findParam); setLooks(true); }
  }, [findParam]);
  const type = (next: string) => {
    setQ(next);
    // Emptied in the menu, the search is over: the open note stays when the menu is folded later.
    setLooks(!inMenu || next !== '');
    // Emptied: the link's words go too, so the same link fills the field again.
    if (next === '' && findParam) navigateNotes({ find: undefined }, true);
  };
  const finding = canFind(q);
  // Only while the list holds it: a note just deleted is not asked about again. Finds without a menu beside them have the page.
  const sel = chosen ?? (hostEnv().browserPage && !onePane && !all && !(looks && !inMenu) && rows.some((r) => r.id === latest) ? latest : undefined);
  // A note the list does not hold (a copied link to an older note) still opens when its computer's Notes answered: the note
  // is addressed by its id alone; its title is Notes' own, in the frame.
  const selRow = sel === undefined ? undefined : rows.find((r) => r.id === sel) ?? unlistedRow(sel);
  // The open note's name in the window's title: the arrow at the top says where one came from.
  useWindowTitleDetail(selRow?.title);
  const selComputer = selRow ? byId.get(selRow.computerId) : undefined;
  // A new note goes beside the open one, where this person may add there.
  const beside = selRow && selRow.computerId === target?.id ? sectionNamed(sections.of(selRow.computerId), selRow.section) : undefined;
  const sectionHere = beside?.canAdd ? beside.id : undefined;
  // The path at the top, the AI panel and the open note name one computer: an open note makes its computer the current one.
  // The person picking another one there afterwards is the later word: that computer's last note opens, or all notes.
  const agreed = useRef<{ note?: string; rev: number; tries: number }>({ rev: 0, tries: 0 });
  const openComputer = hostEnv().browserPage && !isFramed() ? selComputer : undefined;
  useEffect(() => {
    if (!openComputer || !sel) { agreed.current = { rev: computerChoiceRev(), tries: 0 }; return; }
    const was = agreed.current;
    if (was.note === sel && was.rev !== computerChoiceRev() && hereId !== openComputer.id) {
      const last = rows.filter((r) => r.computerId === hereId).reduce<Row | undefined>((a, r) => (a && (a.at ?? 0) >= (r.at ?? 0) ? a : r), undefined);
      navigateNotes(last ? { sel: last.id, all: undefined } : { sel: undefined, all: '1' });
      return;
    }
    const tries = was.note === sel ? was.tries : 0;
    // The shell takes back a computer it does not list: asked again a few times, never without end.
    if (hereId !== openComputer.id && tries < 3) {
      chooseComputer({ id: openComputer.id, project_id: openComputer.projectId, ...(openComputer.serverName ? { server_name: openComputer.serverName } : {}) });
      agreed.current = { note: sel, rev: computerChoiceRev(), tries: tries + 1 };
    } else agreed.current = { note: sel, rev: computerChoiceRev(), tries };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follows the open note and the current computer only
  }, [sel, openComputer?.id, hereId]);
  // Such a note may also be deleted, and its own page in the frame then stays empty: Notes is asked for that one note, and
  // only its own "not found" says so here. A note made just now is never asked about.
  const selLoad = selComputer ? notes.loads[selComputer.id] : undefined;
  const asked = selRow !== undefined && fresh?.id !== selRow.id && !rows.some((r) => r.id === selRow.id);
  const { gone, entry } = useNoteGone(api, asked ? selComputer : undefined, selLoad?.state === 'ok' ? foreign[selRow?.id ?? '']?.notebookId ?? selLoad.me?.notebookId : undefined, selRow?.note.id ?? '');
  useEffect(() => {
    if (!deleteOpen) setDeletion(null);
  }, [deleteOpen]);
  const deleteComputer = selCid ? byId.get(selCid) : undefined;
  const deleteLoad = deleteComputer && notes.loads[deleteComputer.id];
  const resolvingDelete = computers.isPending || linked.pending ||
    (deleteComputer?.state === 'running' && (!deleteLoad || deleteLoad.state === 'loading'));
  useEffect(() => {
    if (!deleteOpen) return;
    if (!selParam || isFramed() || (removing && removing.key !== selParam) ||
        // The note asked about is itself an entry of a table; the open one behind the window of another note says nothing about that.
        (entry && selRow?.id === selParam && !removeAttempts.get(selParam)) || (!removing && (gone || (!selRow && !resolvingDelete))) ||
        (!removing && stopDelete && removeAttempts.get(selParam)?.phase !== 'unknown')) {
      navigateNotes({ win: undefined }, true);
      return;
    }
    if (removing || !selRow || selRow.id !== selParam || gone) return;
    const question = questionFor(selRow);
    if (question) setDeletion({ question, previous: selParam });
    else if (!resolvingDelete) navigateNotes({ win: undefined }, true);
  }, [deleteOpen, stopDelete, selParam, removing, selRow, gone, entry, resolvingDelete, questionFor, navigateNotes]);
  // The head of the menu's panel, beside "Notes": New note while a note is open (without one the page's head has the full button).
  const headPlace = useMenuPlace(hostEnv().browserPage === true && !isFramed(), '[data-menu-head="notes"]');
  // Without that menu (a phone) the table lists the computers with notes, and the others stand in one line under it, as in the menu.
  const awayBelow = hostEnv().browserPage === true && !inMenu && !one && sel === undefined && rows.length > 0 && !view.error;
  const listed = (id: string): boolean => {
    const c = byId.get(id), l = notes.loads[id];
    return inMenu ? l?.state === 'ok' : !c || !isAway(c, l) || rows.some((r) => r.computerId === id);
  };
  const toAll = () => navigateNotes({ all: '1', sel: undefined });
  const openHit = (h: Hit) => {
    if (h.notebook !== undefined || h.entry) setForeign((was) => ({ ...was, [h.id]: h }));
    view.open(h.id);
  };
  const finder = <NoteFind api={api} computers={computers.data ?? []} whole={computers.whole} rows={rows} q={q} onQ={type} sel={sel} onOpen={openHit} onPage={!inMenu} />;
  const finderHere = hostEnv().browserPage === true && !isFramed() && !inMenu && sel === undefined && !none && !computers.isError;
  // With no server there is no Notes program its prompts could work in.
  const agentHint = none && noServerYet(step?.mode) ? undefined : <AgentHint page="notes" facts={agentFacts} {...(agentOpen ? { isOpen: true, onOpenChange: setAgentOpen } : {})} />;
  const elsewhere = selRow !== undefined && isElsewhere(selRow);
  // An entry of a table opened by its address alone: Notes said what it is.
  const openRow = useMemo(() => (selRow && entry ? { ...selRow, entry: true as const } : selRow), [selRow, entry]);
  // Found in a notebook Notes cannot open in a browser: read here (NoteRead.tsx).
  const farHit = elsewhere && fresh?.id !== selRow.id && foreign[selRow.id]?.notebook !== undefined ? foreign[selRow.id] : undefined;
  const newHere = desked && !isFramed() && !headPlace;
  const detail =
    selRow && selComputer && !gone && farHit ? (
      <NoteRead key={farHit.id} hit={farHit} computer={selComputer} api={api} {...(inMenu ? {} : { onAll: toAll })} add={newHere ? { onPress: () => startNew(target, sectionHere), off: can ? undefined : offReason() } : undefined} />
    ) : selRow && openRow && selComputer && !gone ? (
      <NoteDetail key={`${selRow.computerId}~${selRow.userId}`} row={openRow} computer={selComputer} elsewhere={elsewhere} nb={selLoad?.state === 'ok' && !elsewhere ? selLoad.me?.notebookId : undefined} role={selLoad?.state === 'ok' ? selLoad.me?.role : undefined} views={selLoad?.state === 'ok' ? selLoad.views : undefined} older={selLoad?.state === 'ok' && selLoad.writers !== undefined ? !selLoad.writers : undefined} api={api} onOpenNote={(id) => view.open(`${selRow.computerId}~${id}`)} base={notesUrl(selComputer)} projectId={selComputer.projectId} onOpenTab={() => openNote(selRow)} menu={actions(openRow, true)} unlisted={!rows.some((r) => r.id === selRow.id)} focusFrame={fresh?.id === selRow.id} onRefresh={() => void computers.refetch()} onComputers={toComputers} {...(inMenu ? {} : { onAll: toAll })} add={newHere ? <Button size="sm" variant="primary" icon="plus" onPress={() => startNew(target, sectionHere)} isDisabled={!can} disabledReason={can ? undefined : offReason()}>{t('action.new')}</Button> : undefined} agent={desked ? agentHint : undefined} agentOpen={desked && agentOpen} />
    ) : sel !== undefined ? (
      <NoteMissing
        list={{ pending: (!computers.data && !computers.isError) || linked.pending, failed: (!computers.data && computers.isError) || linked.failed, error: !computers.data && computers.isError ? computers.error : linked.error }}
        computer={byId.get(sel.split('~')[0] ?? '')}
        load={notes.loads[sel.split('~')[0] ?? '']}
        onRetryList={() => (!computers.data ? void computers.refetch() : linked.retry())}
        onRetry={() => { const c = byId.get(sel.split('~')[0] ?? ''); if (c) notes.reload(c); }}
        onComputers={toComputers}
        gone={gone}
        // Beside the menu's list a page without a note opens the last one: back is the table of all notes.
        onBack={() => (hostEnv().browserPage === true && !onePane ? toAll() : view.open(undefined))}
      />
    ) : null;

  // The table's own controls are the person's: changing the Computer filter there, or Clear all while it holds a
  // computer, records and keeps the person's choice first. The restore and the realm drop go through
  // view.setFilter, never through these.
  const keepNow = useRef(keep);
  useEffect(() => {
    keepNow.current = keep;
  });
  const choose = useCallback((id: string) => {
    chose.current = id;
    keepNow.current(id);
  }, []);
  const chips = useMemo(() => view.chips.map((c) => (c.id === 'computer' ? { ...c, onChange: (raw: string | undefined) => { choose(raw ?? ''); c.onChange(raw); } } : c)), [view.chips, choose]);
  // Nothing could be read: the notice stands in the empty list, not above it, so it is said once. It keeps each computer's
  // reason, sign-in, wait and Try again.
  const saidOnce = hostEnv().browserPage && failedAll && !one && !view.error && failures.length > 0;
  // No running computer's Notes answered: the table's own error state, its sentence naming each computer's answer.
  // The note that stands open is the marked row, chosen or not.
  const tableView = { ...view, activeId: sel, chips, error: view.error ?? (saidOnce || allShut ? undefined : failedAll ? kinds.failed : oneFailed ? [oneFailed] : undefined), clearAll: () => { if (pick !== undefined) choose(''); view.clearAll(); } };
  // The read notice already owns the individual and combined retries for these errors.
  const noticeRetries = !view.error && failures.length > 0 && (!!oneFailed || !otherFailures.length);
  const list = (
    <DataTable
      label={t('table')}
      columns={columns}
      view={tableView}
      // One field for the notes, not two. Words from an old link (?q=) keep the table's own, so they can be taken out.
      {...((finderHere || inMenu) && view.q.trim() === '' ? { search: false } : {})}
      // Refresh reads the computer list again first: a computer started elsewhere since is read too, not skipped as stopped.
      // A linked computer past the first page is read again by its own page: once that answers, a change of its state
      // is a new set of computers, read then.
      onRefresh={() => { linked.retry(); void notes.refresh(computers.refetch().then((r) => (r.data ? readOf(r.data.list) : undefined), () => undefined)); }}
      onRetry={noticeRetries ? undefined : () => (view.error ? void computers.refetch() : oneFailed && !failedAll ? notes.reload(oneFailed) : retry())}
      errorBody={view.error ? undefined : oneFailed && !failedAll ? oneLine(oneFailed) : emptyBody}
      {...(noMatch ? { noMatch } : {})}
      countLabel={(n) => t('count', { count: n })}
      actions={(row) => actions(row)}
      menuAbout={(r) => ({ name: r.title || t('note.title'), sign: 'book' })}
      onRowAction={openHere}
      groupBy={(r) => r.computerId}
      // The menu beside the list already names the computers that are not ready, with their ways: not a second time here.
      groups={(inMenu && !one) || awayBelow ? groups.filter((g) => listed(g.id)) : groups}
      stickyGroups
      // One header line per computer: its name and count, what Notes said and Open Notes.
      storageKey="notes"
      // No note to list: the kit empty state says what each computer's Notes answered. An account with no server gets
      // the way to one; an account with a server and no computer gets a computer on it.
      empty={none && step ? <FreePlanAvailability mode={step.mode} title={t('empty.title')} onRefresh={step.refresh} /> : allShut ? (
        <ShutOutState computers={failures.map((f) => ({ computer: f.id, name: f.name }))} />
      ) : saidOnce ? (
        <div className={desk.blank}>
          <EmptyPicture icon="kit-notes" size="md" />
          <h2 className={desk.blankTitle}>{t('empty.unreadTitle')}</h2>
          <ComputerReads failures={failures} />
        </div>
      ) : hostEnv().browserPage ? (
        <div className={desk.first}>
        <div className={desk.blank}>
          <EmptyPicture icon="kit-notes" size="md" />
          <h2 className={desk.blankTitle}>{!shown.length ? t('empty.title') : noneYet ? t('empty.noneTitle') : t('empty.someTitle')}</h2>
          <div className={desk.blankWhy}>{shown.length ? emptyBody : none ? t('empty.body') : null}</div>
          <div className={desk.blankActs}>
            {shown.length ? <>{way(ways[0], true)}{way(ways[1], false)}</> : none && toComputers ? <Button variant="primary" onPress={toComputers}>{t('action.getComputer')}</Button> : null}
          </div>
        </div>
        {noneYet && <NoteIntro large />}
        </div>
      ) : (
        <EmptyState
          icon="kit-notes"
          picture={!shown.length || noneYet ? <Drawing art={artNotebook} /> : undefined}
          title={!shown.length ? t('empty.title') : noneYet ? t('empty.noneTitle') : t('empty.someTitle')}
          body={shown.length ? emptyBody : none ? t('empty.body') : undefined}
          action={shown.length ? way(ways[0], true) : none && toComputers ? <Button variant="primary" onPress={toComputers}>{t('action.getComputer')}</Button> : undefined}
          secondary={way(ways[1], false)}
        />
      )}
    />
  );

  const header = {
    title: t('title'),
    count: view.hasData && !view.isLoading && !tableView.error ? formatNumber(rows.length) : undefined,
    subtitle: t('subtitle'),
    actions: agentHint,
    // The header keeps New note on filtered and failed lists, where the empty card cannot offer it: a failed
    // computers refetch (`view.error`) draws the list's error in the empty card's place.
    primary: none || isFramed() || (listEmpty && !failedAll && !view.isFiltered && !view.error && (ways[0] === 'new' || ways[1] === 'new')) ? undefined : { label: t('action.new'), icon: 'plus' as const, onPress: () => startNew(target), isDisabled: !can, ...(can ? {} : { disabledReason: offReason() }) },
    primaryQuiet: listEmpty && !failedAll && !view.error,
    // The same header button owns the action before and after the computers answer on a phone.
    primaryAsFab: false,
  };
  // While the first notes are read the places stand already, so nothing jumps when they come.
  // One pane: the page's line stands over the list alone; an open note has its own head there.
  const led = desked || (hostEnv().browserPage && (detail === null || onlyStart));
  // Not before the width is known: a phone would take the place shown here for a note just closed, and move the focus.
  const [sized, setSized] = useState(false);
  useEffect(() => setSized(true), []);
  const waiting = desked && sized && !all && !(looks && !inMenu) && detail === null && !none && !rows.length && !view.error && !failedAll && (!computers.data || reading);
  const open = waiting || (desked && detail !== null && !onlyStart);
  const body = (
      <ListDetailPage
        storageKey="notes"
        emptyAsFrame
        focused={open}
        // An open note never moves because of another computer: the list names the computers that did not answer, with their Try again.
        banner={failures.length && !saidOnce && !allShut && !(hostEnv().browserPage && detail !== null) ? <ComputerReads failures={failures} /> : onlyStart && sel !== undefined && !linked.pending ? <Band tone="neutral" live="off">{t('note.noComputer')} {t('note.noComputerBody')}</Band> : undefined}
        {...(desked ? { className: open ? `${desk.page} ${desk.open}` : `${desk.page}`, listWidth: 292, /* One key from reading to "no notes": a key that went away would count as a closed note, and the list would take the focus. */ ...(waiting || (sized && !all && !(looks && !inMenu) && !rows.length && detail === null) ? { selected: 'reading' } : open && sel !== undefined ? { selected: sel } : {}) } : led ? {} : { header })}
        {...(unread > 0
          ? {
              toolbar: (
                <Notice>
                  {/* How many there are only when the list read is the whole list (its own pagination says so). */}
                  {computers.whole ? t('moreComputersOf', { shown: shown.length, total: computers.data?.length ?? 0 }) : t('moreComputers', { shown: shown.length })}
                  {toComputers ? (
                    <>
                      {' '}
                      <TextButton onPress={toComputers}>{t('action.openComputers')}</TextButton>
                    </>
                  ) : null}
                </Notice>
              ),
            }
          : {})}
        list={list}
        detail={onlyStart ? null : waiting ? <div className={desk.note}><div className={`${desk.wait} ${desk.waitHead}`}><Skeleton variant="text" rows={7} /></div></div> : detail}
      />
  );

  return (
    <>
      {led ? (
        <div className={desked ? desk.room : desk.one}>
          {/* An open note is the page: its own title leads, the menu says where one is. */}
          {!open && <div className={desk.head}>
            <PageLead
              title={t(desked && !none ? 'list.all' : 'title')}
              sign="book"
              why={t('lead')}
              more={desked ? header.actions : undefined}
              action={header.primary && <Button variant={header.primaryQuiet || (desked && headPlace) ? 'secondary' : 'primary'} icon="plus" onPress={header.primary.onPress} isDisabled={header.primary.isDisabled} disabledReason={header.primary.disabledReason}>{header.primary.label}</Button>}
            />
            <Faq faq={{ items: pageFaq(t).items }} />
            {rows.length > 0 && !isFramed() && <NoteIntro />}
          </div>}
          {finderHere && finder}
          {!(finderHere && finding) && (none && pitched && sel === undefined ? <div className={desk.pitched}><NotesPitch before={body} /></div> : body)}
          {awayBelow && !finding && view.q.trim() === '' && <div className={desk.away}><NotesAway computers={shown.filter((c) => !rejected(c))} loads={notes.loads} rows={rows} onRetry={(c) => notes.reload(c)} /></div>}
          {!desked && header.actions && <div className={desk.agent}>{header.actions}</div>}
        </div>
      ) : body}
      {/* The menu's head is the same with and without an open note. An empty page's own New note is the yellow one then. */}
      {desked && headPlace && !none && !isFramed() && <InMenu place={headPlace}><IconButton variant={listEmpty && !open ? 'secondary' : 'primary'} size="sm" icon="plus" label={t('action.new')} onPress={() => startNew(target, sectionHere)} isDisabled={!can} disabledReason={can ? undefined : offReason()} /></InMenu>}
      {/* All computers, also while the table is narrowed to one: the menu is the whole list. */}
      {inMenu && place && <NoteList place={place} finder={finder} finding={finding} rows={rows} computers={detail !== null ? shown : shown.filter((c) => !rejected(c))} loads={notes.loads} sel={sel} all={all} actions={actions} onOpen={openHere} onAll={toAll} onNew={(c) => (placeOf(c) && !isFramed() ? (section) => startNew(c, section?.id) : null)} onRetry={(c) => notes.reload(c)} sections={sections.of} onNewSection={(c) => { setSectionFor(c); setSectionOpen(true); }} />}
      {newOpen && adding && (
        <NewNote
          key={adding.c.id}
          api={api}
          computer={adding.c}
          me={adding.target.me}
          title={adding.title}
          // The computers a note can be made on now; the typed title goes along when another is picked.
          computers={shown.filter((c) => c.id === adding.c.id || placeOf(c))}
          onComputer={(id, title) => { const c = byId.get(id); const p = placeOf(c); if (c && p) setAdding({ c, target: p, title }); }}
          place={adding.target.place}
          sections={sections.of(adding.c.id)}
          section={adding.section}
          onSection={(x) => sections.add(adding.c, x)}
          onClose={() => navigateNotes({ win: undefined }, true, true)}
          held={store.holds[adding.c.id] ?? null}
          sendingOut={addingOut}
          stopRequested={stopNew}
          onStopChange={(open) => navigateNotes({ win: open ? 'stop-new-note' : 'new-note' }, true)}
          onAdded={() => notes.reload(adding.c)}
          // Replace the dialog with the proven note so Back returns to the list.
          onCreated={(note, userId, nb) => {
            const id = `${adding.c.id}~${note.id}`;
            // Said once, so the note that opens is known to be the one just made (or the one Check again found).
            const named = clean(note.name, 80);
            showToast({ title: named ? t('toast.created', { title: named, computer: adding.c.name }) : t('toast.createdUnnamed', { computer: adding.c.name }), tone: 'ok' });
            setFresh({ id, userId, name: note.name, nb });
            notes.reload(adding.c);
            navigateNotes({ win: undefined, sel: id }, true, true);
          }}
          onClaim={(sent) => claim(adding.c.id, sent)}
          onMove={(from, sent) => move(adding.c.id, from, sent)}
          onAnswered={(note) => answered(adding.c.id, note)}
          onSettle={(note) => settle(adding.c.id, note)}
          onRelease={(note) => release(adding.c.id, note)}
        />
      )}
      {sectionOpen && sectionFor && nbOf(sectionFor) && <NewSection api={api} computer={sectionFor} nb={nbOf(sectionFor)!.notebookId} onClose={() => setSectionOpen(false)} onMade={(x) => {
        sections.add(sectionFor, x);
        showToast({ title: t('section.made', { section: x.name, computer: sectionFor.name }), tone: 'ok' });
        setSectionOpen(false);
      }} />}
      {moveOpen && moving && byId.get(moving.computerId) && nbOf(byId.get(moving.computerId)!) && <MoveNote key={moving.id} api={api} computer={byId.get(moving.computerId)!} me={nbOf(byId.get(moving.computerId)!)!} note={{ id: moving.note.id, title: clean(moving.title, 80) }} sections={sections.of(moving.computerId) ?? []} onSection={(x) => sections.add(byId.get(moving.computerId)!, x)} onClose={() => setMoveOpen(false)} onMoved={(x) => {
        const name = clean(moving.title, 80);
        notes.reload(byId.get(moving.computerId)!);
        showToast({ title: t('move.done', { note: name ? t('delete.noteNamed', { title: name }) : t('delete.noteUnnamed'), section: x.name || t('section.unnamed') }), tone: 'ok' });
        setMoveOpen(false);
      }} />}
      {deleteOpen && removing && removing.key === selParam && (
        <DeleteNote
          key={removing.key}
          target={removing}
          api={api}
          attempts={removeAttempts}
          stopRequested={stopDelete}
          onStopChange={(open) => navigateNotes({ win: open ? 'stop-delete-note' : 'delete-note' }, true)}
          // Bound to what the dialog opened with: the same computer, still read, still that notebook; never in a frame.
          allowed={() => {
            const l = notes.loads[removing.computer.id];
            const now = live();
            const params = new URLSearchParams(now.searchStr);
            return !isFramed() && now.pathname === '/notes' && params.get('sel') === removing.key &&
              params.get('win') === 'delete-note' && byId.has(removing.computer.id) && l?.state === 'ok' && l.me?.notebookId === removing.nb && (l.trash === true) === (removing.trash === true);
          }}
          onClose={() => navigateNotes({ win: undefined, sel: deletion?.previous }, true)}
          onEnd={onRemoveEnd}
        />
      )}
    </>
  );
}
