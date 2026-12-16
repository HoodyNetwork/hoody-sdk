// Get a computer. Top to bottom: what it starts from (a new one or a copy of one of yours), the picture of what you
// get (the computer as it will stand in your list, its size, what comes with it; the one thing missing and the way
// out, when something is), then "Make it yours" (name and colour, where it runs, project and realm) and "More options"
// for everything else. It is one press: every choice is filled in. Every choice is a row of a titled group. A copy is Copy's own form
// (useCopyForm), drawn here with its Make copy. The system is fixed (Debian 13, shown, never sent). A field is sent
// only when changed from the API's default. Environment values are secrets: they are never logged or stored, a refusal
// never shows the server's text, and the form is dropped when the drawer closes. One create at a time; a create whose
// answer was lost is "may have gone through".
import { isRealmLimit, realmLabel, sendProved, suggestName, useRealms as useCoreRealms } from '@core';
import { FormStateProvider } from '@kit/forms/lock';
import { useWipeOn } from '@kit/forms/Secret';
import { usePageLink, useShortScreen, Band, Button, ColorPicker, ConfirmDialog, Disclosure, Drawer, ErrorState, FormFooter, IconButton, PickerField, PickerPanel, ProjectPicker, RadioGroup, randomPresetColor, Row, SettingGroup, SettingRow, SettingSwitch, showToast, Stack, TextField, Why, useCanUpgrade, useStrings, type OutcomeLike, Form, PRESET_COLORS, DOCKED_SCROLLS, useMedia, Widget } from '@kit';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_FORM, type CreateForm, changed, check, keyNotInstalled, kvmShared, nameOf } from '../create-logic';
import { SSH_KEY_TEXT_MAX, checkSshKey, isBlankSshKeyText, secretLike } from '../ssh-logic';
import { pressBefore, pressRealm, useCreate, useHostRealm } from '../data';
import { afterProof, markPress } from '../firstPick';
import { pageFaq } from '../faq';
import { bucket, computerColor, offered, paidWaitIn, projectName, serverLabel, type PaidWait } from '../logic';
import strings from '../strings.en.json';
import type { Computer, Project, Realm, Server } from '../types';
import { RealmDot } from './Bits';
import { missingWords, nextStep, paidShortWords, Summary, type Missing } from './create/Summary';
import { Where } from './create/Where';
import s from './parts.module.css';
import { useCopyForm } from './Drawers';
import { EnvEditor } from './EnvEditor';
import layout from './EnvInputs.module.css';
import { Held } from './Held';
import { HoodyAiHelp } from './HoodyAiHelp';
import { MachineMark } from './MachineMark';
import { NewProject } from './NewProject';
import { SshKeyHelp } from './SshKeyHelp';
import { createUpgrade } from './upgrade';
import { useOut } from './useOut';
import { refusal, useRunner } from './runner';

/** How long after the default server moved by itself a Get computer press sends nothing (a press begun before it). */
const MOVED_HOLD_MS = 1_500;
/** The swatches offered: the palette's first eight, which fit one line beside the hex field. Any other colour is typed. */
const COLORS = PRESET_COLORS.slice(0, 8);
/** A waiting paid server's reason (logic PAID_WAIT) as the plate's missing thing. */
const PAID_MISSING: Record<PaidWait, Missing> = { settingUp: 'paidSettingUp', busy: 'paidBusy', stuck: 'paidStuck', ended: 'paidEnded', held: 'paidHeld', pastDue: 'paidPastDue' };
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
  computers,
  canCopy,
  startFrom,
  projectsError,
  projectsBusy,
  onProjectsRetry,
  onNewProject,
}: {
  isOpen: boolean;
  servers: Server[] | undefined;
  serversError: boolean;
  projects: Project[] | undefined;
  realms: Realm[] | undefined;
  onClose: () => void;
  onDone: () => void;
  /** The person's computers: room counts on dedicated servers, and the Copy from list. */
  computers?: readonly Computer[];
  /** This login may copy computers: the form offers "A copy of one of yours". */
  canCopy?: boolean;
  /** Opens already copying this computer (back from New project, which the copy opened). */
  startFrom?: Computer;
  /** The projects list's read error, when it could not be read (nothing can be sent until it is). */
  projectsError?: unknown;
  /** The projects list is being read again (a copy waits for it before it trusts the project). */
  projectsBusy?: boolean;
  /** Reads the projects list again (joining a read in flight); resolves with that read's result (TanStack's refetch),
   *  which tells a project made here from a list read that answered without it. */
  onProjectsRetry?: () => unknown;
  /** A copy's New project (this realm's), with the computer being copied: the drawer reads the list again when it
   *  comes back. A new computer's project is made inside this drawer (NewProject). */
  onNewProject?: (from?: Computer) => void;
}) {
  const t = useStrings(strings);
  const { byId } = pageFaq(t);
  const out = useOut();
  const { selected, pinned } = useCoreRealms();
  const inRealm = HEX24.test(selected);
  // The realm the create lands in (data.ts useHostRealm: a token session's pinned realm, else the realm shown; undefined
  // is the base host). That host always adds its realm to the new computer, so it is shown checked and locked, and
  // never sent. It needs no realm list: the name falls back to core's label (alias, else short id) while the list is
  // not in.
  const hostRealm = useHostRealm();
  const hostName = hostRealm === undefined ? '' : (realms?.find((r) => r.id === hostRealm)?.name ?? labelText(hostRealm));
  const otherRealms = (realms ?? []).filter((r) => r.id !== hostRealm);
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
  const [newOpen, setNewOpen] = useState(false);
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
  // Where the computer starts from: a new one (this form), or a copy of `src` (Copy's form, drawn here). The new
  // form keeps its values while a copy is shown, so going back loses nothing.
  const [from, setFrom] = useState<'new' | 'copy'>('new');
  // The computer picked to copy, kept as picked: a list read again without it (deleted elsewhere, or the list
  // emptied) never drops a copy being sent or held. The fresh row replaces it while the list has it.
  const [src, setSrc] = useState<Computer | null>(null);
  // Turning the Hoody kit off asks first: the computer is made without it and it can't be added later.
  const [kitAsk, setKitAsk] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const room = useMemo(() => offered(servers), [servers]);
  const roomiest = room[0];
  // Any server in use at all (full ones count): with none the words say so, never "no room left".
  const anyServer = (servers ?? []).some((x) => x.status === 'active' || !x.status);
  const roomUp = createUpgrade(servers, room.length);
  // No server offered, but a paid server the account has takes none yet: why, in place of "no server" and of "no
  // room" (a full free server beside it must not hide the reason the paid one, which may have room, is not offered).
  const paidWait = room.length ? null : paidWaitIn(servers);
  // No full server would get a place back from a deleted computer (each one in use is paused, max 0, or not known to be
  // full) while one is paused: the plate never says to delete one.
  const inUse = (servers ?? []).filter((x) => x.status === 'active' || !x.status);
  const paused = anyServer && inUse.some((x) => !!x.cap && x.cap.max <= 0) && !inUse.some((x) => !!x.cap && x.cap.max > 0 && x.cap.used >= x.cap.max);
  // When the default last moved to another server by itself: a Get computer press that ends just after it sends nothing
  // (the person pressed with the old server shown); the plate names the new one and the next press sends.
  const movedAt = useRef(0);
  // The Server row's "Get more room" shows only to a session that may take a plan step (the kit link's own rule).
  const canBuy = useCanUpgrade('plan');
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
      setErrors((e) => ({ ...e, ssh: 'ssh_notkey' }));
      sshHeld.current = true;
      return;
    }
    // A private key pasted by mistake is refused at once: it never stays in the field until the form is sent.
    if (secretLike(v, sshRefusals > 0)) {
      patch({ ssh: '' });
      setErrors((e) => ({ ...e, ssh: 'ssh_private' }));
      setSshRefusals((n) => n + 1);
      sshHeld.current = true;
      return;
    }
    const wasHeld = sshHeld.current;
    sshHeld.current = false;
    patch({ ssh: v });
    setErrors((e) => {
      if (e.ssh !== 'ssh_private' && !(wasHeld && e.ssh === 'ssh_notkey')) return e;
      const { ssh: _gone, ...rest } = e;
      return rest;
    });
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
      setNewOpen(false);
      setMore(false);
      setFrom('new');
      setSrc(null);
      setKitAsk(false);
      setErrors({});
      create.reset();
      return;
    }
    const first = suggestName();
    // One of the swatches the Colour row shows (COLORS: the palette's first ones, so they fit one line).
    const color = randomPresetColor(() => (Math.random() * COLORS.length) / PRESET_COLORS.length);
    setForm((f) => ({ ...f, name: first, suggestion: first, color, colorStart: color, project: f.project || defaultProjectOf(projects ?? []) }));
    if (startFrom && canCopy) {
      setFrom('copy');
      setSrc(startFrom);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);
  // The default follows the list (a paid server read after the drawer opened becomes it) until the person picks a
  // server in Where it runs: a server they pressed is never swapped, even the one already shown (a press on it keeps it).
  useEffect(() => {
    if (isOpen && roomiest && (!form.server || (!picked.server && form.server !== roomiest.id))) {
      if (form.server) movedAt.current = Date.now();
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
  // An untouched default follows the list (the account's default project when listed, else the first); a project
  // the person picked that the list lost waits for a new pick ('gone'), never another project in its place.
  const inList = !!form.project && listed.some((p) => p.id === form.project);
  // A project made here is the selection in the very render the list first holds it (its id, never its name), so no
  // press can send to the project shown before it while the effect below writes it into the form.
  const made = want === null ? undefined : listed.find((p) => p.id === want);
  const chosen = made ? made.id : inList ? form.project : picked.project ? '' : defaultProjectOf(listed);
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
  const copy = useCopyForm(source, {
    projects,
    projectsError,
    projectsBusy,
    onProjectsRetry,
    servers,
    onClose,
    onDone,
    onCancel: onClose,
    alsoLost: edited,
    ...(source ? { newProjectAskBody: t('create.copyNewProjectAskBody', { name: source.name }) } : {}),
    ...(onNewProject ? { onNewProject: () => onNewProject(source ?? undefined) } : {}),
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

  function submit() {
    if (create.held || copying || projBusy || newDraft || awaiting) return;
    if (Date.now() - movedAt.current < MOVED_HOLD_MS) return;
    // A refused text left the field empty: its words stay and nothing is sent until the field changes.
    if (sshHeld.current && form.ssh === '') {
      setErrors((e) => ({ ...e, ssh: e.ssh ?? 'ssh_notkey' }));
      setMore(true);
      return;
    }
    const r = check(sendForm, room);
    if (!project) return;
    if (!r.ok) {
      setErrors(r.errors);
      // A refused private key does not stay in the field.
      if (r.errors.ssh === 'ssh_private') {
        patch({ ssh: '' });
        sshHeld.current = true;
      }
      if (Object.keys(r.errors).some((k) => k !== 'name' && k !== 'server')) setMore(true);
      return;
    }
    setErrors({});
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
        if (keyNotInstalled(r.body, x.data)) showToast({ tone: 'warn' /* noDetails: the create answered done; the key not being installed is its own fact, not a rejection */, title: t('create.sshNotInstalled'), body: t('create.sshNotInstalledBody') }, SSH_NOTE_MS);
        onDone();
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

  const err = (k: string): string | undefined => (errors[k] ? t(`create.error.${errors[k]}` as never) : undefined);

  const projectPicker = (
    <ProjectPicker
      label={t('field.project')}
      projects={listed.map((p) => ({ id: p.id, name: p.name, color: computerColor(p) ?? undefined }))}
      value={chosen || undefined}
      onChange={(v) => {
        pickGen.current++;
        readSeq.current++;
        setWant(null);
        setPicked((x) => ({ ...x, project: true }));
        patch({ project: v });
      }}
    />
  );

  // What the plate says is missing, first thing first; null when Get computer can send.
  const serverOk = room.some((x) => x.id === form.server);
  const missing: Missing | null = serversError ? 'serversUnread'
    : servers === undefined ? 'loading'
    : projectState === 'unread' ? 'projectsUnread'
    : projectState === 'loading' ? 'loading'
    : !serverOk ? (paidWait ? PAID_MISSING[paidWait] : !anyServer ? 'noServer' : room.length === 0 ? 'room' : 'server')
    : projectState === 'none' ? 'project'
    : projectState === 'gone' ? 'projectGone'
    : null;
  const server = (servers ?? []).find((x) => x.id === form.server);
  // The project the picture names: the one the create goes under now.
  const shownProject = project ? listed.find((x) => x.id === project) : undefined;
  // Where the plate scrolls with the form (a phone, a short window) it is out of view: the footer names what is missing
  // beside the off button. Elsewhere the plate sits right above the footer and says it.
  const plateScrolls = useMedia(DOCKED_SCROLLS);
  const billingPage = usePageLink('billing');
  // A held or sending create has its own words (the held band, the busy button): no draft reason beside them.
  const scrolledWords = plateScrolls && !copying && !create.held && !create.busy ? missingWords(t, missing) : undefined;
  // A paid server that waits is fixed outside this form (in Billing, or by waiting), so where the plate is out of view
  // the footer says that too, as the plate does (a payment due links to Billing). The other missing things are rows of
  // this form. A screen that always scrolls the plate (the terminal's one-line footer) keeps the words alone.
  const paidMissing = missing === 'paidSettingUp' || missing === 'paidBusy' || missing === 'paidStuck' || missing === 'paidEnded' || missing === 'paidHeld' || missing === 'paidPastDue';
  const scrolledFix = scrolledWords && paidMissing && DOCKED_SCROLLS !== 'all' ? nextStep(t, missing, { billing: billingPage }) : undefined;
  // A footer that is always there under the plate (the terminal's) does not repeat the plate's reason: with room to
  // spare the plate gives the reason and the footer what to do about it. On a short screen the plate is scrolled out
  // of view, so for a paid server that waits the footer carries the reason in short and the next step, and the plate
  // leaves both out: said once at every size. Only while the footer really shows this line (not a held create, a
  // project being made or an open New project form, which have their own words there). With no next step to give,
  // the footer keeps the reason and the plate stays whole.
  const shortScreen = useShortScreen();
  const footerDraft = !create.held && !projBusy && !newDraft && !awaiting;
  const footerStep = scrolledWords && DOCKED_SCROLLS === 'all' && footerDraft ? nextStep(t, missing, { canGrow: roomUp.available !== 'none' && canBuy, canRent: out.has.market && !paidWait, paused, billing: billingPage }) : undefined;
  const footerSays: 'step' | 'all' | undefined = !footerStep ? undefined : !shortScreen ? 'step' : paidMissing ? 'all' : undefined;
  const scrolledWhy = scrolledFix ? <>{scrolledWords} {scrolledFix}</>
    // One line of words (the terminal draws a link as a box of its own, never inside a sentence): the page is named.
    : footerSays === 'all' ? paidShortWords(t, missing)
    : footerSays === 'step' ? footerStep
    : scrolledWords;
  // Why Get computer is off, first thing first; each one is also the off button's description (explain). A held create
  // says nothing: its band is the way on, and the draft it was sent from is no unsaved change.
  const why = create.held ? undefined
    : projBusy ? t('create.projectMaking')
    : newDraft ? t('create.newProjectOpen')
    : awaiting ? (projectState === 'unread' ? missingWords(t, 'projectsUnread') : t('create.projectsLoading'))
    : scrolledWhy;
  const draftDirty = !create.held && (edited || newDraft);

  return (
    <Drawer overlayId="computers-create" resizeKey="computers-create"
      isOpen={isOpen}
      onOpenChange={(o) => !o && onClose()}
      title={t('create.title')}
      // No line over a held create: its band is the only thing to read.
      subtitle={create.held ? undefined : copying ? t('create.ledeCopy') : missing === null ? t('create.lede') : missing === 'loading' ? undefined : t('create.ledeMissing')}
      // One column of rows: 640 px (md). The "You get" summary is the form's closing section, docked on the footer.
      size="md"
      // Every edit counts (a typed name, a picked server or project, an open New project form), not only More options.
      dirty={!create.held && (edited || newDraft || (copying && copy.edited))}
      busy={projBusy}
      footer={
        create.held ? (
          <Row justify="end">
            <Button variant="secondary" onPress={onClose}>{t('gdel.close')}</Button>
          </Row>
        ) : copying ? (
          copy.footer
        ) : (
          <FormFooter dirty={draftDirty} requireDirty={false} submitDisabled={missing !== null || projBusy || newDraft || awaiting} busy={create.busy} {...(why ? { reason: why, explain: true } : {})} outcome={outcome} error={refusal(create.outcome)} failedDetail={ownWords ? outcome?.message : undefined} onCheck={recheck} submitLabel={t('create.go')} onSubmit={submit} onCancel={onClose} />
        )
      }
    >
      {create.held ? (
        <Held layout="state" kind="create" name={String(create.held.name ?? '')} onCheck={recheck} onDismiss={create.dismiss} />
      ) : (
      <FormStateProvider value={sending}>
      <Stack gap={4}>
        {copyable.length > 0 || copying ? (
          // What it starts from decides everything under it, so it comes first. Locked while either one is being
          // sent: its body was taken at submit (Make copy's or Get computer's).
          <RadioGroup
            aria-label={t('create.from')}
            variant="cards"
            columns={2}
            options={[
              { value: 'new', label: t('create.fromNew'), description: t('create.fromNewHelp') },
              { value: 'copy', label: t('create.fromCopy'), description: t('create.fromCopyHelp') },
            ]}
            value={from}
            onChange={(v) => setFrom(v)}
            isDisabled={create.busy || copy.busy || copy.isHeld || projBusy}
          />
        ) : null}

        {copying ? (
          // The computer to copy first (every one in view, so picking moves nothing above it), then the picture of
          // the copy, then the copy's own fields (its name, server and project) as rows of one group, and its Make copy
          // in the footer. The kit Form locks them while the copy is sent, and Enter sends the same guarded copy. A held
          // copy keeps the computer it was made from in view (locked) above its band.
          <>
            <Form layout="bare" busy={copy.busy} onSubmit={copy.submit}>
              <Stack gap={4}>
                <><SettingGroup variant="field">
                  <SettingRow label={t('create.copyFrom')} align="start">
                    {/* Every computer that can be copied, in view: its mark and colour, its state and where it runs
                        (its project is searched, and shown on the picture once picked). A long list keeps its height
                        and gets the kit's search. */}
                    <PickerPanel
                      label={t('create.copyFrom')}
                      mode="single"
                      items={pickable.map((c) => {
                        const where = serverLabel(c);
                        const proj = projectName(projects, c.project_id);
                        const place = where.place || where.name;
                        return {
                          id: c.id,
                          label: c.name,
                          lead: <MachineMark item={c} />,
                          note: t(`state.${bucket(c.status)}`),
                          ...(place ? { figures: [place] } : {}),
                          keywords: [where.place, where.name, proj].filter((x): x is string => !!x),
                        };
                      })}
                      value={source ? [source.id] : []}
                      onChange={(ids) => { const id = ids[0]; if (id) setSrc(copyable.find((c) => c.id === id) ?? src); }}
                      isDisabled={copy.busy || copy.isHeld}
                      maxRows={8}
                    />
                  </SettingRow>
                </SettingGroup></>
                {copy.isHeld ? null : <Summary copyOf={source?.name ?? ''} name={copy.name} color={source ? (computerColor(source) ?? undefined) : undefined} server={(servers ?? []).find((x) => x.id === copy.server)} project={copyProject ? { name: copyProject.name, color: computerColor(copyProject) ?? undefined } : undefined} realm={hostRealm === undefined ? undefined : { name: hostName, color: realms?.find((r) => r.id === hostRealm)?.color }} />}
                {copy.isHeld || !copy.rows ? null : (
                  <><SettingGroup variant="field" title={t('create.g.copy')}>
                    {copy.rows}
                  </SettingGroup></>
                )}
              </Stack>
            </Form>
            {copy.held}
          </>
        ) : (
        <>
        {/* What you get, first: the picture of the computer, following every choice under it. */}
        <Summary
          missing={missing}
          server={server}
          name={nameOf(form).name}
          color={form.color}
          project={shownProject ? { name: shownProject.name, color: computerColor(shownProject) ?? undefined } : undefined}
          realm={hostRealm === undefined ? undefined : { name: hostName, color: realms?.find((r) => r.id === hostRealm)?.color }}
          kit={form.hoodyKit}
          dev={form.devKit}
          ai={form.ai}
          autostart={form.autostart}
          canGrow={roomUp.available !== 'none' && canBuy}
          canRent={out.has.market && !paidWait}
          paused={paused}
          {...(footerSays ? { said: footerSays } : {})}
        />
        <><SettingGroup variant="field" title={t('create.g.computer')}>
        {/* The name and the colour together: both are suggested, both show on the picture above as they change. */}
        <SettingRow label={t('create.nameColor')} help={t('create.nameHelp')} align="start">
          {(ids) => (
            <Stack gap={3}>
            <TextField
              aria-label={t('field.name')}
              aria-describedby={ids.helpId}
              value={form.name}
              onChange={(v) => patch({ name: v })}
              errorMessage={err('name')}
              suffix={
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
            <ColorPicker label={t('create.color')} labelHidden presets={COLORS} value={form.color} onChange={(v) => patch({ color: v })} errorMessage={err('color')} />
            </Stack>
          )}
        </SettingRow>
          {/* Where it runs: every server in view with its size and the room it has left; the full ones say why. */}
          <SettingRow label={t('create.where')} {...(servers === undefined || anyServer ? { help: t('create.serverHelp') } : {})} align="start" data-create-row="server">
            <Where
              servers={servers}
              serversError={serversError}
              value={serverOk ? form.server : ''}
              onChange={(v) => {
                setPicked((x) => ({ ...x, server: true }));
                patch({ server: v });
              }}
              computers={computers}
              inRealm={inRealm}
              onMarket={out.has.market && (anyServer || !paidWait) ? out.market : undefined}
              upgrade={roomUp}
              emptyWords={serversError || servers === undefined || room.length ? undefined : paidWait ? t('create.paidWait') : anyServer ? t('field.noRoom') : t('create.noServers')}
              errorMessage={err('server')}
            />
          </SettingRow>

          {/* The project is always shown, also when there is only one. With none nothing can be sent: the row says how
              to get one (a token session pinned to its realm can't switch realms: its words leave All realms out).
              A project is made right in this row, whatever the list holds (even unread or loading: a project being
              sent stays in the row until its answer); the form stays as typed. The realm the create lands in is
              always added by its API host, so it is a fact on the row's last, quiet line: never a choice, never sent. */}
          <SettingRow label={t(hostRealm !== undefined ? 'create.projectRealm' : 'field.project')} help={t('create.projectHelp')} align="start" data-create-row="project">
            <Stack gap={2}>
              {listed.length === 0 ? null : (
                // The kit's field around the picker carries the error line; the row already shows the name.
                <PickerField label={t('field.project')} showLabel={false} {...(projectState === 'gone' ? { errorMessage: t('create.error.projectGone') } : {})}>
                  {projectPicker}
                </PickerField>
              )}
              {projectState === 'none' ? (
                <Band
                  tone="warn"
                  size="table"
                  /* noDetails: an empty projects list is what the realm holds, not a rejection; no error to show */
                >
                  {t(hostRealm === undefined ? 'create.error.noProjectAny' : pinned !== null ? 'create.error.noProjectPinned' : 'create.error.noProject')}
                </Band>
              ) : projectState === 'unread' ? (
                // A data state keeps its own Widget now that the groups around it are flat.
                <Widget size="l" fit><ErrorState size="compact" error={projectsError} title={t('create.projectsFail')} onRetry={retryProjects} /></Widget>
              ) : projectState === 'loading' ? (
                <Band size="table" /* noDetails: a hint while the projects list loads; nothing to retry or check yet */>{t('create.projectsLoading')}</Band>
              ) : null}
              {newOpen || projHeld ? null : (
                <Row>
                  <Button size="sm" variant="ghost" icon="plus" onPress={() => setNewOpen(true)}>{hostRealm !== undefined ? t('create.newProject') : t('proj.new')}</Button>
                </Row>
              )}
              <NewProject projects={projects} inRealm={hostRealm !== undefined} open={newOpen} onOpenChange={setNewOpen} pickGen={() => pickGen.current} onWant={wantMade} onSelect={selectMade} onBusy={setProjBusy} onHeld={setProjHeld} />
              {hostRealm !== undefined ? (
                <p className={`${s.help} ${s.row}`} data-create-row="realm">
                  <RealmDot color={realms?.find((r) => r.id === hostRealm)?.color} />
                  <span>{t('create.realm')}: <strong>{hostName}</strong> · {t('create.realmHost')}</span>
                </p>
              ) : null}
            </Stack>
          </SettingRow>
        </SettingGroup></>

        <Disclosure title={t('create.more')} description={moreChanged ? t('create.changed', { count: moreChanged }) : t('create.moreWhat')} isExpanded={more} onExpandedChange={setMore}>
          <Stack gap={4}>
            <><SettingGroup variant="field" title={t('create.g.software')}>
              {/* What each one installs is the row's own help, read as the switch's description: an info button's
                  hover tooltip never opens on a phone's tap. */}
              <SettingSwitch label={t('create.hoodyKit')} help={t('create.hoodyKitHelp')} isSelected={form.hoodyKit} onChange={(v) => (v ? patch({ hoodyKit: true, devKit: form.devKitTouched ? form.devKit : true }) : setKitAsk(true))} />
              <SettingSwitch label={t('create.devKit')} help={t('create.devKitHelp')} isSelected={form.devKit} onChange={(v) => patch({ devKit: v, devKitTouched: true })} />
              {/* The `?` opens how programs use Hoody AI (a popover, a sheet on a phone): the row's help stays one line. */}
              <SettingSwitch label={t('create.ai')} help={t('create.aiHelp')} info={<HoodyAiHelp />} isSelected={form.ai} onChange={(v) => patch({ ai: v })} />
            </SettingGroup></>

            <><SettingGroup variant="field" title={t('create.g.machine')}>
              <SettingSwitch label={t('create.autostart')} help={t('create.autostartHelp')} isSelected={form.autostart} onChange={(v) => patch({ autostart: v })} />
              <SettingSwitch label={t('create.ramdisk')} help={t('create.ramdiskHelp')} isSelected={form.ramdisk} onChange={(v) => patch({ ramdisk: v })} />
              {/* KVM needs a bare-metal server: on shared hardware (a free slice, a paid plan's server) it cannot be turned on,
                  and says why. Already on (picked before the server), it can still be turned off. */}
              <SettingSwitch label={t('create.kvm')} help={err('kvm') ?? (kvmShared(servers?.find((x) => x.id === form.server)) ? t('create.error.kvmShared') : t('create.kvmHelp'))} isSelected={form.kvm} isDisabled={!form.kvm && kvmShared(servers?.find((x) => x.id === form.server))} onChange={(v) => patch({ kvm: v })} />
            </SettingGroup></>

            <><SettingGroup variant="field" title={t('create.g.access')}>
              {/* A public key is one line, so the field is one line: the row stays as low as its neighbours. */}
              <SettingRow label={t('create.ssh')} help={t('create.sshHelp')} align="start">
                <Stack gap={2}>
                  {/* The key is optional: Hoody Terminal opens in the browser without one. That terminal comes with the Hoody kit, so
                      with the kit off the line is left out (no help line promises a browser terminal without it). */}
                  <TextField key={sshRefusals} focusOnError={sshRefusals > 0} aria-label={t('create.ssh')} multiline rows={3} mono value={form.ssh} onChange={typeSsh} errorMessage={err('ssh')} spellCheck="false" autoComplete="off" {...(form.hoodyKit ? { description: t('create.sshOptional') } : {})} />
                  {/* No address yet: SshKeyHelp says the Connect tab shows it once the computer exists. A key made in the
                      browser is named for the computer; "Use this key" puts its public line in the field above and folds
                      the help. While sending, no "Use this key" (the kit helper has no lock of its own): it would change
                      a field the body already holds. */}
                  <SshKeyHelp computer={form.name} {...(create.busy ? {} : { onKey: (k: string) => { typeSsh(k); return true; } })} />
                </Stack>
              </SettingRow>
              {/* The host realm is always added and shown above as a fact, so it never enters this list or `realms`. */}
              {/* Offered as soon as there is one realm to add, also in All realms with a single realm. */}
              {otherRealms.length > 0 ? (
                <SettingRow label={t(hostRealm === undefined ? 'create.realms' : 'create.realmsMore')} align="start">
                  <Stack gap={2}>
                    <PickerPanel
                      label={t(hostRealm === undefined ? 'create.realms' : 'create.realmsMore')}
                      mode="multi"
                      items={otherRealms.map((r) => ({
                        id: r.id,
                        label: r.name,
                        facts: typeof r.computers === 'number' ? t('realmsd.count', { count: r.computers }) : undefined,
                        lead: <RealmDot color={r.color} />,
                      }))}
                      value={form.realms.filter((id) => id !== hostRealm)}
                      onChange={(ids) => patch({ realms: ids.filter((id) => id !== hostRealm) })}
                      // A long realm list keeps its height: about six rows show, the rest scroll inside.
                      maxRows={6}
                    />
                    <Why question={t('create.realmsWhy')} faq={{ item: byId.realmsAndProjects, label: t('create.realmsFaq') }}>
                      {t('create.realmsHelp')}
                    </Why>
                  </Stack>
                </SettingRow>
              ) : null}
            </SettingGroup></>

            <><SettingGroup variant="field" label={t('create.comment')}>
              <SettingRow label={t('create.comment')} help={t('create.commentHelp')} align="start">
                {(ids) => <TextField aria-label={t('create.comment')} aria-describedby={ids.helpId} multiline rows={2} value={form.comment} onChange={(v) => patch({ comment: v })} placeholder={t('create.commentPlaceholder')} errorMessage={err('comment')} />}
              </SettingRow>
            </SettingGroup></>

            {/* A group like the ones above it; the rows keep their own name and note (the kit's EnvRows). */}
            <div className={layout.inputs}><EnvEditor value={form.env} onChange={(v) => patch({ env: v })} error={err('env')} /></div>
          </Stack>
        </Disclosure>
        </>
        )}
      </Stack>
      {copy.dialogs}
      <ConfirmDialog overlayId="computers-create-kit-off"
        isOpen={kitAsk}
        onOpenChange={(o) => !o && setKitAsk(false)}
        title={t('create.kitOffTitle')}
        body={t('create.kitOffBody')}
        confirmIcon="x"
        confirmLabel={t('create.kitOffGo')}
        tone="danger"
        onConfirm={() => {
          setKitAsk(false);
          patch({ hoodyKit: false, devKit: form.devKitTouched ? form.devKit : false });
        }}
      />
      </FormStateProvider>
      )}
    </Drawer>
  );
}

const HEX24 = /^[0-9a-f]{24}$/;

/** core's name for a realm with no alias in the page's list: its alias, else its short id. */
function labelText(id: string): string {
  const n = realmLabel(id);
  return 'text' in n ? n.text : id;
}

/** How long the "created without its SSH key" toast stays (a plain one closes after 4 s). */
const SSH_NOTE_MS = 20000;

function messageFor(code: string | undefined, t: (k: never, v?: never) => string): string | undefined {
  const known = (CODES as readonly string[]).includes(code ?? '');
  return known ? (t as unknown as (k: string) => string)(`create.refused.${code}`) : (t as unknown as (k: string) => string)('create.refused.other');
}
