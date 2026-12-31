// Get a computer. Choose the source, name and colour, server, project and optional settings.
// Only a complete selection has a closing summary. A copy uses Copy's own form (useCopyForm), drawn here with its Make copy. The system is fixed (shown as Linux, never sent). A field is sent
// only when changed from the API's default. Environment values are secrets: they are never logged or stored, a refusal
// never shows the server's text, and the form is dropped when the drawer closes. One create at a time; a create whose
// answer was lost is "may have gone through".
import { ComputerPick, ProjectHelp, ProjectPick } from '../../../kit/pick';
import form2 from './create/window.module.css';
import { computerShownState, hostEnv, isRealmLimit, realmLabel, reinstalledOffers, sendProved, suggestName, useFreePlanStatus, useRealms as useCoreRealms, useSetupState } from '@core';
import { FormStateProvider } from '@kit/forms/lock';
import { useWipeOn } from '@kit/forms/Secret';
import { FreePlanAvailability, Beside, Button, ColorPicker, ConfirmDialog, Disclosure, Drawer, FormFooter, IconButton, normalizeHexColor, PickerField, PickerPanel, Popover, ProjectPicker, RadioGroup, randomPresetColor, RowNote, SettingGroup, SettingRow, showToast, Stack, TextField, useComputerStateWord, useComputerStateWords, useSearchParam, useStrings, type ListMore, type OutcomeLike, Form, PRESET_COLORS, ownerStep, serverStep } from '@kit';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { DEFAULT_FORM, type Created, type CreateForm, changed, check, keyNotInstalled, kvmLeftOff } from '../create-logic';
import { SSH_KEY_TEXT_MAX, checkSshKey, isBlankSshKeyText, secretLike } from '../ssh-logic';
import { pressBefore, pressRealm, useCreate, useHostRealm } from '../data';
import { afterProof, markPress } from '../firstPick';
import { serverWordsOf } from './serverShown';
import { computerColor, offered, paidWaitIn, projectName, serverLabel, serverCpuKind, sizeParts } from '../logic';
import strings from '../strings.en.json';
import type { Computer, Project, Realm, Server } from '../types';
import { StatePill } from './Bits';
import { HostRealm, ProjectAction } from './create/Project';
import { createReason } from './create/readiness';
import { Summary } from './create/Summary';
import { ComesWith } from './create/ComesWith';
import { PLACE_OF, PLACE_TITLE, Places, type Place } from './create/Places';
import { LabelAction } from '@kit/forms/LabelAction';
import { useServersLate } from './create/useServersLate';
import { Where } from './create/Where';
import { useCopyForm } from './Drawers';
import { HeldCreate } from './Held';
import { MachineMark } from './MachineMark';
import { NewProject } from './NewProject';
import { createUpgrade, serverOf } from './upgrade';
import { useOut } from './useOut';
import { refusal, useRunner } from './runner';

/** How long after the default server moved by itself a Get computer press sends nothing (a press begun before it). */
const MOVED_HOLD_MS = 1_500;
/** The swatches offered: the palette's first eight, which fit one line beside the hex field. Any other colour is typed. */
const COLORS = PRESET_COLORS.slice(0, 8);
/** The key text a wipe leaves: only one public key line stays. */
// Blank text (spaces and line breaks only) is an empty optional field: the wipe leaves it, and it never holds the form.
const keepSsh = (ssh: string): string => (isBlankSshKeyText(ssh) || checkSshKey(ssh).ok ? ssh : '');
const CODES = ['COMPUTER_NAME_IN_USE', 'SSH_PUBLIC_KEY_IN_USE', 'SERVER_COMPUTER_LIMIT', 'PROJECT_COMPUTER_LIMIT', 'ENV_BLOCK_TOO_LARGE', 'ENV_UNREPRESENTABLE'] as const;
// The account's Realm limit refused the create (a new realm among the computer's realms): the kit's one sentence for
// it, with the way to more realms, in place of this form's "not created" line.
const sharedWords = (code: string | undefined): boolean => isRealmLimit({ code });

/** The project an untouched form starts on: the account's default project when the list holds it (the API lists
 *  newest first), else the first one, else none. */
function defaultProjectOf(list: readonly Project[]): string {
  return (list.find((p) => p.is_default) ?? list[0])?.id ?? '';
}

export function CreateDrawer({
  isOpen,
  servers,
  projects,
  realms,
  onClose,
  onDone,
  serversError,
  serverError,
  onServersRetry,
  computers,
  counted,
  canCopy,
  startProject,
  startServer,
  projectsMore,
  projectsError,
  projectsBusy,
  onProjectsRetry,
  onMade,
}: {
  isOpen: boolean;
  servers: Server[] | undefined;
  serversError: boolean;
  serverError?: unknown;
  /** Reads the list of servers again; what it returns settles with that read. */
  onServersRetry?: () => unknown;
  projects: Project[] | undefined;
  realms: Realm[] | undefined;
  onClose: () => void;
  onDone: () => void;
  /** The computers of the realm shown, as far as they are read: the Copy from list. */
  computers?: readonly Computer[];
  /** Every computer of the account, from a list read to its end: the counts on dedicated servers. Absent: no counts. */
  counted?: readonly Computer[] | undefined;
  /** This login may copy computers: the form offers "A copy of one of yours". */
  canCopy?: boolean;
  /** The project the person pressed "Add a computer" at: the form (a copy too) stays on it until they pick another, never
   *  on the default one, and with it gone from the list nothing is sent. */
  startProject?: string;
  /** The server whose free place was pressed: the form starts on it, as long as it has room. */
  startServer?: string;
  /** What `projects` leaves out of the account's list (data.ts useAllProjects): the first page is offered at once. */
  projectsMore?: ListMore | undefined;
  /** The projects list's read error, when it could not be read (nothing can be sent until it is). */
  projectsError?: unknown;
  /** The projects list is being read again (a copy waits for it before it trusts the project). */
  projectsBusy?: boolean;
  /** Reads the projects list again (joining a read in flight); resolves with that read's result (TanStack's refetch),
   *  which tells a project made here from a list read that answered without it. */
  onProjectsRetry?: () => unknown;
  /** The id of the computer just made (a new one or a copy), when the answer names it: a form that opened this one picks it. */
  onMade?: (id: string) => void;
}) {
  const t = useStrings(strings);
  const stateWord = useComputerStateWord();
  const out = useOut();
  const { selected, pinned } = useCoreRealms();
  const inRealm = HEX24.test(selected);
  // The realm the create lands in (data.ts useHostRealm: a token session's pinned realm, else the realm shown; undefined
  // is the base host). That host always adds its realm to the new computer, so it is shown checked and locked, and
  // never sent. It needs no realm list: the name falls back to core's label (alias, else short id) while the list is
  // not in.
  const hostRealm = useHostRealm();
  const hostName = hostRealm === undefined ? '' : (realms?.find((r) => r.id === hostRealm)?.name ?? labelText(hostRealm));
  const realmNote = hostRealm === undefined ? null : <HostRealm name={hostName} color={realms?.find((r) => r.id === hostRealm)?.color} />;
  const otherRealms = (realms ?? []).filter((r) => r.id !== hostRealm);
  // The review's realms: the host realm (always added), then any picked in More options.
  const hostReview = hostRealm === undefined ? [] : [{ name: hostName, color: realms?.find((r) => r.id === hostRealm)?.color }];
  const create = useRunner<{ project: string; body: Record<string, unknown>; before?: readonly string[]; realm?: string }>(useCreate(), { lock: 'computer.create', vars: (i) => ({ project: String(i.project ?? ''), body: { name: String(i.name ?? '') } }) });
  const [form, setForm] = useState<CreateForm>(DEFAULT_FORM);
  // What the person picked themselves (not the drawer's defaults): a picked project is never swapped for another,
  // and a picked server counts as an edit New project would drop.
  const [picked, setPicked] = useState<{ project?: true; server?: true }>({});
  // A project made here (NewProject: the id a done answer to its own send names, or Select on a held one proved),
  // picked as soon as the list holds that id (never a name: another owner's shared project may have it); a later pick
  // of the person's own takes its place. While it is sent the drawer neither closes, switches to Copy, nor sends the
  // computer (projBusy).
  const [want, setWant] = useState<string | null>(null);
  const wantRef = useRef<string | null>(null);
  wantRef.current = want;
  const [projBusy, setProjBusy] = useState(false);
  // New project's form shows in the Project row; while it does, or while a project create is held, the row's button is away.
  const [projectStep, setProjectStep] = useSearchParam('getProject');
  const [windowName] = useSearchParam('win');
  const [inlineProject, setInlineProject] = useState(false);
  const newOpen = windowName === 'get-computer' ? projectStep === 'new' : inlineProject;
  const setNewOpen = (open: boolean) => {
    if (windowName !== 'get-computer') setInlineProject(open);
    else if (newOpen !== open) setProjectStep(open ? 'new' : undefined, { replace: true, keepScroll: true });
  };
  const [projHeld, setProjHeld] = useState(false);
  // Moves on every project picked by hand: a made project is picked only if nothing was picked since it was sent.
  const pickGen = useRef(0);
  // The list is read for a made project: a read that answers without it ends the wait (the project row then asks for a
  // pick: it is not listed here), a failed one shows in the Project row with Try again (which reads for it once more).
  // Only the latest read for the project still wanted counts.
  const readSeq = useRef(0);
  const readFor = (id: string) => {
    const seq = ++readSeq.current;
    void Promise.resolve(onProjectsRetry?.()).then((res) => {
      if (seq !== readSeq.current || wantRef.current !== id) return;
      const r = res as { isError?: unknown; data?: unknown } | undefined;
      if (!r || r.isError || !Array.isArray(r.data)) return;
      if ((r.data as readonly { id?: unknown }[]).some((p) => p?.id === id)) return;
      setWant(null);
      setPicked((x) => ({ ...x, project: true }));
      patch({ project: '' });
    }, () => undefined);
  };
  const readForRef = useRef(readFor);
  readForRef.current = readFor;
  const wantMade = useCallback((id: string, gen: number) => {
    if (gen !== pickGen.current) return;
    setWant(id);
    wantRef.current = id;
    readForRef.current(id);
  }, []);
  const selectMade = useCallback((id: string) => {
    pickGen.current++;
    setWant(id);
    wantRef.current = id;
    readForRef.current(id);
  }, []);
  // Try again in the Project row: while a made project is wanted, the read is judged for it too.
  const retryProjects = () => {
    if (wantRef.current !== null) readFor(wantRef.current);
    else onProjectsRetry?.();
  };
  const [more, setMore] = useState(false);
  // The second step: whether it was open once, the place chosen in its menu, and whether the two take turns (a phone).
  const [opened, setOpened] = useState(false);
  const [place, setPlace] = useState<Place>();
  const [steps, setSteps] = useState(false);
  // Where the computer starts from: a new one (this form), or a copy of `src` (Copy's form, drawn here). The new
  // form keeps its values while a copy is shown, so going back loses nothing.
  const [from, setFrom] = useState<'new' | 'copy'>('new');
  // The computer picked to copy, kept as picked: a list read again without it (deleted elsewhere, or the list
  // emptied) never drops a copy being sent or held. The fresh row replaces it while the list has it.
  const [src, setSrc] = useState<Computer | null>(null);
  // Turning the Hoody kit off asks first: the computer is made without it and it can't be added later.
  const [getStep, setGetStep] = useSearchParam('getStep');
  const kitAsk = isOpen && getStep === 'without-kit';
  const setKitAsk = (open: boolean) => setGetStep(open ? 'without-kit' : undefined, { replace: true, keepScroll: true });
  const [sshError, setSshError] = useState<string>();
  const room = useMemo(() => offered(servers), [servers]);
  const roomiest = room.find((x) => x.id === startServer) ?? room[0];
  // Any server in use at all (full ones count): with none the words say so, never "no room left".
  const anyServer = (servers ?? []).some((x) => x.status === 'active' || !x.status);
  const roomUp = createUpgrade(servers, room.length);
  // No server offered, but a paid server the account has takes none yet: why, in place of "no server" and of "no
  // room" (a full free server beside it must not hide the reason the paid one, which may have room, is not offered).
  const paidWait = room.length ? null : paidWaitIn(servers);
  // No full server would get a place back from a deleted computer (each one in use is paused, max 0, or not known to be
  // full) while one is paused: deleting a computer would not help.
  const inUse = (servers ?? []).filter((x) => x.status === 'active' || !x.status);
  const paused = anyServer && inUse.some((x) => !!x.cap && x.cap.max <= 0) && !inUse.some((x) => !!x.cap && x.cap.max > 0 && x.cap.used >= x.cap.max);
  // Make the existing guard against a press begun on a different default visible in the footer.
  const [moved, setMoved] = useState<{ readonly what: 'server' | 'project' } | null>(null);
  useEffect(() => {
    if (!moved) return;
    const timer = setTimeout(() => setMoved(null), MOVED_HOLD_MS);
    return () => clearTimeout(timer);
  }, [moved]);
  const patch = (p: Partial<CreateForm>) => setForm((f) => ({ ...f, ...p }));
  // Counts the private keys (and pieces of one) the SSH key field refused since the form was opened: each refusal
  // gives the field a new editor, and after the first one the field is strict (secretLike), as the SSH key drawer's.
  const [sshRefusals, setSshRefusals] = useState(0);
  // A text the field refused and emptied (as it came in, on Get computer, or by the page-hide wipe) holds the
  // form until the person edits the field again: Get computer never sends a computer without the key they meant to
  // give it.
  const sshHeld = useRef(false);
  const typeSsh = (v: string) => {
    // Size first: no key is that long, so none of it is read or kept.
    if (v.length > SSH_KEY_TEXT_MAX) {
      patch({ ssh: '' });
      setSshError('ssh_notkey');
      sshHeld.current = true;
      return;
    }
    // A private key pasted by mistake is refused at once: it never stays in the field until the form is sent.
    const checked = checkSshKey(v);
    if (secretLike(v, sshRefusals > 0) || (!checked.ok && checked.why === 'private')) {
      patch({ ssh: '' });
      setSshError('ssh_private');
      setSshRefusals((n) => n + 1);
      sshHeld.current = true;
      return;
    }
    sshHeld.current = false;
    setSshError(undefined);
    patch({ ssh: v });
  };
  // Environment values are secrets: they go when the tab is left, the page locks or the session ends. So does a key
  // text that is not one public key line (it may be a private key pasted by mistake).
  useWipeOn(() => setForm((f) => {
    const ssh = keepSsh(f.ssh);
    // A key text the wipe empties holds the form, as a refusal does (setting the ref twice is the same).
    if (ssh !== f.ssh) sshHeld.current = true;
    return f.env === '' && ssh === f.ssh ? f : { ...f, env: '', ssh };
  }));

  useEffect(() => {
    if (!isOpen) {
      // The form (its environment textarea included) leaves the page on close.
      setForm(DEFAULT_FORM);
      setSshRefusals(0);
      sshHeld.current = false;
      setPicked({});
      setWant(null);
      readSeq.current++;
      setInlineProject(false);
      setMore(false);
      setOpened(false);
      setPlace(undefined);
      setFrom('new');
      setSrc(null);
      setSshError(undefined);
      setMoved(null);
      create.reset();
      return;
    }
    const first = suggestName();
    // One of the swatches the Colour row shows (COLORS: the palette's first ones, so they fit one line).
    const color = randomPresetColor(() => (Math.random() * COLORS.length) / PRESET_COLORS.length);
    setForm((f) => ({ ...f, name: first, suggestion: first, color, colorStart: color, project: f.project || defaultProjectOf(projects ?? []) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);
  // The default follows the list (a paid server read after the drawer opened becomes it) until the person picks a
  // server in Where it runs: a server they pressed is never swapped, even the one already shown (a press on it keeps it).
  useEffect(() => {
    if (isOpen && roomiest && (!form.server || (!picked.server && form.server !== roomiest.id))) {
      if (form.server) setMoved({ what: 'server' });
      patch({ server: roomiest.id });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, room.length, roomiest?.id, picked.server]);

  // While a create may have gone through, the form is hidden behind the held band: nothing to submit and no unsaved
  // edits to warn about (the band's Check again and Dismiss are the way on).
  const sendForm: CreateForm = { ...form, hostRealm };
  // The project the create goes under, or '' when there is none to send. A realm's API host lists, and creates
  // under, only that realm's projects (the API refuses another realm's project on purpose): the account's default
  // project is in no realm, so a realm can list none. With no project nothing is ever sent (core would refuse an
  // empty :pid unsent): an empty list says how to get one, a list still loading or unread says to wait or retry.
  // The list decides, never a remembered pick: a project chosen earlier that the current list lacks (deleted, or
  // moved out of this realm) is never sent, and a failed read blocks even over cached rows (the retry shows).
  const listed = projects ?? [];
  // An untouched default follows the list (the account's default project as soon as it is listed, which may be on a later
  // page; until then the first one shown); a project the person picked that the list lost waits for a new pick ('gone'),
  // never another project in its place.
  const home = listed.find((p) => (startProject ? p.id === startProject : p.is_default))?.id;
  const inList = !!form.project && listed.some((p) => p.id === form.project);
  // A project made here is the selection in the very render the list first holds it (its id, never its name), so no
  // press can send to the project shown before it while the effect below writes it into the form.
  const made = want === null ? undefined : listed.find((p) => p.id === want);
  const chosen = made ? made.id : home && !picked.project ? home : inList ? form.project : picked.project || startProject ? '' : defaultProjectOf(listed);
  // The default moved to another project while the form was open: the same short hold as for a server, so a press begun on
  // the first one does not send to the second.
  const shownProjectId = useRef('');
  useEffect(() => {
    const before = shownProjectId.current;
    shownProjectId.current = isOpen ? chosen : '';
    if (isOpen && before && chosen && before !== chosen && !picked.project && !made) setMoved({ what: 'project' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, chosen]);
  const projectState = projectsError != null ? 'unread' : projects === undefined ? 'loading' : chosen ? 'ok' : listed.length > 0 ? 'gone' : 'none';
  const project = projectState === 'ok' ? chosen : '';
  // A project made here that the list does not hold yet: Get computer waits for it, so the computer never goes to the
  // project shown before it (the made one is picked as soon as the list has it; a pick by hand, or a read that answered
  // without it, ends the wait).
  const awaiting = want !== null && !made;
  useEffect(() => {
    if (!made) return;
    setWant(null);
    setPicked((x) => ({ ...x, project: true }));
    patch({ project: made.id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [made?.id]);
  // The browser has the window and the dropdowns the owner chose; the terminal keeps its own lists.
  const web = hostEnv().browserPage === true;
  const diff = create.held ? [] : changed(sendForm);
  // The New project form open with a name not yet sent: Get computer waits for it (a held project create was sent, so
  // it holds nothing to lose and blocks nothing).
  const newDraft = newOpen && !projHeld;
  // A typed name and a picked server or project count too (the drawer's own dirty check leaves them out).
  const edited = diff.length > 0 || !!picked.server || !!picked.project || (form.name.trim() !== '' && form.name !== form.suggestion);
  // The computers a copy can start from; the list decides, so a source that left it is no longer picked.
  const copyable = canCopy ? (computers ?? []) : [];
  // Copying needs the right to copy and a computer to copy (one listed, or one already picked).
  const copying = canCopy === true && from === 'copy' && (copyable.length > 0 || src !== null);
  const source = copying && src ? (copyable.find((c) => c.id === src.id) ?? src) : null;
  const pickable = source && !copyable.some((c) => c.id === source.id) ? [...copyable, source] : copyable;
  const stateWords = useComputerStateWords(pickable.map(computerShownState));
  const copy = useCopyForm(source, {
    realmNote,
    startProject,
    serversError, serverError, onServersRetry,
    projects,
    projectsMore,
    projectsError,
    projectsBusy,
    onProjectsRetry,
    servers,
    onClose,
    onDone,
    onCancel: onClose,
    onMade,
  });
  /** The project the copy is filed under, as its form has it now. */
  const copyProject = (projects ?? []).find((x) => x.id === copy.project);
  // What changed inside More options (the colour sits with the name now, so it is not counted there; the one picked
  // at random is no change anywhere).
  const moreChanged = diff.filter((k) => k !== 'color').length;
  const outcome: OutcomeLike | undefined = create.outcome && !create.held
    ? { kind: create.outcome.kind, message: create.outcome.kind === 'failed' && !sharedWords(create.outcome.code) ? messageFor(create.outcome.code, t) : undefined }
    : undefined;
  // A refusal this form has its own sentence for shows it in place of the kit's words; every refusal keeps its Details.
  const ownWords = create.outcome?.kind === 'failed' && (CODES as readonly string[]).includes(create.outcome.code ?? '');

  // Validate the draft before showing the review. Never keep a second copy of its secret values in state.
  const validation = check(sendForm, room);
  const errors: Record<string, string> = validation.ok ? {} : validation.errors;
  if (sshHeld.current && form.ssh === '') errors.ssh = sshError ?? 'ssh_notkey';

  function submit() {
    if (create.held || create.busy || copying || why || !project || !validation.ok || sshHeld.current) return;
    const r = validation;
    // The field shows the key as it is sent (its spaces made plain), so a refused create keeps that one on screen.
    const sentKey = r.body.ssh_public_key;
    if (typeof sentKey === 'string' && sentKey !== form.ssh) patch({ ssh: sentKey });
    // The press is captured now (firstPick.ts): a realm known empty here gets the new computer as its current one once
    // the create is proved, unless the person picked a computer since.
    const made = { project, name: String(r.body.name ?? '') };
    markPress(made);
    // Every computer the list shows now: a read-back proves the create only by a row not among them (data.ts
    // listMadeNew), so neither a computer already under this name nor one renamed into it later proves it. With no
    // list read yet, or a list that may not be the whole list (a full page: data.ts pressBefore), there is none, and
    // no read proves it. The realm it lands in goes with them (pressRealm: 'all' for the base host, and when the page
    // names no realm API domain): a realm's create is proved only by a row of that realm.
    // `before` only from the page's own answer known whole (its own pagination): the list the page joined with later
    // pages, or a list not known whole, gives none.
    const before = pressBefore(computers);
    void create.run({ project, body: r.body, realm: pressRealm(hostRealm), ...(before ? { before } : {}) }).then((x) => {
      if (x.outcome === 'done') {
        // Created, but the key that was sent is not on it (already on another computer): say so, for longer than a
        // plain toast (the computer was made: a warning, never an error).
        const got = x.data as Created | undefined;
        if (keyNotInstalled(r.body, got)) showToast({ tone: 'warn' /* noDetails: the create answered done; the key not being installed is its own fact, not a rejection */, title: t('create.sshNotInstalled'), body: t(web ? 'create.sshNotInstalledBody' : 'create.sshNotInstalledBodyTerm') }, WITHOUT_NOTE_MS);
        // The same for virtual machines that were asked for and are off: where to turn them on. The computer's page has
        // other places in the browser (Settings, Access) than in the terminal (Overview, Connect), so each has its words.
        if (kvmLeftOff(r.body, got)) showToast({ tone: 'warn' /* noDetails: the create answered done; what it lacks is its own fact, not a rejection */, title: t('create.kvmLeftOff'), body: t(web ? 'create.kvmLeftOffBody' : 'create.kvmLeftOffBodyTerm') }, WITHOUT_NOTE_MS);
        onDone();
        if (got?.id) onMade?.(got.id);
        onClose();
        void afterProof(made, t);
        return;
      }
      // A pending answer that core's own read-back then proves applied gets firstPick's turn too (once: the mark is
      // used by the first proof); the drawer's band settles on its own, so nothing closes it here.
      const hold = (x as { hold?: string }).hold;
      if (x.outcome === 'pending' && hold) void sendProved(hold).then((ok) => { if (ok) { onDone(); void afterProof(made, t); } });
    });
  }

  // Check again on a held create: the drawer closes only when the read proved it (create.check() true), and the
  // proved computer then gets firstPick's turn; an unproved check keeps the drawer and its band open.
  async function recheck(): Promise<void> {
    const h = create.held;
    const ok = await create.check();
    onDone();
    if (!ok) return;
    if (h) void afterProof({ project: String(h.project ?? ''), name: String(h.name ?? '') }, t);
    onClose();
  }

  // While the create is in flight every kit field (the realms picker too) is locked: the body was taken at submit,
  // so a later change would show in the form but never be sent. An unknown outcome swaps the form for Held.
  const sending = useMemo(() => ({ locked: create.busy, busy: create.busy, outcome: null }), [create.busy]);
  const noPlace = isOpen && !serversError && !!servers && !room.length && !paidWait && !create.held && !copying && !create.busy;
  const availability = useFreePlanStatus(noPlace);
  // No server at all and an answer (the last one kept through a failed refresh) that says what is next: the way to a
  // server stands in for a form that cannot make anything. A full or waiting server keeps the form, its "no room" reason
  // and Get a new server; a read still running keeps today's form.
  // A first read that failed with no answer at all: the read's failure with Try again and the paid list, but only over
  // an untouched form (an edit stays; a blip never unmounts a form being filled in).
  // That answer is about the free server only. A reserved machine has no row in the list of servers, so the account's
  // setup state is asked too, and first: somebody who has just paid for one is never told to get a server, nor is somebody
  // whose reservations could not be read. That last one is a failed read too: over an edited form it is a line under the
  // server row (`unsure`).
  const setup = useSetupState({ enabled: noPlace && !anyServer });
  const kind = setup.data?.kind;
  const gone = kind === 'expired' || kind === 'reinstalled';
  const pending = kind === 'paidReserved' || (gone && setup.data?.reserved === true);
  const theirs = pending ? 'paidReserved' : gone && setup.data?.reservedUnread === true ? 'reservedUnread' : kind === 'paidSetup' || kind === 'owned' ? kind : null;
  const untouched = !edited && !newDraft;
  // Reservations that could not be read say nothing about what is next, whatever the free server answered.
  const answered = setup.isFetched && (untouched || theirs !== 'reservedUnread') && (availability.status || theirs || (availability.failed && untouched));
  const next = noPlace && availability.active && !anyServer && answered ? ownerStep(availability.status) : null;
  // `empty`, or a reinstalled server beside one that takes a computer: a server is ready although the list does not show
  // it yet, so the form stays.
  // A free server that nobody has claimed yet is none to create on: the claim comes first, whichever API answered.
  const claim = serverStep(setup.data) === 'claim';
  const ready = (kind === 'empty' && !claim) || (kind === 'reinstalled' && reinstalledOffers(setup.data?.room).create);
  const step = ready ? null : claim && noPlace && !anyServer ? 'claim' : next && (theirs ?? next);
  const choose = step !== null;
  const unsure = noPlace && !anyServer && !step && !ready && theirs === 'reservedUnread';
  // The list of servers is read when the drawer opens. What is awaited after that (a replacement, a place in line, a plan
  // being set up, a reserved machine) shows in the setup state first: a return to the window reads that state again and
  // not the list. So each time its answer changes while the list has no server, the list is read once more, and until it
  // answers the form says that the servers load, never that there is none. A free server that became ready in a named realm
  // changes only its room there, so that is a part of the answer.
  const answer = isOpen && !anyServer && kind ? `${kind} ${pending} ${setup.data?.room ?? ''} ${setup.data?.preparing === true}` : undefined;
  const [seen, setSeen] = useState({ answer, reading: false });
  if (seen.answer !== answer) setSeen({ answer, reading: !!answer && !!seen.answer && !seen.answer.startsWith('empty') });
  const readServers = useRef(onServersRetry);
  readServers.current = onServersRetry;
  useEffect(() => {
    if (!seen.reading) return;
    // A read settles a moment before the page hands its answer over (the query client tells the page in a timer of its
    // own), so the end of loading waits for one timer too: the older, empty list never shows in between.
    const end = () => setTimeout(() => setSeen((now) => (now === seen ? { ...now, reading: false } : now)), 0);
    void Promise.resolve(readServers.current?.()).then(end, end);
  }, [seen]);
  const loading = isOpen && !serversError && (servers === undefined || seen.reading);
  const { late, retry: retryServers } = useServersLate(loading, onServersRetry);

  const err = (k: string): string | undefined => (errors[k] ? t(`create.error.${errors[k]}` as never) : undefined);

  const pickProject = {
    label: t('field.project'),
    more: projectsMore,
    value: chosen || undefined,
    onChange: (v: string) => {
      pickGen.current++;
      readSeq.current++;
      setWant(null);
      setPicked((x) => ({ ...x, project: true }));
      patch({ project: v });
    },
  };
  const projectRows = listed.map((p) => {
    const color = computerColor(p);
    return { id: p.id, name: p.name, ...(color ? { color } : {}) };
  });
  const makingProject = newOpen || projHeld || awaiting;
  const projectPicker = web ? (
    <ProjectPick {...pickProject} onKeep={pickProject.onChange} isInvalid={projectState === 'gone'}
      projects={projectRows.map((p) => (computers ? { ...p, computers: computers.filter((c) => c.project_id === p.id).length } : p))}
      {...(makingProject ? {} : { add: { onPress: () => setNewOpen(true) } })} />
  ) : <ProjectPicker {...pickProject} projects={projectRows} />;

  const server = room.find((x) => x.id === form.server);
  const serverIssue = serversError || late ? 'unread' : servers === undefined || seen.reading ? 'loading' : server ? null
    : paidWait ?? (!anyServer ? 'empty' : room.length === 0 ? 'full' : form.server ? 'pick' : 'loading');
  /** The way to a new server, once it is known that none is on its way. */
  const toMarket = out.has.market && (anyServer || (!paidWait && !loading && !setup.isLoading && theirs === null)) ? out.market : undefined;
  const shownProject = listed.find((x) => x.id === project);
  // The browser's window has two steps: name and place, then everything with a usual setting. The first stays in the page, out of
  // view, so what runs in it (a project being made) goes on.
  const second = web && (more || kitAsk) && !copying && !choose && !create.held;
  const firstStep = useRef<HTMLDivElement>(null);
  if (second && !opened) setOpened(true);
  // Beside the menu a place always shows; on a phone the menu is a list and a place shows once it was pressed.
  const at = place ?? (steps ? undefined : 'software');
  // A window made narrow, or a phone turned, keeps the place it shows. Its first measure is no turn: a phone opens on the list.
  const shown = useRef(false);
  useEffect(() => {
    if (!second) return;
    const frame = requestAnimationFrame(() => { shown.current = true; });
    return () => { cancelAnimationFrame(frame); shown.current = false; };
  }, [second]);
  const turn = (now: boolean) => {
    if (now && shown.current) setPlace((p) => p ?? 'software');
    setSteps(now);
  };
  const goBack = () => {
    if (steps && place) { setPlace(undefined); return; }
    setMore(false);
    requestAnimationFrame(() => firstStep.current?.querySelector<HTMLElement>('[data-second-step] button')?.focus());
  };
  const why = createReason(t, {
    serverIssue, moved: moved?.what, projectState, projBusy, newDraft, projHeld, awaiting, errors, expand: (field) => { setPlace(PLACE_OF[field]); setMore(true); },
    first: second ? () => setMore(false) : undefined,
  });
  const places = (show: boolean) => (
    <Places web={web} isOpen={show} place={at} onPlace={setPlace} onSteps={turn} form={form} patch={patch} errors={err}
      server={server} picked={servers?.find((x) => x.id === form.server)} realms={otherRealms} hostName={hostName}
      typeSsh={typeSsh} sshRefusals={sshRefusals} busy={create.busy}
      onKit={(on) => (on ? patch({ hoodyKit: true, devKit: form.devKitTouched ? form.devKit : true }) : setKitAsk(true))} />
  );
  const draftDirty = !create.held && (edited || newDraft);

  return (
    <>
    <Drawer overlayId="computers-create" resizeKey="computers-create"
      {...(projBusy ? {} : { guardParams: ['win'] })}
      isOpen={isOpen}
      onOpenChange={(o) => !o && onClose()}
      // On a phone a place has the window to itself and gives it its name.
      title={t(!second ? 'create.title' : steps && place ? PLACE_TITLE[place] : 'create.mine')}
      sign="computer"
      {...(second ? { onBack: goBack, backLabel: t(steps && place ? 'create.backToPlaces' : 'create.backToFirst') } : {})}
      topNote={second ? 'second' : 'first'}
      why={!second && !choose && !create.held && !copy.isHeld ? t(copying ? 'create.copyStart' : 'create.lead') : undefined}
      safe={web && !second && !choose && !create.held && !copy.isHeld ? t('create.accessHelp') : undefined}
      // No line over a held create: its band is the only thing to read.
      // One column of rows: 640 px (md). The "You get" review is the form's last block, in normal flow (never pinned over the fields).
      size="md"
      // Every edit counts (a typed name, a picked server or project, an open New project form), not only More options.
      // With the way to a server in the form's place there is nothing to discard.
      dirty={!choose && !create.held && (edited || newDraft || (copying && copy.edited))}
      busy={projBusy}
      footer={
        choose ? undefined : create.held ? (
          <Button variant="secondary" onPress={onClose}>{t('gdel.close')}</Button>
        ) : copying ? (
          <FormFooter {...copy.footer} error={copy.error} />
        ) : (
          <FormFooter dirty={draftDirty} requireDirty={false} submitDisabled={!!why || !validation.ok} busy={create.busy} {...(why ? { reason: why, explain: true } : {})} outcome={outcome} error={refusal(create.outcome)} failedDetail={ownWords ? outcome?.message : undefined} onCheck={recheck} submitLabel={t('create.go')} onSubmit={submit} onCancel={onClose} />
        )
      }
    >
      {/* A server that arrived shows in the list of servers, so Refresh reads it too. The setup read brings the free plan's answer along. */}
      {step ? <FreePlanAvailability size="sm" onRefresh={() => { onServersRetry?.(); return setup.refetch(); }} mode={step} />
      : create.held ? (
        <HeldCreate name={String(create.held.name ?? '')} onCheck={recheck} onDismiss={create.dismiss} />
      ) : (
      <FormStateProvider value={sending}>
      <Stack gap={4}>
        {(copyable.length > 0 || copying) && !second ? (
          // What it starts from decides everything under it, so it comes first. Locked while either one is being
          // sent: its body was taken at submit (Make copy's or Get computer's).
          <RadioGroup
            label={t('create.from')}
            variant="cards"
            columns={2}
            options={[
              { value: 'new', label: t('create.fromNew'), icon: 'computer', description: t('create.newSystem') },
              { value: 'copy', label: t('create.fromCopy'), icon: 'copy', picture: ['computer', 'computer'], description: t('create.copyStart') },
            ]}
            value={from}
            onChange={(v) => setFrom(v)}
            isDisabled={create.busy || copy.busy || copy.isHeld || projBusy}
          />
        ) : null}

        {copying ? (
          // A held copy keeps the computer it was made from in view (locked) above its band.
          <>
            <Form layout="bare" busy={copy.busy} onSubmit={copy.submit}>
              <Stack gap={4}>
                {copy.refused}
                <><SettingGroup variant="field">
                  <SettingRow label={t('create.copyFrom')} align="start" data-create-row="source">
                    {/* Every computer that can be copied, in view: its mark and colour, its state and where it runs
                        (its project is searched, and shown on the picture once picked). A long list keeps its height
                        and gets the kit's search. */}
                    {web ? (
                      <ComputerPick
                        label={t('create.copyFrom')}
                        computers={pickable.map((c) => {
                          const at = serverLabel(c);
                          const on = serverOf(c, servers);
                          const size = sizeParts(c);
                          const proj = projectName(projects, c.project_id);
                          return {
                            id: c.id,
                            name: c.name,
                            shown: computerShownState(c),
                            state: stateWord(computerShownState(c)),
                            ...(c.color ? { color: c.color } : {}),
                            ...(at.place ? { place: at.place, city: at.place } : {}),
                            ...(at.cc ? { country: at.cc } : {}),
                            server: serverWordsOf(c, on),
                            cores: size.cores,
                            memoryGb: size.ramGb,
                            ...(on ? { diskGb: on.disk } : {}),
                            ...(proj ? { project: { name: proj } } : {}),
                          };
                        })}
                        value={source?.id}
                        onChange={(id) => setSrc(copyable.find((c) => c.id === id) ?? src)}
                        isDisabled={copy.busy || copy.isHeld}
                      />
                    ) : <PickerPanel
                      label={t('create.copyFrom')}
                      mode="single"
                      items={pickable.map((c) => {
                        const where = serverLabel(c);
                        const proj = projectName(projects, c.project_id);
                        const place = serverWordsOf(c, serverOf(c, servers));
                        return {
                          id: c.id,
                          label: c.name,
                          lead: <MachineMark item={c} />,
                          ...(place ? { note: place } : {}),
                          aside: <StatePill computer={c} columnLabels={stateWords} />,
                          keywords: [where.place, place, proj, stateWord(computerShownState(c))].filter((x): x is string => !!x),
                        };
                      })}
                      value={source ? [source.id] : []}
                      onChange={(ids) => { const id = ids[0]; if (id) setSrc(copyable.find((c) => c.id === id) ?? src); }}
                      isDisabled={copy.busy || copy.isHeld}
                      maxRows={8}
                    />}
                  </SettingRow>
                </SettingGroup></>
                {copy.isHeld || !copy.rows ? null : (
                  <><SettingGroup variant="field" title={t('create.g.copy')}>
                    {copy.rows}
                  </SettingGroup></>
                )}
              </Stack>
            </Form>
            {source && copy.valid && copy.selectedServer && !copy.isHeld ? (
              <Summary copyOf={source.name} name={copy.name} color={computerColor(source) ?? undefined}
                realms={hostReview}
                server={copy.selectedServer} project={copyProject ?? { name: t('copyd.sameProject', { name: source.name }) }} />
            ) : null}
            {copy.held}
          </>
        ) : (
        <>
        <div ref={firstStep} hidden={second}>
        <Stack gap={4}>
        {/* Two by two: what it is called and looks like, then where it runs and which project it is in. */}
        <div className={form2.pairs} style={{ '--dye': normalizeHexColor(form.color) ?? 'transparent' } as CSSProperties}>
          <SettingGroup variant="field" label={t('field.name')} className={form2.wholeRow ?? ''}>
            <SettingRow label={t('field.name')} info={t('create.suggestedName')} data-create-row="name"
              {...(web ? { labelAction: <LabelAction icon="reload" isDisabled={create.busy} onPress={() => { const n = suggestName(); patch({ name: n, suggestion: n }); }}>{t('create.another')}</LabelAction> } : {})}>
              {(ids) => (
                <TextField
                  aria-label={t('field.name')}
                  aria-describedby={ids.helpId}
                  placeholder={form.suggestion}
                  value={form.name}
                  onChange={(v) => patch({ name: v })}
                  errorMessage={err('name')}
                  // The colour stands in the name's own row, as it does wherever the computer is named.
                  prefix={web ? (
                    <Popover label={t('create.color')} title={t('create.color')} width="lg" trigger={<IconButton icon="computer" size="sm" variant="ghost" label={t('create.color')} className={form2.dye ?? ''} isDisabled={create.busy} />}>
                      <Stack gap={3}>
                        <RowNote>{t('create.colorTip')}</RowNote>
                        <ColorPicker label={t('create.color')} labelHidden presets={COLORS} value={form.color} onChange={(v) => patch({ color: v })} errorMessage={err('color')} />
                      </Stack>
                    </Popover>
                  ) : undefined}
                  suffix={web ? undefined :
                    <IconButton
                      icon="reload"
                      size="sm"
                      variant="ghost"
                      label={t('create.another')}
                      isDisabled={create.busy}
                      onPress={() => {
                        if (create.busy) return;
                        const n = suggestName();
                        patch({ name: n, suggestion: n });
                      }}
                    />
                  }
                />
              )}
            </SettingRow>
          </SettingGroup>
          {/* A typed colour that does not read is said in the window itself, where the send looks for it. */}
          {web && !err('color') ? null : (
            <SettingGroup variant="field" label={t('create.color')} className={form2.wholeRow ?? ''}>
              <SettingRow label={t('create.color')} info={t('create.colorTip')} data-create-row="color">
                <ColorPicker label={t('create.color')} labelHidden presets={COLORS} value={form.color} onChange={(v) => patch({ color: v })} errorMessage={err('color')} />
              </SettingRow>
            </SettingGroup>
          )}
          <SettingGroup variant="field" label={t('create.where')}>
            {/* Where it runs: every server with its size and the room it has left; the full ones say why. */}
            <SettingRow label={t('create.where')} {...(anyServer && !serversError ? { info: t(server && serverCpuKind(server) === 'dedicated' ? 'create.dedicatedHelp' : 'create.serverHelp') } : {})} align="start" data-create-row="server"
              {...(web && toMarket && serverIssue === null ? { labelAction: <LabelAction icon="plus" isDisabled={create.busy} onPress={toMarket}>{t('create.newServer')}</LabelAction> } : {})}>
              <Stack gap={2}>
                {/* With no server in the list, a new one is offered only once it is known that none is on its way: not while
                    the servers or the account's setup state are read, nor beside one that is awaited or may be. */}
                <Where
                  servers={seen.reading ? undefined : servers}
                  issue={serverIssue}
                  error={serverError}
                  retry={retryServers}
                  anyServer={anyServer}
                  paused={paused}
                  value={server?.id ?? ''}
                  onChange={(v) => {
                    setPicked((x) => ({ ...x, server: true }));
                    patch({ server: v });
                  }}
                  computers={counted}
                  inRealm={inRealm}
                  onMarket={toMarket}
                  upgrade={roomUp}
                />
                {unsure ? <FreePlanAvailability compact onRefresh={() => { onServersRetry?.(); return setup.refetch(); }} mode="reservedUnread" /> : null}
              </Stack>
            </SettingRow>
          </SettingGroup>
          <SettingGroup variant="field" label={t('field.project')} className={makingProject ? form2.wholeRow ?? '' : ''}>
            {/* The project is always shown, also when there is only one. With none nothing can be sent: the row says how
                to get one (a token session pinned to its realm can't switch realms: its words leave All realms out).
                A project is made right in this row, whatever the list holds (even unread or loading: a project being
                sent stays in the row until its answer); the form stays as typed. The realm the create lands in is
                always added by its API host, so it is a fact on the row's last, quiet line: never a choice, never sent. */}
            <SettingRow label={t(hostRealm !== undefined ? 'create.projectRealm' : 'field.project')} {...(projectState === 'ok' && !newOpen ? { info: <ProjectHelp /> } : {})} align="start" data-create-row="project"
              {...(web && listed.length > 0 && !makingProject ? { labelAction: <LabelAction icon="plus" isDisabled={create.busy} onPress={() => setNewOpen(true)}>{t('proj.new')}</LabelAction> } : {})}>
              <Stack gap={2}>
                {listed.length === 0 ? null : (
                  // The kit's field around the picker carries the error line; the row already shows the name.
                  <PickerField label={t('field.project')} showLabel={false} {...(projectState === 'gone' ? { errorMessage: t('create.error.projectGone') } : {})}>
                    {projectPicker}
                  </PickerField>
                )}
                <ProjectAction state={projectState} error={projectsError} onRetry={retryProjects} inRealm={hostRealm !== undefined}
                  inList={web && listed.length > 0} pinned={pinned !== null} open={makingProject} onNew={() => setNewOpen(true)} />
                <NewProject projects={projects} inRealm={hostRealm !== undefined} open={newOpen} onOpenChange={setNewOpen} pickGen={() => pickGen.current} onWant={wantMade} onSelect={selectMade} onBusy={setProjBusy} onHeld={setProjHeld} />
                {realmNote}
              </Stack>
            </SettingRow>
          </SettingGroup>
        </div>
        {web ? <ComesWith kit={form.hoodyKit} dev={form.devKit} ai={form.ai} changed={moreChanged} isDisabled={create.busy} onChange={() => setMore(true)} /> : null}
        </Stack>
        </div>

        {/* In a terminal the places stand in a fold under the form; the browser gives them the window (below). */}
        {web ? null : (
          <Disclosure title={t('create.more')} description={moreChanged ? t('create.changed', { count: moreChanged }) : t('create.optionsHelp')} isExpanded={more || kitAsk} onExpandedChange={setMore}>
            {places(true)}
          </Disclosure>
        )}
        {!second && !why && validation.ok && server && shownProject ? (
          <Summary name={validation.name} color={form.color} server={server} project={shownProject}
            realms={[
              ...hostReview,
              ...otherRealms.filter((r) => form.realms.includes(r.id)).map((r) => ({ name: r.name, color: r.color })),
            ]}
            kit={form.hoodyKit} dev={form.devKit} ai={form.ai} />
        ) : null}
        </>
        )}
      </Stack>
      {/* Once opened it stays, out of view, so a key made there is not lost by going back. */}
      {web && opened && !copying ? places(second) : null}
      <ConfirmDialog sign="computer" overlayId="computers-create-kit-off"
        isOpen={kitAsk && !copying && form.hoodyKit && !create.busy}
        onOpenChange={(o) => !o && setKitAsk(false)}
        title={t('create.kitOffTitle')}
        body={t('create.withoutKit')}
        confirmIcon="x"
        confirmLabel={t('create.kitOffGo')}
        tone="danger"
        onConfirm={() => {
          setMore(true);
          setKitAsk(false);
          patch({ hoodyKit: false, devKit: form.devKitTouched ? form.devKit : false });
        }}
      />
      </FormStateProvider>
      )}
    </Drawer>
    <Beside panel={copy.panel} />
    </>
  );
}

const HEX24 = /^[0-9a-f]{24}$/;

/** core's name for a realm with no alias in the page's list: its alias, else its short id. */
function labelText(id: string): string {
  const n = realmLabel(id);
  return 'text' in n ? n.text : id;
}

/** How long a "created without its SSH key" or "without virtual machines" toast stays (a plain one closes after 4 s). */
const WITHOUT_NOTE_MS = 20000;

function messageFor(code: string | undefined, t: (k: never, v?: never) => string): string | undefined {
  const known = (CODES as readonly string[]).includes(code ?? '');
  return known ? (t as unknown as (k: string) => string)(`create.refused.${code}`) : (t as unknown as (k: string) => string)('create.refused.other');
}
