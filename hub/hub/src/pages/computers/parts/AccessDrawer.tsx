// Who can open a computer's programs, as the first part of its Permissions tab (parts/Permissions.tsx): anyone with the
// address, only my IP, only these IPs (a typed list of IPv4 addresses and ranges), chosen people or keys, or private
// (nobody by address). It reads the computer's own access rules
// and, for "Only my IP", the address the Hoody API sees. Rules none of these choices can hold (other groups, hooks, the
// addresses switched off, any rule on the project) are shown and left as they are, so nothing set elsewhere is lost unseen.
//
// The look: one choice card per option (kit ChoiceCards), each with a quiet cue of how open it is. The
// selected card holds its own details (the address read, the list editor, the people and key links). The save row
// shows only while there is something to save, discard or retry; a held change is the band's, not the row's.
//
// A visit to the tab is one "opening": the part mounts with the tab (a tab that is not shown is not mounted) and once
// per computer (the tab keys it by the computer), and only answers that arrived since then count.
//
// Saving: the whole document is PUT with If-Match, the version this opening read, so it applies at
// most once. 412 means the rules changed elsewhere since: nothing changed here, and the part reads them again.
// A lost answer is held by core (lock 'computer.access'): Check again runs the write's read-back and frees it only on
// a fresh proof (access.logic.ts writeVerdict); it never sends again. Every save asks first, saying what it means
// for someone holding a program's address; "Only my IP" and "Private" say how the person can be locked out.
//
// "Only these IPs" opens on the ranges the rules hold now (a list made elsewhere included: its groups keep their names),
// so none is lost unless the person deletes it. Its Save reads the caller's own address first, only to say in the
// confirm whether the list leaves it out; a read that fails says it can't tell. The held write names the ranges sent,
// and only a newer read holding exactly that set proves it.
//
// "Also open to everyone" (AccessSites.tsx) stands under every choice that closes the computer: the websites that stay
// open, part of the same edit and the same Save. Rules somebody else wrote that say the same are shown as that choice.
//
// Rules in any other form are shown group by group (WhoList) and changed only as a whole: "Replace these rules" shows the
// choices over them, asks with before and after (AccessReplace.tsx), and keeps the old document in memory until the person
// says that the new rules work (access.kept.ts). That document, and the one of people and key links whose websites change,
// is read right before the write: it holds passwords and keys, which go back as they came and are never shown.
//
// Once a save is answered, the earlier rules are never shown again: the tab says "Saving" over the picked choice until the
// rules and the project's scope are read newer than what was sent.
//
// "Tell the Agent what you want" changes nothing here: it starts an Agent conversation whose own tools ask the
// person to approve each write. Once that request may have reached the Agent, the part reads the rules again
// (useChangeWatch) and says when they moved.
//
// `AccessDrawer` (end of this file) is only a way in from a place that holds a computer but may not be on its page:
// it lands on the computer's Permissions tab when this page lists it, and shows this same part in a drawer only for a
// computer the page cannot show (an expired one, or one outside the realm in view: a project's Computers tab lists both).
//
// "Use only the project's rules" (AccessProject.tsx): when the project's own document has rules and the computer
// keeps a document of its own (its container state), a press reads the computer's rules, its state and the project's
// rules again (any failure: no confirm; a project document that changed since shown: shown again, a second press
// needed), asks, then DELETEs the computer's document with If-Match. Only a fresh read of the state as 'missing' says
// it follows the project alone; a lost answer is held like a save (clearVerdict, order-free).
import { computerState, hostEnv, isOffline, onAuthPurge, pickComputer, readBeforeSend, useCan, useCore, useCurrentComputer } from '@core';
import { ComputerWindows, useWindowRequest } from './DetailView.windows';
import { type ActionSpec, type AgentReadPart, AnatomySection, askStartRoom, type AskAgent, AskAgentDrawer, resetAskAgentForTests, type AskStartOutcome, Band, Button, type ChoiceCard, ChoiceCards, ConfirmDialog, ErrorState, FormFooter, InfoTip, IpAllowlistField, IpInfo, Link, NeedsMark, type PixelSignName, readIpFrom, ReasonButton, Row, type SectionState, Skeleton, startAgentConversation, Tag, useAskAgent, useAskDock, useSearchParam, useStrings, withAskAgent, Drawer, useGo, type IpDetails } from '@kit';
import { type ReactNode, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { EXPLAIN_ALL_MAX, readStoredRules, refreshAccess, useAccessMany, useAccessOwn, useComputers, useAccessRules, useAccessScope, useAccessEffective, useClearAccess, useMyIp, useProjectRules, useProjects, useSetAccess, useTimersStop } from '../data';
import { links } from '../links';
import { access as accessOf, bucket, maskUrl, selOf } from '../logic';
import pageStrings from '../strings.en.json';
import type { Computer, Project } from '../types';
import { type AccessMode, type AccessRules, type AdvancedWhy, type AccessWrite, type AgentQuestion, allFor, counted, getsIn, isPlain, openedBy, asRead, askNote, bodyFor, CHANGE_MAX, changeProblem, changeStart, type ClearWrite, clearHeldLine, coversIp, heldRanges, IPS_MAX, ipsText, mayStandTwice, parseIps, rangesIn, readsAs, replaceBody, restoreBody, rulesPrint, sameRanges, shownRange, sitesIn, V4, type OwnState, EXPLAIN_ALL_QUESTION, EXPLAIN_QUESTION, explainAllStart, explainProjectStart, explainStart, maskSeenIds, MY_IP_GROUP, realmSnapshotParts, snapshotParts, type RealmItem, modeOf, type ProjectSnapshotComputer, projectRulesOf, type ProjectRules, summaryOf, type Want } from './access.logic';
import { bothOf, withOwn } from './access.effective';
import { forgetRules, keepRules, keptKey, keptOver, sayNotBack, useKeptRules } from './access.kept';
import { useLanding } from './landing';
import { personName } from './access.picked';
import { coversSite, parsePort, sameSites, type Site, sitesFromKeys } from './access.sites';
import { AccessProject } from './AccessProject';
import { AccessPeople, useStepHold } from './AccessPeople';
import { KeptBand, ReplaceConfirm } from './AccessReplace';
import { isPerson, SitesPart, sitesShort, sitesText, useSitesKnown, WhoList } from './AccessSites';
import { DOCS_PERMISSIONS } from './Bits';
import { ProjectPerms } from './ProjectPerms';
import { Answer, type MarkedLine, MarkedLines, TABLE_FIRST, Ways } from './WhoTable';
import { type IpsConfirm, projectFact, rulesReadProblem } from './projectPerms.logic';
import { refusal, useRunner } from './runner';
import { QuietNote, SaveRow } from './TabA';
import strings from './AccessDrawer.strings.en.json';

type Choice = 'anyone' | 'myIp' | 'ips' | 'people' | 'private';
/** How often a save whose rules still read as before is read again: at first, then slower. */
const BEHIND_MS = 1_000;
const BEHIND_SLOW_MS = 5_000;
const BEHIND_FAST_TRIES = 5;
// The variables that name a held write again (Dismiss): core matches it by the computer alone (lockKey).
const heldVars = (i: Record<string, unknown>): AccessWrite => ({ id: String(i.computer ?? ''), want: { kind: 'anyone' }, from: Number(i.from ?? 0), body: {} });
const clearVars = (i: Record<string, unknown>): ClearWrite => ({ id: String(i.computer ?? ''), from: Number(i.from ?? 0) });
const PRECONDITION = 412;
/** The same project document: version and content (what the person was shown is what they confirm), in force or not yet. */
const sameDoc = (a: AccessRules, b: AccessRules) => JSON.stringify({ ...a, onWay: undefined }) === JSON.stringify({ ...b, onWay: undefined });

/** Why the computer's access rules can't be changed (the API refuses the write), or undefined when they can: its
 *  server was reinstalled, or its time on the server ended. The rules still show. */
export function permissionsFrozen(c: Pick<Computer, 'status' | 'server_expired'>): 'reinstalled' | 'expired' | undefined {
  if (bucket(c.status) === 'reinstalled') return 'reinstalled';
  return c.server_expired === true ? 'expired' : undefined;
}

/** `onGuard`: told whether a change is out (`busy`) or something unsaved would be lost (`dirty`), for a frame that can
 *  hold its own closing (the drawer of a computer this page cannot show). */
/** `brief`: the browser's place Access. Only the picked choice explains itself (picking sends nothing), what the rules cover is
 *  behind the "i", and Ask the Agent stands in the page's head (`headAsk`: in the section's own, where there is no page). */
export function AccessPanel({ c, onGuard, brief = false, headAsk = !brief }: { c: Computer; onGuard?: (g: { busy: boolean; dirty: boolean }) => void; brief?: boolean; headAsk?: boolean }) {
  const t = useStrings(strings);
  const frozenAs = permissionsFrozen(c);
  const readOnly = frozenAs === 'reinstalled' ? t('perm.reinstalled', { name: c.name }) : frozenAs === 'expired' ? t('perm.expired', { name: c.name }) : undefined;
  const tp = useStrings(pageStrings);
  // The part is mounted exactly while its tab shows: every mount is an opening.
  const isOpen = true;
  const q = useAccessRules(c.id, isOpen);
  // The project's scope is read again with the rules: the list row may be older than a project rule.
  const scope = useAccessScope(c.id, isOpen);
  // Only answers that arrived during this opening count: a cached answer, a failed re-read keeping old data or
  // a re-read paused offline never shows as the current rule.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new mark per opening
  const since = useMemo(() => Date.now(), [isOpen]);
  const cached = q.data !== undefined || scope.data !== undefined;
  useEffect(() => {
    if (isOpen && cached) void refreshAccess();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening
  }, [isOpen]);
  const rulesFailed = q.isError || q.fetchStatus === 'paused';
  const rules = !rulesFailed && q.dataUpdatedAt >= since ? q.data : undefined;
  // GET /computers/:id answers 'unknown' when its own lookup failed, so a project rule the list row saw still counts.
  const listed = projectRulesOf(c.proxy_permissions_scope);
  const project: ProjectRules | undefined = scope.isError || scope.fetchStatus === 'paused' ? 'unknown'
    : scope.dataUpdatedAt < since || scope.data === undefined ? undefined
    : listed === 'yes' ? 'yes' : scope.data;
  // After a save answered done, or once a held one is proved: the drawer says what a read of the rules AND the
  // project's scope newer than the send shows, never from the answer alone. `done` keeps whether the API answered
  // that it took this write: only then can rules that read differently be "saved, then changed since".
  const [sent, setSent] = useState<{ want: Want; from: number; at: number; done: boolean } | null>(null);
  // After a save answered done, the rules may come back before the project's scope, or from before the save: until both
  // are read newer than the send, and the rules at a later version than the one sent over, nothing says what applies, and
  // the earlier rules are not shown again. A read that fails says so instead.
  const scopeFailed = scope.isError || scope.fetchStatus === 'paused';
  const behind = !!sent?.done && !rulesFailed && !scopeFailed
    && (q.dataUpdatedAt <= sent.at || scope.dataUpdatedAt <= sent.at || (!!rules && rules.version <= sent.from));
  const behindTries = useRef(0);
  useEffect(() => {
    if (!behind) { behindTries.current = 0; return; }
    if (q.fetchStatus !== 'idle' || scope.fetchStatus !== 'idle') return;
    const again = setTimeout(() => { behindTries.current++; void refreshAccess(); }, behindTries.current < BEHIND_FAST_TRIES ? BEHIND_MS : BEHIND_SLOW_MS);
    return () => clearTimeout(again);
  }, [behind, q.fetchStatus, scope.fetchStatus, q.dataUpdatedAt, scope.dataUpdatedAt]);
  const read = useMemo(() => (rules && project && !behind ? modeOf(rules, project) : null), [rules, project, behind]);
  // With rules of the project, who gets in is said from both documents as one, as the API puts them together. The choices
  // and every write keep to the computer's own document. Without that answer the page says what it can't tell.
  const effective = useAccessEffective(c.id, isOpen && !behind && !!project && project !== 'no', rules ? { version: rules.version, at: q.dataUpdatedAt } : null, since);
  const whole = effective.whole;
  const [choice, setChoice] = useState<Choice | undefined>(undefined);
  // The address in use now: under Only my IP, under a list of addresses (is the person still on one of them?), for one address another author let in, and to name "you" among rules made
  // elsewhere.
  const me = useMyIp(isOpen && (choice === 'myIp' || read?.kind === 'advanced' || (brief && read?.kind === 'ips') || (read?.kind === 'myIp' && (brief || read.group !== undefined))));
  // Only a read that answered and is not failing or waiting (a failed re-read keeps the earlier answer cached; that
  // address may be one the person no longer uses). Nothing is saved over an unread one.
  const ipFailed = me.isError || me.fetchStatus === 'paused';
  const ip = !ipFailed && me.data?.version === 4 ? me.data.ip : null;
  // One address another author let in is "my IP" only while it is the person's own: any other is a list of one. The browser's
  // place says the same of an address chosen here once the person is on another one: the tick never stands at a wrong "my".
  // Memoized: `kept` below stores it, and a new object every render would store it again on every render.
  const mode = useMemo<AccessMode | null>(() => (read?.kind === 'myIp' && (brief || read.group !== undefined) && ip !== null && ip !== read.ip
    ? { kind: 'ips', entries: [{ group: read.group ?? MY_IP_GROUP, range: `${read.ip}/32` }], ...(read.sites ? { sites: read.sites } : {}) }
    : read), [read, ip, brief]);
  // The last rules and mode this opening read, for a people-or-keys panel to stay on through a failed re-read.
  const [kept, setKept] = useState<{ rules: AccessRules; mode: AccessMode } | null>(null);
  useEffect(() => { if (rules && mode) setKept({ rules, mode }); else if (!isOpen) setKept(null); }, [rules, mode, isOpen]);
  const modeKind = mode?.kind;
  // "Also open to everyone": the list as edited, or (null) the websites the rules leave open now.
  const [sitesEdit, setSitesEdit] = useState<Site[] | null>(null);
  // "Replace these rules" was pressed: the choices show over rules none of them can hold.
  const [replacing, setReplacing] = useState(false);
  // `brief`: "Change who can open it" was pressed, or a link asked for the choices. Otherwise the table shows, not the choices.
  const [landing] = useSearchParam('at');
  const [picking, setPicking] = useState(landing === 'open');
  const pickedNow = useRef(false);
  /** The person picked a choice, or changed its list or the websites, and neither saved nor discarded it since. */
  const touched = useRef(false);
  const changeButton = useRef<HTMLButtonElement>(null);
  // What was edited stays drawn while a save is behind, and goes once the rules are read after it: before the next
  // picture, so neither the edit nor the earlier rules flash.
  const wasBehind = useRef(false);
  useLayoutEffect(() => {
    // A choice just saved shows as the answer and its table. People go on being added, one after the other.
    if (wasBehind.current && !behind) { touched.current = false; setTyped(null); setSitesEdit(null); setReplacing(false); if (!peopleHold.current) { pickedNow.current = true; setPicking(false); } }
    wasBehind.current = behind;
  }, [behind]);
  // A people-or-keys change in flight (or a secret not yet taken) keeps its panel: the rules may read as another
  // choice partway (Advanced included), and its next step or its shown secret must not go with the panel.
  const [peopleBusy, setPeopleBusy] = useState(false);
  // Steps on their way, apart from a form or a secret merely open: only these make a surrounding drawer wait.
  const [peopleSending, setPeopleSending] = useState(false);
  const onPeople = useCallback((waiting: boolean, sending: boolean) => { setPeopleBusy(waiting); setPeopleSending(sending); }, []);
  const [secretOpen, setSecretOpen] = useState(false);
  const peopleHold = useRef(false);
  useEffect(() => { peopleHold.current = peopleBusy; }, [peopleBusy]);
  // The tick follows the rules as read. What the person picked meanwhile stays when only a read failed and came back, or when
  // only the read of their own address turned "my IP" into a list of one, or back.
  const ticked = useRef<{ kind: Choice | undefined; read: AccessMode['kind'] | undefined } | null>(null);
  const readKind = read?.kind;
  useEffect(() => {
    if (!isOpen || peopleHold.current) return;
    if (behind) { ticked.current = null; return; }
    if (modeKind === undefined) return;
    const kind = modeKind === 'advanced' ? undefined : modeKind;
    const was = ticked.current;
    ticked.current = { kind, read: readKind };
    if (was && was.kind === kind && was.read === readKind) return;
    if (was && was.read === readKind && touched.current) return;
    setChoice(kind);
  }, [isOpen, modeKind, readKind, behind]);
  // A whole-document write and a people-or-keys step share the lock: each band shows its own kind of hold.
  const set = useRunner(useSetAccess(), { lock: 'computer.access', change: 'access', pick: (i) => i.computer === c.id && typeof i.op !== 'string' && i.clear !== true, vars: heldVars });
  const step = useStepHold(c.id);
  const clear = useRunner(useClearAccess(), { lock: 'computer.access', change: 'accessClear', pick: (i) => i.computer === c.id && i.clear === true, vars: clearVars });
  // The computer's own document state and its project's document, read in this opening only. The project
  // read is base-host and refused to realm-limited keys (core, routePerms): it is sent only when a key could hold it.
  const own = useAccessOwn(c.id, isOpen);
  const ownNow = own.isError || own.fetchStatus === 'paused' || own.dataUpdatedAt < since ? undefined : own.data;
  // The offer keeps the last state this opening read through a failed re-read (a press reads it again anyway), so a
  // press whose reads failed still shows why nothing was asked.
  const ownSeen = own.dataUpdatedAt < since ? undefined : own.data;
  const account = useCan('account');
  const mayChange = useCan('resources.proxy_aliases');
  const mayProject = account || mayChange;
  const pqOn = isOpen && mayProject && project === 'yes';
  const pq = useProjectRules(c.project_id ? { id: c.project_id } : undefined, pqOn);
  // Only answers from this opening count, and a cached one is still fresh for core (it would not be read again): each
  // opening reads the state and the project's document again once their reads are allowed.
  useEffect(() => {
    if (pqOn && pq.dataUpdatedAt < since && pq.fetchStatus === 'idle') void pq.refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening, when the read is allowed
  }, [pqOn, since]);
  useEffect(() => {
    if (isOpen && own.dataUpdatedAt < since && own.fetchStatus === 'idle') void own.refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening
  }, [isOpen, since]);
  const pdoc = pq.isError || pq.fetchStatus === 'paused' || pq.dataUpdatedAt < since ? undefined : pq.data;
  // The project's own document names its groups and ranges; the API's answer for both does not, and any sign-in may read it.
  // Only that answer says whether the project's rules are in force: without it, or while they are on their way, it is left out.
  // Once they hold, the project's document is read again: it may have changed on the way.
  const [docFrom, setDocFrom] = useState(0);
  const wasState = useRef(whole?.state);
  useLayoutEffect(() => {
    if (wasState.current === 'way' && whole?.state === 'inForce' && pqOn) { setDocFrom(Date.now()); void pq.refetch(); }
    if (whole) wasState.current = whole.state;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per change of the state
  }, [whole?.state]);
  const theirs = whole?.state === 'inForce' && whole.project === 'yes' && !behind && pq.dataUpdatedAt >= docFrom ? pdoc : undefined;
  const asOne = useMemo(() => (!rules || !whole ? rules : theirs ? bothOf(rules, theirs) : withOwn(whole, rules)), [rules, theirs, whole]);
  const isWhole = !!whole;
  // Rules saved and not in force yet, the computer's or its project's: the ones from before may still hold.
  const soon = !!q.onWay || whole?.state === 'way';
  const besideIt: ProjectRules = isWhole ? 'no' : project ?? 'unknown';
  // The project's name only: what the page already holds, read again only while this drawer is open.
  const projects = useProjects(isOpen);
  const projectRow = projects.data?.find((p) => p.id === c.project_id) ?? null;
  // The project document as the person was shown it: kept through re-reads until a press shows them a newer one.
  const [shownDoc, setShownDoc] = useState<AccessRules | null>(null);
  useEffect(() => { if (!isOpen) setShownDoc(null); else if (pdoc && !shownDoc) setShownDoc(pdoc); }, [isOpen, pdoc, shownDoc]);
  const [useNote, setUseNote] = useState<'readFailed' | 'parentChanged' | null>(null);
  const [useReading, setUseReading] = useState(false);
  const [useAsk, setUseAsk] = useState<{ from: number; doc: AccessRules } | null>(null);
  // After a clear answered done, or once a held one is proved: what a read of the state newer than the send shows.
  const [cleared, setCleared] = useState<{ from: number; at: number; done: boolean } | null>(null);
  // Every async step of the section (the press's reads, a held clear's Check again, the clear itself) belongs to the
  // opening, the send and the hold it started under: `stepCapture` takes all three when the step starts, and its completion
  // writes only through what it returns, which writes nothing once any of them moved (closing, reopening or another
  // computer; Dismiss or a new send; the hold freed or replaced).
  const opening = useRef(0);
  const sends = useRef(0);
  const holdNow = useRef(clear.hold);
  useEffect(() => { holdNow.current = clear.hold; });
  function stepCapture(): (write: () => void) => void {
    // The opening check is implied by the send check (opening and closing bump both, below); it stays as a guard.
    const at = { opening: opening.current, send: sends.current, hold: clear.hold };
    return (write) => {
      if (at.opening === opening.current && at.send === sends.current && at.hold === holdNow.current) write();
    };
  }
  // When the held clear's own Check again started: its line ("still there" / "newer") reads only answers to reads made
  // after that, never the reads from before the lost answer. Set only through that check's stepCapture.
  const [heldReadAt, setHeldReadAt] = useState<number | null>(null);
  const watch = useChangeWatch(c.id, isOpen);
  const moved = !!watch && !!rules && rules.version > watch.from;
  // Each Stop tracking question holds the token of the hold it was asked about (null: not asked).
  const [dismissingStep, setDismissingStep] = useState<string | null>(null);
  const [dismissingClear, setDismissingClear] = useState<string | null>(null);
  const anyHeld = set.held !== null || step.held !== null || clear.held !== null;
  // After a request may have reached the Agent: the watch line, and what a fresh read shows, among the section's
  // notices and under the Agent drawer's own actions.
  const follow = moved || watch ? { id: c.id, version: rules?.version ?? null, moved, watching: !!watch } : null;
  const agentAsk = useAccessAsk(c, isOpen ? rules : undefined, project ?? 'unknown', follow ? <AgentFollow id={follow.id} version={follow.version} moved={follow.moved} watching={follow.watching} /> : undefined, readOnly ?? (anyHeld || set.busy || peopleBusy ? t('acc.change.busy') : undefined));
  // Showing another computer closes the Agent drawer. A question that may have reached the Agent stays held by the kit.
  const closeAsk = agentAsk.close;
  const askFor = useRef(c.id);
  useEffect(() => {
    if (!isOpen || askFor.current !== c.id) closeAsk();
    askFor.current = c.id;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- closeAsk only sets the step's own state
  }, [isOpen, c.id]);
  // The Save question: the choice, and the version of the rules it was asked over.
  const [asking, setAsking] = useState<{ want: Exclude<Want, { kind: 'restore' }>; from: number; ips?: IpsConfirm } | null>(null);
  // A write that needs the whole stored document could not be prepared: 'unread' (replacing), 'readFailed', or the rules
  // changed since they were shown. Nothing was sent.
  const [notReady, setNotReady] = useState<'unread' | 'readFailed' | 'changed' | null>(null);
  // The rules from before a replacement, until the person says that the new ones work.
  const keptAs = keptKey({ computer: c.id });
  const old = useKeptRules(keptAs);
  const putBack = behind ? null : keptOver(old, rules ?? undefined);
  useEffect(() => {
    // They are back (put back here, or by somebody else): nothing is left to keep.
    if (old && rules && rules.version > old.from && rulesPrint(rules) === old.print) forgetRules(keptAs, old);
  }, [old, rules, keptAs]);
  // Only these IPs: the list as typed, or (null) the ranges the rules hold now.
  const [typed, setTyped] = useState<string | null>(null);
  // Its Save reads the caller's address before asking: only the latest press, in this mount, may open the question.
  const ipsPress = useRef(0);
  const [ipsReading, setIpsReading] = useState(false);
  // The address read on a Save press of Only my IP was not the one shown: nothing was asked.
  // 'same': that address is the one the stored rules already allow, so nothing is left to save.
  // 'unread': pressed without a connection, so no address was read.
  const [ipMoved, setIpMoved] = useState<false | 'changed' | 'same' | 'unread'>(false);
  useEffect(() => () => { ipsPress.current++; }, []);
  const [dismissing, setDismissing] = useState<string | null>(null);
  // The runner's Dismiss frees only the send the band shows (its vars and hold token), as Held's onDismiss does.
  const dismissShown = set.dismiss;
  // Only the latest press clears the busy flag: an earlier press settling late never ends a later press's reading.
  const usePress = useRef(0);
  useEffect(() => {
    opening.current++;
    sends.current++;
    if (!isOpen) return;
    setAsking(null);
    setDismissing(null);
    setDismissingStep(null);
    setDismissingClear(null);
    // A write still held keeps its tracking across closing, so its result shows once it is proved.
    if (!set.held) setSent(null);
    set.reset();
    if (!clear.held) setCleared(null);
    clear.reset();
    setUseNote(null);
    setUseAsk(null);
    setHeldReadAt(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening
  }, [isOpen, c.id]);
  const stale = set.outcome?.kind === 'failed' && (set.outcome.facts?.status === PRECONDITION || set.outcome.code === 'PRECONDITION_FAILED');
  const clearStale = clear.outcome?.kind === 'failed' && (clear.outcome.facts?.status === PRECONDITION || clear.outcome.code === 'PRECONDITION_FAILED');
  const clearFailed = clear.outcome?.kind === 'failed' && !clearStale && !clear.held;
  // Refused before it was sent (core's own refusal, e.g. the session could not be renewed): known not to have run.
  const clearNotSent = clear.outcome?.kind === 'not_sent' && !clear.held;
  // What a read of the state newer than the clear shows: only 'missing' says it follows the project alone.
  const clearShown = cleared && !clear.held && own.dataUpdatedAt > cleared.at
    ? ownNow === 'missing' ? 'done' : (ownNow === 'default' || ownNow === 'applied') && cleared.done ? 'again' : cleared.done ? 'unproved' : null
    : cleared?.done && !clear.held && (own.isError || own.fetchStatus === 'paused') ? 'unproved' : null;
  const clearHeldKey = clear.held ? JSON.stringify(clear.held) : null;
  useEffect(() => {
    const h = clear.held;
    if (h && typeof h.from === 'number') setCleared((p) => (p && p.from === h.from ? p : { from: h.from as number, at: Date.now(), done: false }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by the held identity's value
  }, [clearHeldKey]);
  // Offered only on a document of the project's own that has rules, read in this opening, over a computer that keeps
  // rules of its own (default/applied, read in this opening), on a session that may change them.
  const projectSet = !!shownDoc && projectFact(shownDoc) === 'pp.fact.rules.set';
  const offerUse = projectSet && (ownSeen === 'default' || ownSeen === 'applied') && mayChange;
  async function pressUse() {
    const done = stepCapture();
    const press = ++usePress.current;
    setUseNote(null);
    setUseReading(true);
    try {
      const [r, o, p] = await Promise.all([q.refetch(), own.refetch(), pq.refetch()]);
      done(() => {
        const rd = r.isError ? undefined : r.data?.[c.id];
        const od = o.isError ? undefined : o.data?.[c.id];
        const pd = p.isError || !c.project_id ? undefined : p.data?.[c.project_id];
        if (!rd || !od || !pd || !shownDoc) { setUseNote('readFailed'); return; }
        // Nothing of its own any more, or the project's rules gone: the section stops offering it on these reads.
        if (od !== 'default' && od !== 'applied') return;
        if (!sameDoc(pd, shownDoc)) { setShownDoc(pd); setUseNote('parentChanged'); return; }
        setUseAsk({ from: rd.version, doc: pd });
      });
    } finally {
      if (press === usePress.current) setUseReading(false);
    }
  }
  // Yes on the question: the project's document is read once more, and the clear goes only while it is still the
  // one the question showed. Rules changed since are shown instead and nothing is sent; so is a read that failed.
  async function confirmUse(ask: { from: number; doc: AccessRules }) {
    setUseAsk(null);
    if (readOnly !== undefined) return;
    const done = stepCapture();
    const press = ++usePress.current;
    setUseNote(null);
    setUseReading(true);
    let same = false;
    try {
      const p = await readBeforeSend(pq.refetch);
      done(() => {
        const pd = c.project_id ? p?.data[c.project_id] : undefined;
        if (!pd) { setUseNote('readFailed'); return; }
        if (!sameDoc(pd, ask.doc)) { setShownDoc(pd); setUseNote('parentChanged'); return; }
        same = true;
      });
    } finally {
      if (press === usePress.current) setUseReading(false);
    }
    if (same) await runClear(ask.from);
  }
  async function checkClear() {
    const done = stepCapture();
    const at = Date.now();
    await clear.check();
    done(() => setHeldReadAt(at));
  }
  async function runClear(from: number) {
    setUseAsk(null);
    setCleared(null);
    sends.current++;
    setHeldReadAt(null);
    const done = stepCapture();
    const res = await clear.run({ id: c.id, from });
    done(() => {
      if (res.outcome !== 'done') return;
      setCleared({ from, at: Date.now(), done: true });
      void refreshAccess();
    });
  }
  // What a save would write: a choice of the drawer's own, other than the current one, over a document it reads whole.
  // Only my IP over a stored address that is not the one in use now is a change (the person moved).
  // Only these IPs is a change when the list is not exactly the ranges the rules let in now; an entry the Hub can't
  // take, an empty list or one too long leaves nothing to save.
  const holdsNow = useMemo(() => rangesIn(mode), [mode]);
  // People and keys the stored rules hold: a change to addresses removes them, and its confirm says so.
  const endedNow = mode?.kind === 'people' ? mode.entries.length : 0;
  const listText = typed ?? ipsText(holdsNow);
  const list = parseIps(listText);
  const listOk = list.errors.length === 0 && !list.tooMany && list.ranges.length > 0;
  // The websites open to everyone go with every choice that closes the rest. Those of people and key links are changed over
  // a finished list only, with no step of it on its way; before the first person is added they are only shown.
  const sitesNow = useMemo(() => (mode ? sitesIn(mode) : []), [mode]);
  const peopleSites = mode?.kind === 'people' && !mode.unfinished && !peopleBusy;
  const sitesFixed = choice === 'people' && !peopleSites;
  const sites = sitesFixed && !behind ? sitesNow : (sitesEdit ?? sitesNow);
  const sitesChanged = choice !== undefined && choice !== 'anyone' && !sitesFixed && sitesEdit !== null && !sameSites(sitesEdit, sitesNow);
  const withSites = sites.length ? { sites } : {};
  const replaceOn = replacing && mode?.kind === 'advanced';
  const same = !!mode && !sitesChanged && (choice === 'ips' ? sameRanges(list.ranges, holdsNow) : choice === mode.kind && (mode.kind !== 'myIp' || mode.ip === ip || ip === null));
  const want: Exclude<Want, { kind: 'restore' }> | null = !mode || (mode.kind === 'advanced' && !replaceOn) || !choice || same ? null
    : choice === 'people' ? (sitesChanged ? { kind: 'people', sites } : null)
    : choice === 'ips' ? (listOk ? { kind: 'ips', ranges: list.ranges, ...withSites } : null)
    : choice === 'myIp' ? (ip ? { kind: 'myIp', ip, ...withSites } : null)
    : choice === 'private' ? { kind: 'private', ...withSites } : { kind: 'anyone' };
  // The document to write; the one of people and key links is made at the save, from a read of the stored one.
  // A document that doesn't name its project is written under the computer's own.
  const inProject = (r: AccessRules): AccessRules => ({ ...r, project: r.project ?? c.project_id });
  const doc = !rules || !mode || !want ? null
    : replaceOn ? replaceBody(rules, want, { project: rules.project ?? c.project_id, computer: c.id })
    : want.kind === 'people' ? {} : bodyFor(inProject(rules), mode, want, c.id);
  // The Save question belongs to the choice and the rules it was asked over: once nothing may be written here (a
  // change is held, the computer turned read-only), the rules read since are a newer version than the one the
  // person was asked over, or they leave nothing to write (rules the Hub can't change), it closes unanswered.
  // A question about a list is about that list: once the list under the choice is another one, it closes too.
  const askListMoved = asking?.want.kind === 'ips' && (want?.kind !== 'ips' || !sameRanges(want.ranges, asking.want.ranges));
  const askOver = asking !== null && (anyHeld || readOnly !== undefined || doc === null || rules?.version !== asking.from || askListMoved);
  useEffect(() => {
    if (askOver) setAsking(null);
  }, [askOver]);
  // The Use project rules question belongs to the project document it showed: once nothing may be written here, or
  // a read shows another document, it closes unanswered and the section shows the document as it reads now.
  const useAskMoved = useAsk !== null && !!pdoc && !sameDoc(pdoc, useAsk.doc);
  const useAskOver = useAsk !== null && (anyHeld || readOnly !== undefined || useAskMoved);
  useEffect(() => {
    if (!useAskOver) return;
    setUseAsk(null);
    if (useAskMoved && pdoc) { setShownDoc(pdoc); setUseNote('parentChanged'); }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pdoc is read at the moment the question ends
  }, [useAskOver, useAskMoved]);
  const ended = sent && rules && mode && !set.held && q.dataUpdatedAt > sent.at && scope.dataUpdatedAt > sent.at
    ? reads(rules, mode, sent.want) ? 'saved' : sent.done ? 'moved' : 'movedUnknown'
    : null;
  // A held write is proved by its change's read-back (core's automatic one after the lost answer, or Check again):
  // whichever frees it, the drawer then says what the rules show. Dismiss proves nothing, so says nothing.
  const heldKey = set.held ? JSON.stringify(set.held) : null;
  useEffect(() => {
    const w = set.held ? wantOf(set.held) : null;
    if (w) setSent((p) => (p && p.from === w.from && p.want.kind === w.want.kind && (p.want.kind !== 'ips' || w.want.kind !== 'ips' || sameRanges(p.want.ranges, w.want.ranges)) ? p : { ...w, at: Date.now(), done: false }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by the held identity's value
  }, [heldKey]);
  async function checkAgain() {
    await set.check();
  }
  // A Stop tracking question belongs to the one hold it was asked about (its token): once that hold is freed,
  // replaced (even by a send of the same change over the same version) or taken up by another tab, the question is
  // over; a later hold never opens it unasked, and Yes never frees a hold other than the one asked about.
  const setHold = set.hold ?? null;
  const clearHold = clear.hold ?? null;
  const askSet = dismissing !== null && dismissing === setHold && !set.elsewhere;
  const askClear = dismissingClear !== null && dismissingClear === clearHold && !clear.elsewhere;
  const askStep = dismissingStep !== null && dismissingStep === step.hold && !step.elsewhere;
  useEffect(() => { if (dismissing !== null && !askSet) setDismissing(null); }, [dismissing, askSet]);
  useEffect(() => { if (dismissingClear !== null && !askClear) setDismissingClear(null); }, [dismissingClear, askClear]);
  useEffect(() => { if (dismissingStep !== null && !askStep) setDismissingStep(null); }, [dismissingStep, askStep]);
  // A read of the rules now, for a people-or-keys run (null when it fails: a failed re-read keeps old data).
  async function readRules(): Promise<AccessRules | null> {
    const x = await q.refetch();
    return x.isError || !x.data ? null : (x.data[c.id] ?? null);
  }

  // Only these IPs: the Save press reads the caller's address, then asks. A newer press, a change of the list or the
  // part going makes this read open nothing; the question itself ends when the rules or the list move (askOver).
  async function askIps(w: Extract<Want, { kind: 'ips' }>, from: number) {
    const at = ++ipsPress.current;
    const ended = endedNow;
    setIpsReading(true);
    const r = await readBeforeSend(me.refetch);
    if (at !== ipsPress.current) return;
    setIpsReading(false);
    const d = r?.data;
    setAsking({
      want: w,
      from,
      ips: {
        removed: holdsNow.filter((x) => !w.ranges.includes(x)),
        ended,
        me: d?.version === 4 && V4.test(d.ip) ? { ip: d.ip, inside: coversIp(w.ranges, d.ip) } : d?.version === 6 ? 'v6' : 'unknown',
      },
    });
  }

  // Only my IP: the Save press reads the caller's address again, then asks about that read. A failed or non-IPv4 read
  // shows as such under the choice and asks nothing; an address other than the one shown asks nothing either and says
  // so (the choice then shows the address in use now).
  async function askMyIp(w: Extract<Want, { kind: 'myIp' }>, from: number) {
    const at = ++ipsPress.current;
    const removed = holdsNow.filter((x) => x !== `${w.ip}/32`);
    const ended = endedNow;
    // As the rules say it: from another address the same one shows as a list of one.
    const stored = read?.kind === 'myIp' ? read.ip : null;
    setIpMoved(false);
    setIpsReading(true);
    const r = await readBeforeSend(me.refetch);
    if (at !== ipsPress.current) return;
    setIpsReading(false);
    // Without a connection nothing was read, so the choice still shows the address from before: the line says it.
    if (!r && isOffline()) return setIpMoved('unread');
    if (r?.data?.version !== 4) return;
    if (r.data.ip !== w.ip) return setIpMoved(r.data.ip === stored && !sitesChanged ? 'same' : 'changed');
    setAsking({ want: w, from, ips: { removed, ended, me: { ip: w.ip, inside: true } } });
  }

  async function save(w: Exclude<Want, { kind: 'restore' }>, from: number) {
    setAsking(null);
    setNotReady(null);
    // Only over the version the person was asked about: a newer read ends the question instead (askOver).
    if (!rules || !mode || rules.version !== from) return;
    let b: Record<string, unknown> | null;
    let keeping: Parameters<typeof forgetRules>[1];
    if (replaceOn || w.kind === 'people') {
      // The whole stored document, passwords and keys included, read now: to be kept, or sent back with the new list.
      const at = ++ipsPress.current;
      setIpsReading(true);
      const x = await readStoredRules({ computer: c.id });
      if (at !== ipsPress.current) return;
      setIpsReading(false);
      if (!x) return setNotReady(replaceOn ? 'unread' : 'readFailed');
      if (x.rules.version !== from || rulesPrint(x.rules) !== rulesPrint(rules)) {
        setNotReady('changed');
        void refreshAccess();
        return;
      }
      b = replaceOn ? doc : bodyFor(inProject(rules), mode, w, c.id, x.stored);
      if (!b) return;
      if (replaceOn) {
        // Kept before the send: an answer that is lost never loses the old rules.
        keeping = { stored: x.stored, print: rulesPrint(rules), from, want: asRead(w) };
        keepRules(keptAs, keeping);
      }
    } else b = bodyFor(inProject(rules), mode, w, c.id);
    if (!b) return;
    setSent(null);
    sayNotBack(keptAs, false);
    const res = await set.run({ id: c.id, want: w, from, body: b });
    if (res.outcome === 'done') {
      // What was saved stays drawn until the rules are read after it (behind).
      setSitesEdit('sites' in w && w.sites ? w.sites : []);
      if (w.kind === 'ips') setTyped(ipsText(w.ranges));
      setSent({ want: w, from, at: Date.now(), done: true });
      void refreshAccess();
    } else if (keeping && res.outcome !== 'pending') forgetRules(keptAs, keeping);
  }

  // "Put the old rules back": the kept document, whole, over the rules as read now.
  async function restore() {
    if (!old || !rules || !putBack) return;
    const from = rules.version;
    const w: Want = { kind: 'restore', print: old.print };
    setSent(null);
    setSitesEdit(null);
    setChoice(undefined);
    sayNotBack(keptAs, false);
    const res = await set.run({ id: c.id, want: w, from, body: { ...restoreBody(old.stored), project: rules.project ?? c.project_id, computer: c.id } });
    if (res.outcome !== 'done') {
      // Refused, or never sent: the band of the old rules says so until the next press there. (A lost answer and rules changed
      // meanwhile have their own bands beside it.)
      if (res.outcome !== 'pending' && res.code !== 'PRECONDITION_FAILED') {
        sayNotBack(keptAs, true);
        void refreshAccess();
      }
      return setChoice(stored);
    }
    setSent({ want: w, from, at: Date.now(), done: true });
    void refreshAccess();
  }

  // The server's own refusal of the read (403: a member below Full control), never a framed page's unsent one.
  const refused = q.isError && rulesReadProblem(q.error) === 'level';
  const failed = rulesFailed || (rules === null && !q.isFetching);
  useWindowRequest('ask-access', !failed && !refused && (!rules || !mode), (request) => {
    if (!request && rules && mode && !failed && !refused && !agentAsk.action.disabledReason) agentAsk.open();
  });
  const frozen = readOnly !== undefined;
  const who: SectionState = refused
    // Refused: the band says so (below); the body stays empty.
    ? { kind: 'ready' }
    : failed
      // The failed read keeps its own words and Try again in the body (below).
      ? { kind: 'ready' }
      // A people-or-keys panel that must stay (its run, its shown secret) keeps the body it sits in drawn.
      // A save that is behind keeps the picked choice drawn.
      // Nor is a half answer drawn first: with rules of the project, the two are read as one before anything is said.
      : (!rules || !mode || effective.reading) && !(choice === 'people' && peopleBusy && kept) && !(behind && choice !== undefined)
        ? { kind: 'loading', rows: 4 }
        : { kind: 'ready' };

  // The held step's band. While the new secret's drawer is open it shows there (the section is behind the drawer,
  // and Check again must stay in reach with the secret still on screen).
  const stepBand = step.held ? (
        <Band
          tone="warn"
          size="table"
          /* noDetails: an unknown outcome; Check again runs the held step's read-back, which alone can prove it */
          actions={step.elsewhere ? undefined : (
            <>
              <Button size="sm" onPress={() => void step.check()}>{t('acc.held.check')}</Button>
              <Button size="sm" variant="ghost" onPress={() => setDismissingStep(step.hold)}>{t('acc.held.dismiss')}</Button>
            </>
          )}
        >
          {t('acc.held.step')}
        </Band>
  ) : null;
  // The people panel has one place, inside the people choice's card, so it is never remounted (its run and secret
  // live in it). It shows for the people choice; while a change runs or its secret shows it stays when the rules read
  // as Advanced partway, or on the last rules read when a re-read fails (it sends nothing on them: an unread step
  // waits for a newer read): the cards then stay drawn around it, turned off.
  const panelOn = choice === 'people' ? (rules && mode && (mode.kind !== 'advanced' || peopleBusy) ? { rules, mode } : (peopleBusy || behind) && !(rules && mode) ? kept : null) : null;
  const closes = choice !== undefined && choice !== 'anyone';
  const known = useSitesKnown(c, closes || mode?.kind === 'advanced');
  const panel = panelOn ? <AccessPeople c={c} rules={panelOn.rules} mode={panelOn.mode} held={anyHeld} read={readRules} onBusy={onPeople} onSecret={setSecretOpen} heldBand={stepBand} openSites={sitesIn(panelOn.mode).length ? sitesText(sitesIn(panelOn.mode), known.sources, t) : null} {...(frozen ? { readOnly } : {})} /> : null;

  // The people choice saves through its own buttons (each add or removal asks first): Save is only for its websites.
  const writable = !!mode && (mode.kind !== 'advanced' || replaceOn) && (choice !== 'people' || peopleSites) && !frozen;
  // The choice the rules hold now, when it is one of the five.
  const stored: Choice | undefined = mode && mode.kind !== 'advanced' ? mode.kind : undefined;
  // The pick, or the list under it, is not what the rules hold: something to save, or to discard.
  const listEdited = !sameRanges(list.ranges, holdsNow) || list.errors.length > 0 || list.tooMany;
  // (A list is a change by what it holds: picked over an address it already holds alone, it changes nothing yet.)
  const edited = writable && choice !== undefined && (sitesChanged || (choice === 'ips' ? listEdited : choice !== stored));
  const guardBusy = set.busy || clear.busy || peopleSending;
  // A list with a mistake in it is an edit too, though nothing of it can be saved yet.
  const guardDirty = ((want !== null || edited) && !set.held) || peopleBusy;
  useEffect(() => onGuard?.({ busy: guardBusy, dirty: guardDirty }), [onGuard, guardBusy, guardDirty]);
  // Only my IP kept, from another address than the stored one: the person moved, and Save lets the new address in.
  const ipElsewhere = writable && want?.kind === 'myIp' && mode?.kind === 'myIp' && mode.ip !== want.ip;
  // A save that did not go through keeps its line (and Discard) until the next press. Old rules that did not go back are said
  // where that was pressed, in their own band, not down here.
  const notBack = old?.notBack === true;
  // Pressed without a connection, the rules can't be read either: the line stays, only its buttons wait for a read.
  const keptShown = !!putBack || (notBack && rulesFailed);
  const rowOutcome = !!set.outcome && set.outcome.kind !== 'done' && !set.held && !stale && !notBack;
  // The action row shows only while it has something to do: never a lone Save that is off.
  // (While rules are being replaced it stays: Discard is the way back to them.)
  const saveRow = writable && !set.held && (edited || ipElsewhere || replaceOn || set.busy || ipsReading || rowOutcome);
  // Why Save is off over a change: the picked choice is not complete yet (its card says what is missing).
  const fix = !edited || doc !== null || set.busy || ipsReading ? undefined
    : choice === 'ips' ? (listOk ? undefined : t('acc.fix.ips'))
    : choice === 'myIp' && (ipFailed || (me.data != null && me.data.version !== 4)) ? t('acc.fix.myIp') : undefined;
  // Discard: the pick, the list and the footer go back to the rules as read. Nothing was sent, so nothing is undone.
  function discard() {
    touched.current = false;
    ipsPress.current++;
    setIpsReading(false);
    setAsking(null);
    setTyped(null);
    setSitesEdit(null);
    setReplacing(false);
    setSent(null);
    setIpMoved(false);
    setNotReady(null);
    if (!stale) set.reset();
    setChoice(stored);
  }
  // Only where the choices can hold what decides: the project's rules are replaced on the project.
  const canReplace = mode?.kind === 'advanced' && !mode.why.includes('project') && !mode.why.includes('projectUnknown') && !frozen;
  // Every card is off while a change is out or held, the computer is read-only, or the Save press reads the address.
  const choicesOff = anyHeld || set.busy || behind || peopleBusy || frozen || ipsReading;
  // The cards show for rules the Hub's own choices can write, and stay (off) around a people panel that must stay and
  // while a save is behind; over other rules, once the person wants to replace them.
  const cardsOn = panel !== null || (!failed && ((!!rules && !!mode && (mode.kind !== 'advanced' || replaceOn)) || (behind && choice !== undefined)));
  const sitesOn = cardsOn && closes && (!sitesFixed || sites.length > 0);
  // links.openSites: the tab opens with "Also open to everyone" in view (with the section when nothing is closed, or the
  // rules are another kind). A port it names is filled in once the page has landed; nothing is saved by a link.
  const landReady = failed || refused || (!!mode && (mode.kind === 'advanced' || choice !== undefined));
  useLanding(landReady ? 'open' : '', sitesOn && (!brief || (picking && sites.length > 0)) ? 'acc-sites' : 'perm-who', choice !== 'myIp' || !me.isPending);
  const windowName = useContext(ComputerWindows)?.[0];
  // A link to an add form first selects the card that owns it. Leave an edited choice alone.
  useEffect(() => {
    if (windowName !== 'access-person' && windowName !== 'access-key') return;
    setPicking(true);
    if (isOpen && cardsOn && !choicesOff && stored && choice === stored && choice !== 'people') setChoice('people');
  }, [windowName, isOpen, cardsOn, choicesOff, stored, choice]);
  const projectBusy = anyHeld || set.busy || clear.busy || peopleBusy || useReading;
  useWindowRequest('inherit-rules', !landReady || (pqOn && (pq.isFetching || own.isFetching || (!!pdoc && !shownDoc))), (suffix) => {
    if (!suffix && rules && mode?.kind === 'advanced' && offerUse && !frozen && !projectBusy && !useAsk && !asking) void pressUse();
  });
  const [wantPort, setWantPort] = useSearchParam('port');
  const [askedPort, setAskedPort] = useState<number | null>(null);
  useEffect(() => {
    if (wantPort === undefined || landing !== undefined || !landReady) return;
    if (sitesOn) setAskedPort(parsePort(wantPort));
    setWantPort(undefined, { replace: true });
  }, [wantPort, setWantPort, landing, landReady, sitesOn]);
  // Older programs on the computer reach their timers over its address, without a login: every choice but the open one refuses them.
  const timersNote = useTimersStop(c, choice !== undefined && choice !== 'anyone') ? <QuietNote><NeedsMark />{'\u2002'}{t('acc.timers')}</QuietNote> : null;
  // Only the open choice carries a tag, as a warning. On the others a tag said the name again ("Only my IP", "One address").
  const openCue = <Tag tone="warn">{t('acc.cue.anyone')}</Tag>;
  // The browser's place reads from closed to open.
  const ordered = <O,>(list: O[]): O[] => (brief ? [...list].reverse() : list);
  // While another choice is picked, the one the rules still hold says so (once it holds at the addresses too).
  const flag = (k: Choice) => (stored === k && q.onWay === null && choice !== undefined && choice !== k ? <Tag>{t('acc.current')}</Tag> : undefined);
  // What holds now, in one sentence, then where it comes from. While the rules are refused to this session the list
  // row's word stands in, said as the list's.
  const row = accessOf(c);
  // The choices stand open once the person asked for them, and by themselves over anything that must stay in sight: an edit, a
  // change that is out or held, a secret not yet taken, an add that stopped partway.
  const mustStay = edited || ipElsewhere || replaceOn || set.busy || behind || peopleBusy || anyHeld || rowOutcome || ipsReading
    || (mode?.kind === 'people' && mode.unfinished);
  const choosing = cardsOn && (!brief || picking || mustStay);
  // Back from the choices to the table: only while nothing would be lost by it.
  const back = choosing && brief && picking && !mustStay ? () => { touched.current = false; pickedNow.current = true; setChoice(stored); setPicking(false); } : undefined;
  // The button that was pressed goes with the form it stood in: the focus goes on at the choice that holds, or at the button
  // that changes it.
  useEffect(() => {
    if (!brief || !pickedNow.current) return;
    pickedNow.current = false;
    const cards = document.getElementById('perm-who');
    if (choosing) (cards?.querySelector<HTMLElement>('input[type="radio"]:checked') ?? cards?.querySelector<HTMLElement>('input[type="radio"]'))?.focus();
    else changeButton.current?.focus();
  }, [brief, choosing]);
  const saving = set.busy || behind;
  // The plain case, chosen here in the computer's own rules, needs no line under the sentence: it stands in the "i".
  const whyInTip = brief && !!mode && whyKey(mode, ownNow) === 'perm.why.here';
  // What an open computer asks of the person. The row of places warns too, but the left menu stands in for it on a wide screen.
  const trust = (isOpen: boolean): string => (brief && isOpen ? ` ${t('perm.why.trust')}` : '');
  // Shut out by a list of addresses the person is no longer on: said at once, with the way back in.
  const shutOut = mode && ip !== null && (mode.kind === 'myIp' || mode.kind === 'ips') && !coversIp(rangesIn(mode), ip) ? t('acc.say.notYou', { ip }) : undefined;
  const said = asOne && mode && !effective.reading ? sayWho(asOne, mode, besideIt, { t, name: c.name, ip, sites: (m) => sitesShort(sitesIn(m), known.sources, t) }) : null;
  // What nobody may miss: said in sight, not only under the closed line. A script can let through or turn away as it likes; and
  // rules of the computer's own that could not be read are missing from the list below.
  // Counted in the computer's own rules: the answer that joins them with the project's names no scripts, and a project's never run.
  const scripts = rules?.hooks ?? 0;
  const ownUnread = !isWhole && projectSet && !own.isPending && ownNow !== 'missing' && ownNow !== 'default' && ownNow !== 'applied';
  const notes = [...(scripts > 0 ? [t('acc.say.scripts', { count: scripts })] : []), ...(ownUnread ? [t('acc.say.ownUnread')] : []), ...(asOne && mayStandTwice(asOne) ? [t('acc.say.twice')] : [])];
  const verdict = saving && !failed ? (
    <Answer sign="clock" label={t('acc.verdict')}>{t('acc.saving')}</Answer>
  ) : said && mode && q.onWay ? (
    // Saved rules hold at the addresses some seconds later: until the API says so, the new answer would be false, and somebody
    // who closed the computer would believe it.
    <Answer sign="clock" label={t('acc.verdict')} next={t(`acc.way.${q.onWay}Next`)}>{t(`acc.way.${q.onWay}`)}</Answer>
  ) : said && mode ? (
    // Who can open the programs right now, in one sentence; the table under it says what.
    <Answer sign={said.sign} label={t('acc.verdict')} notes={notes} unsure={whole?.state === 'way' ? t('acc.say.way') : said.unsure} next={said.next ?? shutOut ?? (mode.kind === 'advanced' || whyInTip ? undefined : `${t(whyKey(mode, ownNow), { name: c.name })}${trust(mode.kind === 'anyone')}`)}>
      {said.say}
    </Answer>
  ) : refused ? (
    // Only that rules apply is known, not whom they keep out: no sign that says "safe".
    <Answer sign="list" label={t('acc.verdict')} next={`${t('perm.why.listed')}${trust(row.state === 'open')}`}>{listedWord(row.state, tp, t)}</Answer>
  ) : null;
  // Only the bands that show: an empty fragment is truthy and would draw an empty notices box.
  const bands = (
    <>
      {set.held ? (
        <Band
          tone="warn"
          size="table"
          /* noDetails: an unknown outcome has no rejection to show; Check again reads the rules back */
          actions={set.elsewhere ? undefined : (
            <>
              <Button size="sm" onPress={() => void checkAgain()}>{t('acc.held.check')}</Button>
              <Button size="sm" variant="ghost" onPress={() => setDismissing(set.hold ?? null)}>{t('acc.held.dismiss')}</Button>
            </>
          )}
        >
          {t(`acc.held.${heldKind(set.held)}`)}
        </Band>
      ) : null}
      {secretOpen ? null : stepBand}
      {clear.held ? (
        <Band
          tone="warn"
          size="table"
          /* noDetails: an unknown outcome; Check again runs the clear's read-back (only a missing document proves it) */
          actions={clear.elsewhere ? undefined : (
            <>
              <Button size="sm" onPress={() => void checkClear()}>{t('acc.held.check')}</Button>
              <Button size="sm" variant="ghost" onPress={() => setDismissingClear(clear.hold ?? null)}>{t('acc.held.dismiss')}</Button>
            </>
          )}
        >
          {t('acc.proj.use.held')}
          {(() => {
            const fresh = heldReadAt !== null && q.dataUpdatedAt >= heldReadAt && own.dataUpdatedAt >= heldReadAt;
            const line = fresh && typeof clear.held.from === 'number' ? clearHeldLine(clear.held.from, rules?.version, ownNow) : null;
            return line ? <> {t(`acc.proj.use.${line}`)}</> : null;
          })()}
        </Band>
      ) : null}
      {clearStale ? (
        <Band tone="warn" size="table" error={refusal(clear.outcome)} actions={<Button size="sm" onPress={() => { clear.reset(); void refreshAccess(); }}>{t('acc.stale.reload')}</Button>}>
          {t('acc.stale')}
        </Band>
      ) : null}
      {clearFailed ? <Band tone="danger" size="table" error={refusal(clear.outcome)}>{t('acc.proj.use.failed')}</Band> : null}
      {clearNotSent ? <Band tone="danger" size="table" error={refusal(clear.outcome)}>{t('acc.proj.use.notSent')}</Band> : null}
      {clearShown ? (
        <Band
          tone={clearShown === 'done' ? 'neutral' : 'warn'}
          size="table"
          /* noDetails: what a fresh read of the computer's state shows; unproved: Check again only reads the state again */
          actions={clearShown === 'unproved' ? <Button size="sm" onPress={() => void own.refetch()}>{t('acc.held.check')}</Button> : undefined}
        >
          {t(`acc.proj.use.${clearShown}`, { name: c.name, project: projectRow?.name ?? t('acc.proj.itsProject') })}
        </Band>
      ) : null}
      {stale ? (
        <Band tone="warn" size="table" error={refusal(set.outcome)} actions={<Button size="sm" onPress={() => { set.reset(); void refreshAccess(); }}>{t('acc.stale.reload')}</Button>}>
          {t('acc.stale')}
        </Band>
      ) : null}
      {ipMoved ? <Band tone="warn" size="table" /* noDetails: why nothing was asked, not a rejection */>{t(ipMoved === 'unread' ? 'acc.ipError' : ipMoved === 'same' ? 'acc.ipChangedSame' : 'acc.ipChanged')}</Band> : null}
      {ended ? <Band tone={ended === 'saved' ? 'neutral' : 'warn'} size="table" /* noDetails: what a fresh read of the rules shows, not a rejection */>{t(`acc.${ended}`)}</Band> : null}
      {notReady ? <Band tone="warn" size="table" /* noDetails: why nothing was sent, not a rejection */>{t(notReady === 'unread' ? 'acc.rep.unread' : notReady === 'changed' ? 'acc.stale' : 'acc.proj.use.readFailed')}</Band> : null}
      {keptShown && old ? <KeptBand of={old} name={c.name} changed={putBack === 'changed'} isDisabled={choicesOff || !putBack} error={notBack && !stale ? refusal(set.outcome) : undefined} onBack={() => void restore()} onForget={() => forgetRules(keptAs, old)} /> : null}
      {follow ? <AgentFollow id={follow.id} version={follow.version} moved={follow.moved} watching={follow.watching} /> : null}
    </>
  );
  const anyBand = set.held || step.held || clear.held || clearStale || clearFailed || clearNotSent || clearShown || stale || ipMoved || ended || notReady || keptShown || follow || frozen;
  // What the choice asked about does, and what else it does to who gets in now, one sentence each.
  const askText = !asking ? '' : asking.want.kind === 'people' ? t('acc.confirm.people')
    : asking.want.kind === 'ips' ? t('acc.confirm.ips', { ips: asking.want.ranges.map(shownRange).join(', ') })
    : asking.want.kind === 'myIp' ? t('acc.confirm.myIp', { ip: asking.want.ip })
    : asking.want.kind === 'private' ? t('acc.confirm.private') : t('acc.confirm.anyone');
  const askSites = asking && 'sites' in asking.want ? (asking.want.sites ?? []) : [];
  // Anyone with the address closes nothing, so no website stops being open.
  const gone = !asking || asking.want.kind === 'anyone' ? [] : sitesNow.filter((s) => !coversSite(askSites, s));
  const askIpLines = !asking?.ips ? [] : [
    ...(asking.ips.removed.length ? [t('acc.confirm.ips.removed', { ips: asking.ips.removed.map(shownRange).join(', ') })] : []),
    ...(asking.ips.ended ? [t('acc.confirm.ips.ended', { n: asking.ips.ended })] : []),
    ...(asking.ips.me === 'v6' ? [t('acc.confirm.ips.v6')] : []),
    ...(asking.ips.me === 'unknown' ? [t('acc.confirm.ips.unknown')] : []),
    ...(typeof asking.ips.me === 'object' && !asking.ips.me.inside ? [t('acc.confirm.ips.out', { ip: asking.ips.me.ip })] : []),
  ];
  // The two choices without addresses drop the people and keys as well. Open to anyone, they can still open the programs, as
  // everybody can: what is lost is their sign-ins and links.
  const askEnded = !asking || asking.ips || !endedNow ? []
    : asking.want.kind === 'private' ? [t('acc.confirm.ips.ended', { n: endedNow })]
    : asking.want.kind === 'anyone' ? [t('acc.confirm.anyone.ended', { n: endedNow })] : [];
  const askLines = [
    ...askEnded,
    ...(askSites.length ? [t('acc.confirm.sites', { sites: sitesText(askSites, known.sources, t) })] : []),
    ...(gone.length ? [t('acc.confirm.sitesGone', { sites: sitesText(gone, known.sources, t) })] : []),
    ...askIpLines,
  ];
  return (
    <>
      {verdict}
      <AnatomySection
        headingStyle="group"
        id="perm-who"
        title={t('perm.who.title')}
        // What the choice covers, said once, under the title; while other rules are being replaced, how that goes.
        {...(replaceOn && !brief ? { description: t('acc.rep.help') } : brief ? { info: whyInTip ? `${t('perm.why.here', { name: c.name })} ${t('acc.lede')}` : t('acc.lede') } : { description: t('acc.lede') })}
        state={who}
        {...(rules && mode ? { actions: headAsk ? withAskAgent({}, agentAsk.action) : {} } : {})}
        {...(anyBand || refused ? { notices: <>{refused ? <Band size="table" /* noDetails: who may read these rules, said once; the refusal itself carries nothing more */>{t('perm.refused', { name: c.name })}</Band> : null}{frozen ? <Band size="table" /* noDetails: why the rules can't be changed here, not a rejection */>{readOnly}</Band> : null}{bands}</> } : {})}
      >
        {/* Each part keeps its place in this list, so the cards (and the people panel in one of them) are never
            remounted when a part before them comes or goes. */}
        {failed && !refused ? <ErrorState size="compact" title={t('acc.error')} error={q.error} onRetry={() => void refreshAccess()} /> : null}
        {!failed && rules && mode && (mode.kind === 'advanced' || (brief && !choosing)) ? (
          <>
            <WhoList rules={asOne ?? rules} label={t('acc.adv.groups')} me={ip} from={known.sources} beside={besideIt === 'no' ? 'no' : 'may'} scripts={scripts} when={soon ? 'soon' : (asOne ?? rules).proxyOff ? 'off' : 'now'} />
            {replaceOn && brief ? <p>{t('acc.rep.help')}</p> : null}
            {replaceOn || mode.kind !== 'advanced' ? null : (
              <Advanced
                rules={rules}
                soon={soon}
                why={mode.why}
                // The Hub's own choice, and only the project's rules keep it from being changed here.
                ours={modeOf(rules, 'no').kind !== 'advanced'}
                project={whole ? whole.project : project ?? 'unknown'}
                {...(isWhole && asOne ? { counted: true, off: asOne.proxyOff } : {})}
                frozen={frozen}
                row={projectRow}
                {...(canReplace ? { onReplace: () => { setSent(null); setNotReady(null); pickedNow.current = true; setReplacing(true); }, isDisabled: choicesOff } : {})}
                {...(!headAsk ? { ask: { open: agentAsk.open, off: agentAsk.action.disabledReason } } : {})}
              >
                {projectSet && shownDoc ? (
                  <AccessProject
                    name={c.name}
                    doc={shownDoc}
                    rules={rules}
                    own={ownNow}
                    offer={offerUse && !frozen}
                    note={useNote}
                    busy={useReading || clear.busy}
                    isDisabled={projectBusy}
                    onUse={() => void pressUse()}
                  />
                ) : null}
              </Advanced>
            )}
          </>
        ) : null}
        {choosing ? (
          <ChoiceCards<Choice>
            joined
            label={t('acc.choice')}
            value={choice}
            onChange={(v) => { touched.current = true; setChoice(v); setSent(null); setIpMoved(false); setNotReady(null); }}
            isDisabled={choicesOff}
            options={ordered<ChoiceCard<Choice>>([
              { value: 'anyone', icon: 'globe', picture: 'web', name: t('acc.anyone'), line: t(brief ? 'acc.anyoneBrief' : 'acc.anyoneHelp'), ...(brief ? {} : { cue: openCue }), flag: flag('anyone') },
              // The address, and how this choice can lock the person out, sit inside its card while it is picked.
              { value: 'myIp', icon: 'ip', picture: 'home', name: t('acc.myIp'), line: t(brief ? 'acc.myIpBrief' : 'acc.myIpHelp'), flag: flag('myIp'), detail: <><MyIp q={me} brief={brief} />{timersNote}</> },
              // The list sits inside its card while it is picked; nothing is sent until Save and its confirm.
              {
                value: 'ips',
                icon: 'filter',
                picture: 'list',
                name: t('acc.ips'),
                line: t(brief ? 'acc.ipsBrief' : 'acc.ipsHelp'),
                flag: flag('ips'),
                detail: <><IpsList value={listText} isDisabled={choicesOff} onChange={(up) => { touched.current = true; ipsPress.current++; setIpsReading(false); setTyped((cur) => up(cur ?? ipsText(holdsNow))); setSent(null); }} />{timersNote}</>,
              },
              // The people and key links sit inside their card: each add or removal there asks and saves by itself. They
              // are added to a computer that is closed already, so they replace nothing in one go.
              ...(replaceOn || (behind && replacing) ? [] : [{ value: 'people' as const, icon: 'key' as const, picture: 'key' as const, name: t('acc.people'), line: t(brief ? 'acc.peopleBrief' : 'acc.peopleHelp'), flag: flag('people'), detail: panel ? <>{panel}{timersNote}</> : timersNote, detailWide: true }]),
              { value: 'private', icon: 'lock', picture: 'lock', name: t('acc.private'), line: t(brief ? 'acc.privateBrief' : 'acc.privateHelp'), flag: flag('private'), detail: timersNote ?? undefined },
            ])}
          />
        ) : null}
        {cardsOn && !(frozen && !choosing) ? (
        <Ways on={brief && !choosing} first={<Button ref={changeButton} variant="primary" onPress={() => { pickedNow.current = true; setPicking(true); }}>{t('acc.pick')}</Button>}>
        {sitesOn ? (
          <SitesPart
            brief={brief}
            only={!choosing}
            waits={choicesOff && !frozen ? t('acc.change.busy') : undefined}
            sites={sites}
            now={sitesNow}
            known={known}
            onComputer
            isDisabled={choicesOff || sitesFixed}
            onChange={(next) => { touched.current = true; setSitesEdit(next); setSent(null); setNotReady(null); }}
            asked={askedPort}
            onAsked={() => setAskedPort(null)}
          />
        ) : null}
        </Ways>
        ) : null}
        {back ? <Row><Button chip={false} onPress={back}>{t('acc.pick.back')}</Button></Row> : null}
        {saveRow ? (
          <SaveRow>
            <FormFooter
              dirty={edited || ipElsewhere || rowOutcome || replaceOn}
              submitDisabled={anyHeld || doc === null}
              busy={set.busy || ipsReading}
              outcome={set.held || stale || notBack ? undefined : set.outcome}
              error={stale || notBack ? undefined : refusal(set.outcome)}
              onCheck={checkAgain}
              submitLabel={t('acc.save')}
              // Nothing to discard when the pick is the stored one and only the person's address moved.
              {...(edited || rowOutcome || replaceOn ? { onDiscard: discard } : {})}
              {...(ipElsewhere ? { reason: t('acc.ipNew') } : fix ? { reason: fix } : {})}
              onSubmit={() => {
                if (!want || !doc || !rules) return;
                setNotReady(null);
                if (want.kind === 'ips') void askIps(want, rules.version);
                // Only my IP over other addresses: the confirm names the ones that go.
                else if (want.kind === 'myIp') void askMyIp(want, rules.version);
                else setAsking({ want, from: rules.version });
              }}
            />
          </SaveRow>
        ) : null}
      </AnatomySection>
      <AskAgentDrawer ask={agentAsk} />
      <ConfirmDialog sign="shield" overlayId="computers-access-confirm"
        isOpen={asking !== null && !replaceOn}
        onOpenChange={(o) => !o && setAsking(null)}
        title={t('acc.confirm.title', { name: c.name })}
        body={askText}
        // What else the change does, one row each: the websites that open and close to everyone, the addresses and the
        // people or keys that go, and the caller's own address when the list leaves it out (or it can't be told).
        consequences={askLines.length ? askLines : undefined}
        confirmIcon="lock"
        confirmLabel={t('acc.confirm.go')}
        onConfirm={() => { if (asking) void save(asking.want, asking.from); }}
      />
      <ReplaceConfirm
        ask={asking && replaceOn && rules && doc ? { before: rules, body: doc, lines: [...askIpLines, askText] } : null}
        name={c.name}
        project={false}
        me={ip}
        from={known.sources}
        onClose={() => setAsking(null)}
        onConfirm={() => { if (asking) void save(asking.want, asking.from); }}
      />
      <ConfirmDialog sign="shield" overlayId="computers-access-held-dismiss-1"
        isOpen={askSet}
        onOpenChange={(o) => !o && setDismissing(null)}
        title={t('acc.held.dismissTitle')}
        body={t('acc.held.dismissBodyOn', { name: c.name })}
        confirmIcon="x"
        confirmLabel={t('acc.held.dismissGo')}
        onConfirm={() => { if (!askSet) return; setDismissing(null); setSent(null); void dismissShown(); }}
      />
      <ConfirmDialog sign="shield" overlayId="computers-access-project-use"
        isOpen={useAsk !== null}
        onOpenChange={(o) => !o && setUseAsk(null)}
        title={t('acc.proj.use.confirm.title', { name: c.name || tp('computer.this') })}
        body={useAsk ? t('acc.proj.use.confirm.body', { name: c.name || tp('computer.thisStart'), project: projectRow?.name ?? t('acc.proj.itsProject'), summary: summaryText(useAsk.doc, t) }) : ''}
        confirmIcon="lock"
        confirmLabel={t('acc.proj.use.confirm.go')}
        onConfirm={() => { if (useAsk) void confirmUse(useAsk); }}
      />
      <ConfirmDialog sign="shield" overlayId="computers-access-held-dismiss-2"
        isOpen={askClear}
        onOpenChange={(o) => !o && setDismissingClear(null)}
        title={t('acc.held.dismissTitle')}
        body={t('acc.held.dismissBodyOn', { name: c.name })}
        confirmIcon="x"
        confirmLabel={t('acc.held.dismissGo')}
        onConfirm={() => { if (!askClear) return; setDismissingClear(null); setCleared(null); sends.current++; setHeldReadAt(null); void clear.dismiss(); }}
      />
      <ConfirmDialog sign="shield" overlayId="computers-access-held-dismiss-3"
        isOpen={askStep}
        onOpenChange={(o) => !o && setDismissingStep(null)}
        title={t('acc.held.dismissTitle')}
        body={t('acc.held.dismissBodyOn', { name: c.name })}
        confirmIcon="x"
        confirmLabel={t('acc.held.dismissGo')}
        onConfirm={() => { if (!askStep) return; setDismissingStep(null); void step.dismissShown(); }}
      />
    </>
  );
}

/** The rules read as the choice that was sent (Only these IPs: exactly the ranges sent), its open websites included; rules
 *  put back read as they did before. */
function reads(rules: AccessRules, mode: AccessMode, want: Want): boolean {
  return want.kind === 'restore' ? rulesPrint(rules) === want.print : readsAs(mode, asRead(want));
}

/** The choice and version a held write was sent with (its identity), or null for one recorded without them. */
function wantOf(i: Record<string, unknown>): { want: Want; from: number } | null {
  const from = typeof i.from === 'number' ? i.from : null;
  if (from === null) return null;
  const sites = i.sites === undefined ? [] : sitesFromKeys(i.sites);
  if (!sites) return null;
  const withSites = sites.length ? { sites } : {};
  if (i.want === 'anyone') return { want: { kind: 'anyone' }, from };
  if (i.want === 'private') return { want: { kind: 'private', ...withSites }, from };
  if (i.want === 'people') return { want: { kind: 'people', sites }, from };
  if (i.want === 'restore' && typeof i.print === 'string') return { want: { kind: 'restore', print: i.print }, from };
  if (i.want === 'myIp' && typeof i.ip === 'string') return { want: { kind: 'myIp', ip: i.ip, ...withSites }, from };
  const ranges = i.want === 'ips' ? heldRanges(i.ips) : null;
  if (ranges) return { want: { kind: 'ips', ranges, ...withSites }, from };
  return null;
}

/** Which held write the band names (its identity's `want`); 'other' for one recorded without it. */
function heldKind(i: Record<string, unknown>): 'anyone' | 'myIp' | 'ips' | 'private' | 'other' {
  return i.want === 'anyone' || i.want === 'myIp' || i.want === 'ips' || i.want === 'private' ? i.want : 'other';
}

type T = ReturnType<typeof useStrings<typeof strings>>;

// Agent starts by question (a computer's id, or 'all' with the account and realm), kept outside any drawer or button so closing and reopening
// never forgets one: while a start is out, or may have reached the Agent (unknown), no second one goes for the same
// question. The kit holds only a start its panel has not taken yet.
interface AskState { busy: boolean; outcome: AskStartOutcome | null }
const IDLE: AskState = { busy: false, outcome: null };
const asks = new Map<string, AskState>();
// Change requests that may have reached the Agent, by computer (useChangeWatch below).
const watches = new Map<string, { from: number; until: number }>();
const askWatchers = new Set<() => void>();
// Session-owned: the account's end (core's auth purge) forgets every start and every watch, and a start still out
// then (its epoch) writes nothing back, so the next session inherits neither.
let askEpoch = 0;
let askPurgeHooked = false;
function hookAskPurge(): void {
  if (askPurgeHooked) return;
  askPurgeHooked = true;
  try {
    onAuthPurge(() => {
      askEpoch++;
      asks.clear();
      watches.clear();
      for (const w of askWatchers) w();
    });
  } catch {
    /* a unit test's partial @core mock has no purge; the app's core always does */
  }
}
function setAsk(key: string, v: AskState) {
  hookAskPurge();
  asks.set(key, v);
  for (const w of askWatchers) w();
}
/** A writer of one start's record, bound to the session it began in: after the account's end it writes nothing. */
function askWriter(): (key: string, v: AskState) => boolean {
  const epoch = askEpoch;
  return (key, v) => {
    if (epoch !== askEpoch) return false;
    setAsk(key, v);
    return true;
  };
}
const watchAsks = (w: () => void) => {
  askWatchers.add(w);
  return () => { askWatchers.delete(w); };
};
/** Tests only: forget every start and every watch after a change request. */
export function resetAccessAsks(): void {
  asks.clear();
  watches.clear();
  resetAskAgentForTests();
  for (const w of askWatchers) w();
}
/** Tests only: the session-owned records as a start, its late answer and a change request write them. */
export const accessAskTesting = {
  start: (key: string) => { setAsk(key, { busy: true, outcome: null }); return askWriter(); },
  ask: (key: string): AskState | undefined => asks.get(key),
  watch: (id: string, until: number) => setWatch(id, { from: 1, until }),
  watched: (id: string) => watches.get(id),
};


/** One Agent start per question through the kit's startAgentConversation (a NEW conversation), with its unknown-outcome line. A start that may
 *  have reached the Agent says so, never "not sent"; pressing again then opens the Agent panel instead of asking twice. */
function useAskStart(key: string, source: string) {
  const dock = useAskDock();
  const state = useSyncExternalStore(watchAsks, () => asks.get(key) ?? IDLE, () => IDLE);
  // False when no new start may go: one may have reached the Agent (its panel opens instead) or one is still out.
  // A button that reads before it starts asks this first, so that read never stands between the press and the panel.
  const ready = () => {
    const now = asks.get(key) ?? IDLE;
    if (now.outcome === 'unknown') {
      dock.open();
      return false;
    }
    return !now.busy;
  };
  // Each start names its computer (the conversation's tools act on the computer it is bound to, so never the one
  // shown elsewhere) and may watch its outcome: onOut runs when it was sent or may have been.
  const start = (q: AgentQuestion, o: { computer?: Computer; onOut?: () => void } = {}) => {
    if (!ready()) return;
    setAsk(key, { busy: true, outcome: null });
    const write = askWriter();
    // 'unknown' may later become 'sent' (the kit tells each change); it is never sent again either way.
    startAgentConversation({
      ...q,
      ...(o.computer ? { computer: o.computer } : {}),
      source,
      onStart: (out) => {
        if (!write(key, { busy: out === 'unknown', outcome: out === 'sent' ? null : out })) return;
        if (out !== 'notSent') o.onOut?.();
      },
    });
  };
  return { ready, start, outcome: state.outcome };
}

/** After a request may have reached the Agent: what a fresh read shows, and the watch line with Check now. */
function AgentFollow({ id, version, moved, watching }: { id: string; version: number | null; moved: boolean; watching: boolean }) {
  const t = useStrings(strings);
  return (
    <>
      {moved && version !== null ? (
        <Band tone="neutral" size="table" /* noDetails: what a fresh read of the rules shows after an Agent request */ actions={<Button size="sm" variant="ghost" onPress={() => seenChange(id, version)}>{t('acc.change.seen')}</Button>}>
          {t('acc.change.moved')}
        </Band>
      ) : null}
      {watching ? (
        <Band tone="neutral" size="table" /* noDetails: says the drawer reads the rules again, no rejection */ actions={<Button size="sm" variant="ghost" onPress={() => void refreshAccess()}>{t('acc.change.check')}</Button>}>
          {t('acc.change.watching')}
        </Band>
      ) : null}
    </>
  );
}

/** "Explain with the Agent" on a project's Permissions: a NEW conversation started with the project document
 *  as read and each computer shown with whether it has rules of its own (access.logic.ts projectSnapshotOf), every
 *  credential left out and every id masked. Bound to no computer. */
export function useExplainProject(project: Project | null, rules: AccessRules | undefined, computers: readonly ProjectSnapshotComputer[]): { action?: ActionSpec; notice: ReactNode } {
  const t = useStrings(pageStrings);
  const ta = useStrings(strings);
  const ask = useAskStart(`p:${project?.id ?? ''}`, t('pp.ov.explainSource'));
  const note = askNote(ask.outcome, false);
  return {
    // Offered once the project's rules are read: the Agent is started with them, never with a guess.
    ...(project && rules ? { action: { id: 'explain', label: t('pp.ov.explain'), icon: 'sparkle', onPress: () => { const names = { title: ta('acc.agent.projectTitle', { name: maskSeenIds(project.name) }), contextLabel: ta('acc.agent.projectContext', { count: computers.length }) }; ask.start({ ...explainProjectStart(project.name, rules, computers, askStartRoom(names)), ...names }); } } } : {}),
    // How the Agent start went, only once there is something to say.
    notice: note ? <Band tone={note === 'unknown' ? 'warn' : 'neutral'} size="table" /* noDetails: how a start went, not a rejection */>{ta(`acc.explain.${note}`)}</Band> : null,
  };
}

// After a change request may have reached the Agent (sent, or unknown: either may lead to writes), the drawer reads
// the rules again every few seconds while it is open, and when the window comes back, for a while. `from` is the
// version the request was made on; the band says when the rules read newer. Module level, so closing and reopening
// the drawer keeps watching.
const WATCH_EVERY_MS = 4000;
const WATCH_FOR_MS = 15 * 60_000;
function setWatch(id: string, v: { from: number; until: number }) {
  hookAskPurge();
  watches.set(id, v);
  for (const w of askWatchers) w();
}
/** The band's OK: the rules as now read are seen; watching goes on (the Agent may write again). */
/** A watch's time is up: it goes (only that watch, not a newer one), so nothing reads or says it any more. */
function endWatch(id: string, until: number) {
  if (watches.get(id)?.until !== until) return;
  watches.delete(id);
  for (const w of askWatchers) w();
}
function seenChange(id: string, version: number) {
  const w = watches.get(id);
  if (w) setWatch(id, { ...w, from: Math.max(w.from, version) });
}
function useChangeWatch(id: string, isOpen: boolean) {
  const w = useSyncExternalStore(watchAsks, () => watches.get(id), () => undefined);
  const live = !!w && isOpen;
  const until = w?.until ?? 0;
  useEffect(() => {
    if (!live) return;
    const left = until - Date.now();
    if (left <= 0) {
      endWatch(id, until);
      return;
    }
    const read = () => void refreshAccess();
    const every = setInterval(read, WATCH_EVERY_MS);
    const offFocus = hostEnv().onLifecycle('focus', read);
    // The effect re-runs once the watch goes, and its cleanup stops the reads.
    const end = setTimeout(() => endWatch(id, until), left);
    return () => {
      clearInterval(every);
      clearTimeout(end);
      offFocus();
    };
  }, [id, live, until]);
  return w;
}

/** The list-wide start's key: one per account and realm. */
function useExplainAllKey(): string {
  const core = useCore();
  return `all:${core.account ?? ''}\n${core.realm}`;
}

/** The computer the list-wide Explain names. It needs a computer to ask on: with "All computers" in the top bar none is
 *  current, and the kit would refuse at once ("didn't reach the Agent"). Then the first running
 *  computer listed asks (any agent answers from the snapshot alone; only a running one can), and the kit shows it
 *  everywhere, as a computer's own Explain does. A current computer: null (useExplainAll names it). None running: null,
 *  and the kit's honest refusal stands. */
export function explainAllComputer<T extends Computer>(computers: readonly T[], hasCurrent: boolean): T | null {
  if (hasCurrent) return null;
  return pickComputer(computers.filter((c) => computerState(c.status) === 'running'), { remembered: null });
}

/** Ask the Agent in the access drawer, a step of the drawer: Explain (the rules as read, every
 *  credential left out and every id masked, access.logic.ts explainStart; the Agent answers only from them and the rules
 *  shown here win) and "Tell the Agent what you want" (changeStart; a request that is too long, or holds what looks
 *  like a password or key, is never sent). The Agent changes the rules only through its own tools, each write approved
 *  by the person in the Agent panel; after a request may have reached it, the drawer reads the rules again
 *  (useChangeWatch). Asked on this computer. */
function useAccessAsk(c: Computer, rules: AccessRules | null | undefined, project: ProjectRules, after: ReactNode, busy: string | undefined) {
  const t = useStrings(strings);
  const x = rules ? { rules, project } : null;
  // How the question names itself in the Agent panel: its one-line request, and what its context is. Both are sent with it,
  // to the agent of this very computer, so they say "this computer". The drawer itself shows its name.
  const shownName = maskSeenIds(c.name);
  const names = { title: t('acc.agent.oneTitle'), contextLabel: t('acc.agent.oneContext') };
  const room = askStartRoom(names);
  return useAskAgent({
    askKey: `access:${c.id}`,
    subject: t('acc.agent.subject', { name: c.name }),
    source: t('acc.explainSource'),
    computer: c,
    request: { title: names.title, summary: t('acc.agent.oneSummary'), text: EXPLAIN_QUESTION, textKind: 'prose' },
    // What the Agent reads, in the parts a person reads it in: how the rules combine (sentences), then the documents (a
    // listing). Display only: Explain sends the snapshot itself.
    ...(x
      ? {
          reads: snapshotParts(explainStart(x, room).context).map((part): AgentReadPart =>
            part.k === 'how'
              ? { id: 'how', title: t('acc.agent.partHow'), text: part.text, kind: 'prose' }
              : { id: 'rules', title: t('acc.agent.partRules', { name: shownName }), text: part.text, kind: 'data' },
          ),
          readsNote: t('acc.agent.left'),
        }
      : { disabledReason: t('acc.explain.unread') }),
    explain: { run: (send) => send(x ? { ...explainStart(x, room), ...names } : null) },
    tell: {
      label: t('acc.change'),
      description: t('acc.changeHelp'),
      ...(busy ? { disabledReason: busy } : {}),
      check: (text) => {
        const problem = changeProblem(text);
        if (problem === 'empty') return null;
        if (problem === 'long' || problem === 'secret') return { problem: t(`acc.change.${problem}`, { max: CHANGE_MAX }) };
        // The Agent panel shows the person's words as the request when they are one line of at most ASK_LABEL_MAX
        // characters (else no title); the snapshot is its context.
        const tell = { contextLabel: names.contextLabel };
        const q = x ? changeStart(text, x, askStartRoom(tell)) : null;
        return q ? { q: { ...q, ...tell } } : null;
      },
    },
    // The outcome callback is the press's (its rules): the watch starts from the version the request was made on.
    onOutcome: (o, kind) => {
      if (kind !== 'tell' || o === 'notSent' || !rules) return;
      const was = watches.get(c.id);
      setWatch(c.id, { from: Math.max(rules.version, was?.from ?? rules.version), until: Date.now() + WATCH_FOR_MS });
    },
    after,
  });
}

/** Ask the Agent on the Computers list: its own drawer, Explain first. Explain reads the first
 *  EXPLAIN_ALL_MAX computers' rules fresh and starts one Agent conversation with all of them (access.logic.ts
 *  realmSnapshotOf, bounded); the snapshot says how many computers were not read, and a computer whose rules could not
 *  be read is named as such, never guessed. Asked on the current computer, else the first running one listed
 *  (explainAllComputer). */
export function useExplainAll(computers: readonly Computer[]): AskAgent {
  const t = useStrings(strings);
  const key = useExplainAllKey();
  const shown = computers.slice(0, EXPLAIN_ALL_MAX);
  // The press pins its list: the question describes the computers the press saw, under the key and fallback it sent with.
  const [pending, setPending] = useState<{ at: number; key: string; send: (q: AgentQuestion | null) => void; list: readonly Computer[]; skipped: number } | null>(null);
  // Whether the drawer shows now, as this render sees it: the read's end checks it (and the key) before it sends, so a
  // read that ends in the same commit as the close or the key change sends nothing.
  const openNow = useRef(false);
  // While the drawer shows, the rules are read so it can list what the Agent will read, part by part; the press still
  // reads them again and sends what they say then.
  const [open, setOpen] = useState(false);
  const many = useAccessMany((pending?.list ?? shown).map((c) => c.id), pending !== null || open);
  const skippedNow = computers.length - shown.length;
  // How the question names itself in the Agent panel (sent with it), for the list a press or the drawer reads.
  const namesFor = (count: number) => ({ title: t('acc.agent.allTitle'), contextLabel: t('acc.agent.allContext', { count }) });
  const itemsOf = (list: readonly Computer[]): RealmItem[] => list.map((c, n) => {
    const rq = many.rules[n];
    const sq = many.scope[n];
    const rules = rq && !rq.isError && rq.fetchStatus !== 'paused' ? (rq.data?.[c.id] ?? null) : null;
    const sv = sq && !sq.isError && sq.fetchStatus !== 'paused' ? sq.data?.[c.id] : undefined;
    const project: ProjectRules = projectRulesOf(c.proxy_permissions_scope) === 'yes' ? 'yes' : (sv ?? 'unknown');
    return { name: c.name, rules, project };
  });
  useEffect(() => {
    if (!pending) return;
    const done = (x: { isError: boolean; fetchStatus: string; dataUpdatedAt: number }) => x.isError || x.fetchStatus === 'paused' || x.dataUpdatedAt >= pending.at;
    if (!openNow.current || pending.key !== key) {
      setPending(null);
      return;
    }
    if (!many.rules.every(done) || !many.scope.every(done)) return;
    const names = namesFor(pending.list.length);
    const items = itemsOf(pending.list);
    setPending(null);
    pending.send({ ...explainAllStart(items, pending.skipped, askStartRoom(names)), ...names });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- namesFor and itemsOf read this render's strings and reads
  }, [pending, many, key]);
  // What the drawer lists while it shows: the snapshot as the rules read now, in the parts a person reads it in. Until
  // every rule is read the list says so, in one row, and never shows a part of a snapshot.
  // A read still running (a reopen refetching an earlier answer) is not settled: the list never says "Read just now" over it.
  const settled = (x: { isError: boolean; fetchStatus: string; isPending?: boolean; data?: unknown }) =>
    x.isError || x.fetchStatus === 'paused' || (x.fetchStatus === 'idle' && x.data !== undefined);
  const readNow = open && !pending && shown.length > 0 && many.rules.every(settled) && many.scope.every(settled);
  const reads: AgentReadPart[] = readNow
    ? realmSnapshotParts(explainAllStart(itemsOf(shown), skippedNow, askStartRoom(namesFor(shown.length))).context).map((part, n) => ({
        id: `${part.k}:${n}`,
        title: part.k === 'how' ? t('acc.agent.partHow') : part.k === 'left' ? t('acc.agent.partLeft') : t('acc.agent.partRules', { name: part.name ?? '' }),
        text: part.text,
        // How the rules combine and what was left out are sentences; a computer's rules are a listing.
        kind: part.k === 'computer' ? 'data' : 'prose',
      }))
    : [{ id: 'reading', title: t('acc.agent.allContextRow', { count: shown.length }), note: shown.length > 0 ? t('acc.agent.reading') : undefined }];
  // The window stands over all computers, where "the computer shown now" says nothing: the current one is named too.
  const current = useCurrentComputer()?.container.id;
  const on = computers.find((c) => c.id === current) ?? explainAllComputer(computers, current !== undefined);
  const ask = useAskAgent({
    askKey: key,
    subject: t('acc.agent.allSubject'),
    source: t('acc.explainAllSource'),
    ...(on ? { computer: on } : {}),
    request: { title: t('acc.agent.allTitle'), summary: t('acc.agent.allSummary'), text: EXPLAIN_ALL_QUESTION, textKind: 'prose' },
    reads,
    readsNote: skippedNow > 0 ? `${t('acc.agent.allReads')} ${t('acc.agent.allSkipped', { count: shown.length, skipped: skippedNow })}` : t('acc.agent.allReads'),
    ...(shown.length === 0 ? { disabledReason: t('acc.agent.none') } : {}),
    explain: {
      busy: pending !== null,
      run: (send) => {
        if (pending || shown.length === 0) return;
        setPending({ at: Date.now(), key, send, list: shown, skipped: computers.length - shown.length });
        void refreshAccess();
      },
    },
  });
  // Layout effects run before the passive ones of the same commit: the read's end above sees this commit's open state.
  useLayoutEffect(() => {
    openNow.current = ask.isOpen;
    setOpen(ask.isOpen);
  }, [ask.isOpen]);
  // A pending read ends with its drawer or its key: it never starts a conversation the user has left.
  useEffect(() => {
    if (!ask.isOpen) setPending(null);
  }, [ask.isOpen]);
  useEffect(() => {
    setPending(null);
  }, [key]);
  return ask;
}

type NowKey = 'acc.now.anyone' | 'acc.now.myIp' | 'acc.now.ips' | 'acc.now.ipsMany' | 'acc.now.private' | 'acc.now.cut' | 'acc.now.cutMyIp' | 'acc.now.cutIps' | 'acc.now.peopleMyIp' | 'acc.now.peopleIps' | 'acc.now.people' | 'acc.now.advanced'
  | 'acc.now.sites' | 'acc.now.rest.myIp' | 'acc.now.rest.ips' | 'acc.now.rest.ipsMany' | 'acc.now.rest.people' | 'acc.now.rest.private';

/** Who can open the rest, beside websites open to everyone; null for a cut add, which keeps its own sentence (it says who
 *  still gets in, and why). */
function restLine(mode: AccessMode, t: (k: NowKey, v?: Record<string, string>) => string, mine: boolean): string | null {
  if (mode.kind === 'myIp' && mine) return t('acc.now.rest.myIp');
  if (mode.kind === 'myIp') return t('acc.now.rest.ips', { ips: mode.ip });
  if (mode.kind === 'ips' && mode.entries.length > NOW_IPS_NAMED) return t('acc.now.rest.ipsMany', { n: String(mode.entries.length) });
  if (mode.kind === 'ips') return t('acc.now.rest.ips', { ips: mode.entries.map((e) => shownRange(e.range)).join(', ') });
  if (mode.kind === 'private') return t('acc.now.rest.private');
  if (mode.kind === 'people' && !mode.unfinished && !mode.myIp) return t('acc.now.rest.people');
  return null;
}

/** The verdict's sentence: what holds now, from the rules as read. With websites open to everyone it says both halves:
 *  what everyone can open (`sites`, named), then who can open the rest. `mine`: the one address let in is the one the
 *  person uses now. */
export function nowLine(mode: AccessMode, t: (k: NowKey, v?: Record<string, string>) => string, on: { sites?: string; mine?: boolean } = {}): string {
  const whole = wholeLine(mode, t);
  return sitesIn(mode).length > 0 && on.sites ? `${t('acc.now.sites', { sites: on.sites })} ${restLine(mode, t, on.mine === true) ?? whole}` : whole;
}

/** The plain cases in one short sentence with the computer's name; undefined: nowLine says it (websites open besides, an add
 *  that stopped partway, rules of another kind). An address is never "only you": others on the same connection share it. */
function shortNow(mode: AccessMode, t: T, name: string, ip: string | null | undefined): string | undefined {
  if (sitesIn(mode).length > 0) return undefined;
  if (mode.kind === 'anyone') return t('acc.short.anyone', { name });
  if (mode.kind === 'private') return t('acc.short.private', { name });
  if (mode.kind === 'myIp') return t(mode.ip === ip ? 'acc.short.myIp' : 'acc.short.ips', { name, ip: mode.ip, ips: mode.ip });
  if (mode.kind === 'ips' && mode.entries.length <= NOW_IPS_NAMED) return t('acc.short.ips', { name, ips: mode.entries.map((e) => shownRange(e.range)).join(', ') });
  return undefined;
}

/** The sign of each choice, the same on its card and beside the answer. */
const CHOICE_SIGN: Record<Choice, PixelSignName> = { anyone: 'web', myIp: 'home', ips: 'list', people: 'key', private: 'lock' };

interface Said { say: string; sign: PixelSignName; unsure?: string | undefined; next?: string | undefined }

/** The answer: who can open the programs, in one sentence, from the rules as read. A document none of the choices holds is
 *  said by what its own groups and its default let in, never more: with rules of the project beside it `unsure` says that
 *  these alone don't settle it. Scripts on visits let nobody in, so they leave the sentence as it is. */
export function sayWho(stored: AccessRules, mode: AccessMode, project: ProjectRules, on: { t: T; name: string; ip: string | null; sites: (m: AccessMode) => string }): Said {
  const { t, name } = on;
  const rules = counted(stored);
  const m = mode.kind === 'advanced' ? modeOf({ ...rules, hooks: 0 }, project) : mode;
  // Who is kept out is said only of rules this page makes itself, with nothing beside them that it doesn't know.
  if (m.kind !== 'advanced' && isPlain(rules)) {
    return {
      say: shortNow(m, t, name, on.ip) ?? nowLine(m, t, { sites: on.sites(m), mine: m.kind === 'myIp' && m.ip === on.ip }),
      // A website open to everybody is what counts first, whoever opens the rest.
      sign: sitesIn(m).length > 0 || (m.kind === 'people' && m.open) ? 'web' : CHOICE_SIGN[m.kind],
      ...(mode.kind === 'advanced' && m.kind === 'anyone' ? { next: t('perm.why.trust') } : {}),
    };
  }
  if (rules.proxyOff) return { say: t('acc.say.off', { name }), sign: 'lock' };
  const theirs = project !== 'no';
  // Ranges of the project that are not told may hold anybody: never left unsaid where others are said to be kept out.
  const hidden = rules.groups.some((g) => g.rangeHidden && openedBy(rules, g.name) !== 'none');
  const unsure = project === 'yes' ? t('acc.say.projectToo') : project === 'unknown' ? t('acc.say.projectUnknown') : hidden ? t('acc.say.hidden') : undefined;
  // Everybody is let in already: the project's rules can only narrow that (a password, the addresses switched off).
  const open = project === 'yes' ? t('acc.say.openProject') : project === 'unknown' ? t('acc.say.openUnknown') : undefined;
  // What anybody at all gets, by an open default or by a group of every address: that comes first. Only every program alike
  // is "can open its programs"; anything refused, or open one by one, is a part.
  const doc = rules.inherits && !theirs ? { ...rules, allowByDefault: true } : rules;
  const anybody = allFor(doc, null);
  if (getsIn(anybody)) {
    if (anybody.other.is !== 'all' || anybody.named.some((x) => x.v.is === 'none' || x.v.is === 'some')) return { say: t('acc.say.part', { name }), sign: 'web', unsure: rules.allowByDefault ? open : theirs ? unsure : undefined };
    const asks = anybody.named.some((x) => x.v.is === 'asks');
    return { say: t(asks ? 'acc.say.anyoneAsks' : 'acc.short.anyone', { name }), sign: 'web', unsure: open, next: t('perm.why.trust') };
  }
  if (rules.groups.length === 0 && rules.grants.length === 0 && project === 'yes') return { say: t('acc.say.project', { name }), sign: 'projects', ...(rules.inherits ? {} : { unsure }) };
  // Groups can overlap in ways this page doesn't work out: the rules stand below, and nobody is said to be kept out.
  return { say: t('acc.say.rules', { name }), sign: 'list', unsure };
}

/** Who can open the programs, all of them alike. */
function wholeLine(mode: AccessMode, t: (k: NowKey, v?: Record<string, string>) => string): string {
  if (mode.kind === 'anyone') return t('acc.now.anyone');
  if (mode.kind === 'myIp') return t('acc.now.myIp', { ip: mode.ip });
  // A short list is named; a longer one is counted (the list itself is under the choice).
  if (mode.kind === 'ips') return mode.entries.length <= NOW_IPS_NAMED ? t('acc.now.ips', { ips: mode.entries.map((e) => shownRange(e.range)).join(', ') }) : t('acc.now.ipsMany', { n: String(mode.entries.length) });
  if (mode.kind === 'private') return t('acc.now.private');
  // A cut add may leave everyone else still let in: then the line says so (the band below says why).
  if (mode.kind === 'people') {
    if (mode.unfinished && mode.open) return t('acc.now.anyone');
    // An entry a cut add left with nothing to open is listed, and opens nothing: the line never says it can.
    const list = mode.listLeft === true;
    if (mode.entries.some((e) => e.programs.length === 0)) return t(list ? 'acc.now.cutIps' : mode.myIp ? 'acc.now.cutMyIp' : 'acc.now.cut');
    return t(list ? 'acc.now.peopleIps' : mode.myIp ? 'acc.now.peopleMyIp' : 'acc.now.people');
  }
  return t('acc.now.advanced');
}

/** How many addresses the verdict names before it counts them instead. */
const NOW_IPS_NAMED = 3;

/** Add my IP's read (kit IpAllowlistField): GET /ip through the page's myIp query, only when pressed. */
function useReadIp(): () => Promise<IpDetails | null> {
  return readIpFrom(useMyIp(false));
}

/** The list of Only these IPs (the computer's choice and the project rules tab's): the kit's one IPv4 list field, with
 *  Add my IP, every refused entry named with why, and what the choice can do to the person. Nothing is sent from here. */
export function IpsList({ value, onChange, isDisabled }: {
  value: string;
  onChange: (next: (cur: string) => string) => void;
  isDisabled: boolean;
}) {
  const t = useStrings(strings);
  const p = parseIps(value);
  // The caller's address is read only on a press of Add my IP (the page's one GET /ip read).
  const readIp = useReadIp();
  const problems = [...p.errors.map((e) => t(`acc.ips.err.${e.code}`, { entry: e.entry })), ...(p.tooMany ? [t('acc.ips.tooMany', { max: IPS_MAX })] : [])];
  return (
    <>
      <IpAllowlistField
        label={t('acc.ips.label')}
        description={t('acc.ips.help', { max: IPS_MAX })}
        multiline
        value={value}
        onChange={onChange}
        readIp={readIp}
        errorMessage={problems.length > 0 ? problems.join(' ') : undefined}
        isDisabled={isDisabled}
      />
      <QuietNote tip={<InfoTip text={t('acc.ips.lockout')} subject={t('acc.ips')} />}>{t('acc.ips.note')}</QuietNote>
    </>
  );
}

/** The address the Hoody API sees, with what Only my IP can and can't do from it (the project rules tab shows it too). */
export function MyIp({ q, brief = false }: { q: ReturnType<typeof useMyIp>; brief?: boolean }) {
  const t = useStrings(strings);
  const d = q.data;
  if (q.isPending && d === undefined && q.fetchStatus !== 'paused') return <Skeleton rows={2} variant="text" />;
  // A failed or waiting re-read keeps the earlier answer cached: it is not shown as the address in use now.
  if (!d || q.isError || q.fetchStatus === 'paused') return <ErrorState size="compact" title={t('acc.ipError')} error={q.error} onRetry={() => void q.refetch()} />;
  return (
    <>
      <IpInfo details={d} note={d.version === 4 ? (brief ? [t('acc.myIpHelp'), t('acc.ipNote'), t('acc.lockout')].join(' ') : t('acc.lockout')) : undefined} />
      {d.version === 4 ? (
        // The short warning stays visible. Address details also explain how to regain access.
        <QuietNote>
          {brief ? <><NeedsMark />{'\u2002'}{t('acc.ipBrief')}</> : `${t('acc.ipNote')} ${t('acc.ipShort')}`}
        </QuietNote>
      ) : (
        // An address the rule cannot take: the choice cannot let the person in from here, so this stays a warning.
        <Band tone="warn" size="table" /* noDetails: a warning about the address, not a rejection */>
          {d.version === 6 ? t('acc.ipv6', { ip: d.ip }) : `${t('acc.ipOdd', { ip: d.ip })} ${t('acc.ipNote')}`}
        </Band>
      )}
    </>
  );
}

/** Rules the choices can't change here, under the table of who can open what: what else decides, a line each with what it
 *  does, then why the choices are not offered, and the ways that do work: the Agent, replacing the rules as a whole
 *  (`onReplace`: only when the computer's own rules are what decides), the Hoody API. `ours`: the computer's own rules are
 *  one of the Hub's choices, and only its project's rules keep them from being changed here. */
function Advanced({ rules, soon, why, ours, project, counted: isCounted = false, off = false, row, frozen, onReplace, isDisabled = false, ask, children }: {
  rules: AccessRules;
  /** The project's own rules, under the same closed line. */
  children?: ReactNode;
  /** The rules are saved and not in force yet: until then the ones from before hold. */
  soon: boolean;
  why: readonly AdvancedWhy[];
  ours: boolean;
  project: ProjectRules;
  /** The table above holds the project's rules too. */
  counted?: boolean;
  /** The addresses are off, by the computer's own rules or the project's. */
  off?: boolean;
  /** The project, where this sign-in sees it: its rules open from here. */
  row: Project | null;
  /** Nothing can be changed at all (the band above says why). */
  frozen: boolean;
  onReplace?: () => void;
  isDisabled?: boolean;
  /** The Agent's own window; absent where the section's head has its button. */
  ask?: { open: () => void; off: string | undefined };
}) {
  const t = useStrings(strings);
  const [perms, setPerms] = useState(false);
  const lines: MarkedLine[] = [
    ...(why.includes('proxyOff') || off ? [{ id: 'off', sign: 'lock' as const, short: t('acc.adv.short.off'), title: t(soon ? 'acc.adv.off.soon' : 'acc.adv.off.title'), line: t(soon ? 'acc.adv.off.soonLine' : 'sum.off') }] : []),
    ...(project === 'yes' ? [{ id: 'project', sign: 'projects' as const, short: t('acc.adv.short.project'), title: row ? t('acc.proj.body', { project: row.name }) : t('acc.proj.bodyNoName'), line: t(isCounted ? 'acc.adv.projectIn' : 'sum.projectToo'), ...(row ? { action: <Button size="sm" onPress={() => setPerms(true)}>{t('acc.proj.open')}</Button> } : {}) }] : []),
    ...(project === 'unknown' ? [{ id: 'project', sign: 'projects' as const, short: t('acc.adv.short.project'), title: t('acc.adv.projectUnknown.title'), line: t('sum.projectUnknown') }] : []),
    ...(rules.hooks > 0 ? [{ id: 'hooks', sign: 'program' as const, short: t('acc.adv.short.hooks', { count: rules.hooks }), title: t('acc.adv.hooks.title', { count: rules.hooks }), line: t('acc.adv.hooks') }] : []),
    ours
      ? { id: 'why', sign: 'list' as const, short: t('acc.adv.short.ours'), title: t('acc.adv.ours.title'), line: t('acc.adv.ours') }
      : { id: 'why', sign: 'list' as const, short: t('acc.adv.short.why'), title: t('acc.now.advanced'), line: t(onReplace ? 'acc.adv.cantChange' : 'acc.adv.lede') },
  ];
  return (
    <>
      {/* Open where one of them changes the answer: the addresses switched off, a project whose rules the table doesn't hold. */}
      <MarkedLines title={t('acc.adv.more', { count: lines.length })} label={t('acc.adv.lines')} lines={lines} open={off || why.includes('proxyOff') || project === 'unknown' || (project === 'yes' && !isCounted)}>{children}</MarkedLines>
      <Ways on first={(
        <>
          {ask && !frozen ? (ask.off === undefined ? <Button variant="primary" onPress={ask.open}>{t('acc.adv.ask')}</Button> : <ReasonButton reason={ask.off}>{t('acc.adv.ask')}</ReasonButton>) : null}
          {onReplace ? <Button isDisabled={isDisabled} onPress={onReplace}>{t('acc.rep.go')}</Button> : null}
          <Link href={DOCS_PERMISSIONS}>{t('acc.adv.how')}</Link>
        </>
      )} />
      {row ? <ProjectPerms project={perms ? row : null} tab="rules" onClose={() => setPerms(false)} /> : null}
    </>
  );
}

/** The computers list's own word for a computer's access, as a sentence: what the tab says when the rules themselves
 *  can't be read with this sign-in. */
export function listedWord(state: ReturnType<typeof accessOf>['state'], tp: ReturnType<typeof useStrings<typeof pageStrings>>, t: T): string {
  const word = state === 'set' ? tp('access.word.set') : state === 'open' ? tp('access.word.open') : state === 'unchecked' ? tp('access.word.unchecked') : tp('access.word.unknown');
  return t('perm.listed', { word });
}

// Which reason the verdict gives when several hold: the one that decides most comes first.
const WHY_ORDER: readonly AdvancedWhy[] = ['proxyOff', 'project', 'rules', 'hooks', 'projectUnknown'];

/** Where the verdict's sentence comes from, one line. "Anyone" is either no rules at all or the computer's own stored
 *  choice; an add that stopped partway says so, never "chosen here". */
export function whyKey(mode: AccessMode, own: OwnState | undefined): 'perm.why.none' | 'perm.why.here' | 'perm.why.hereAnyone' | 'perm.why.unfinished' | `perm.why.${AdvancedWhy}` {
  if (mode.kind === 'anyone') return own === 'default' || own === 'applied' ? 'perm.why.hereAnyone' : 'perm.why.none';
  if (mode.kind === 'people' && mode.unfinished) return 'perm.why.unfinished';
  if (mode.kind !== 'advanced') return 'perm.why.here';
  return `perm.why.${WHY_ORDER.find((w) => mode.why.includes(w)) ?? 'rules'}`;
}

/** A project document's plain sentences as one line of text (the clear's confirm quotes them). */
function summaryText(rules: AccessRules, t: T): string {
  return summaryOf(rules, 'no', 'project').map((l) => t(l.key, l.vars)).join(' ');
}

/** The plain sentences of a document (summaryOf) as one line of text (a fact's value), the "off" warnings included. */
export function RulesSummaryText({ rules, project, subject = 'computer' }: { rules: AccessRules; project: ProjectRules; subject?: 'computer' | 'project' }) {
  const t = useStrings(strings);
  return <>{summaryOf(rules, project, subject).map((l) => t(l.key, l.vars)).join(' ')}</>;
}

/** `onLanded`: called when the opening became a move to the Permissions tab (the caller closes what it had open). */
export function AccessDrawer({ c, isOpen, onClose, onLanded }: { c: Computer; isOpen: boolean; onClose: () => void; onLanded?: () => void }) {
  const t = useStrings(strings);
  const go = useGo();
  const q = useComputers();
  // The page's own row of this computer (its name there is the one the page's address resolves). A list that could
  // not be read shows no computer on the page: the drawer it is.
  const row = q.isError || q.fetchStatus === 'paused' ? null : q.data ? (q.data.find((x) => x.id === c.id) ?? null) : undefined;
  // Decided once per opening: a drawer already open stays one when the list later gains the computer.
  const [as, setAs] = useState<{ id: string; drawer: boolean } | null>(null);
  const decided = as && as.id === c.id ? as : null;
  const [guard, setGuard] = useState({ busy: false, dirty: false });
  useEffect(() => {
    if (!isOpen) { setAs(null); return; }
    if (decided || row === undefined) return;
    if (row === null) { setAs({ id: c.id, drawer: true }); return; }
    onClose();
    onLanded?.();
    go(links.permissions(selOf(row)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening
  }, [isOpen, row === undefined ? 0 : row === null ? 1 : 2, c.id, decided]);
  // Until the list is read there is no telling which it is: nothing shows.
  if (!isOpen || !decided?.drawer) return null;
  return (
    <Drawer sign="shield" overlayId="computers-access" resizeKey="computers-access" isOpen onOpenChange={(o) => !o && onClose()} title={t('acc.title', { name: c.name })} size="md" busy={guard.busy} dirty={guard.dirty} {...(guard.busy ? {} : { guardParams: ['sel', 'tab'] })}>
      <AccessPanel key={c.id} c={c} onGuard={setGuard} brief={TABLE_FIRST} headAsk />
    </Drawer>
  );
}
