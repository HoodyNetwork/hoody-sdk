// "This computer is too old for this": the one way on, wherever that is said. A computer takes its server's programs when it
// starts, so a restart is enough most of the time.
//
// Contract, in plain words:
//   - `useRestartComputer` gives a place its words and its button; the place draws them in the frame, band or line it has.
//     `RestartFrame` is the whole frame of a page (an EmptyState). core/restart.ts keeps the journey, so it goes on while the
//     page behind it is replaced ("atlas is stopped") and is the same in every place that asks for the same computer.
//   - A restart asks first. After an unsent wait, Try again sends directly. A computer that is stopped has nothing to lose: it
//     gets Start, without a question.
//   - While it goes on the same button stays (busy), so the keyboard keeps its place; while nothing was sent yet it is Cancel. Then
//     `onReady` is called: the place reads again and opens what the person wanted.
//   - After a restart that changed nothing there is no second one: the server is what is old. Without the right to restart there
//     is no button either, and the words say who can.
//   - A place that names what it waits for (`needs`) notices a restart from elsewhere, also for a person who may not restart: core
//     looks by itself, and once more when the question is answered (offerRestart, beginRestart). The place then goes on as after its
//     own restart, and nothing is restarted a second time. After a wait without `needs`, core asks the server for the version.
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { askVersions, useVersionsAtOnce, CoreQueryProvider, useKnownVersion, knownVersion, noteBotTarget, useWorkAtRestart, laterVersion, type VersionFact, beginRestart, cancelRestart, checkRestart, followRestart, offerRestart, restartedSince, restartHeld, restartListed, restartNotNeeded, restartPressedAt, restartSentAt, restartServed, restartStarts, restartTaken, restartTaking, restartView, subscribeRestart, useCan, useCurrentComputer, type RestartOp, type Target } from '@core';
import { useShellData } from '../../shell/context';
import { followPageLink, usePageLink } from '../../shell/pageLinks';
import trackStrings from '../data/Track.strings.en.json';
import kitStrings from '../strings.en.json';
import shellStrings from '../../shell/strings.en.json';
import { chatTitle } from '../ask.pure';
import { Button } from '../controls/Button';
import { TextButton } from '../controls/Link';
import { RowNote } from '../data/Display';
import groupStrings from '../data/GroupNotes.strings.en.json';
import { ShellPicture, type ShellPictureKind } from '../drawings/ShellPicture';
import type { IconName, PxIconName } from '../icons';
import { Row, Stack } from '../layouts/Stack';
import { byLocale } from '../lang';
import { useGo } from '../nav';
import { ConfirmDialog } from '../overlays/Dialog';
import { Popover } from '../overlays/Popover';
import { useStrings } from '../strings';
import hintStrings from '../widgets/AgentHint.strings.en.json';
import { EmptyState } from './States';
import { stopOf, UpdateBand } from './UpdateBand';
import { ComputerWait } from './ComputerWait';
import { useGoodEnd } from './useGoodEnd';
import { waitGoesOn, waitingOf, type Waiting } from './waiting.pure';
import strings from './RestartComputer.strings.en.json';

/** How long a place has to open after the computer is back, before it counts as still too old. */
export const RESTART_SEEN_MS = 8_000;

export interface RestartComputerProps {
  /** Default: the top bar's computer. Without a name the top bar's list names it. */
  computer?: { id: string; name?: string };
  /** The computer's address; null while it is not known (no button then). Default: the top bar's computer, when it is this one. */
  target?: Target | null;
  /** The capability of GET /version this place waits for ('feeds'). Without one the place itself says whether it is enough. */
  needs?: string;
  /** The update the question was opened for, when the server announced one. */
  newest?: string;
  /** The computer is back. Everything read from it is read again by itself (core/restart.ts); this is for what the place has to do
   *  besides: a read of its own, or going on with what the person pressed. */
  onReady?: () => unknown;
  /** When the computer said so, for words that stay after it (a launch that failed, a refused press). A restart after that moment
   *  makes them past: "Try again" then, never "the server is too old". */
  saidAt?: number;
  /** The name of what works there now, where the place knows it already (a Bot in the middle of a reply): the question says so. */
  works?: string;
  /** `button`: a page's main action. `sm`: in a banner or a drawer. `row`: the same size in a row of a list, never the main color.
   *  `text`: on its own beside or under a reason. `sentence`: the same at the end of a sentence that wraps (a line, a band), where it
   *  must not make its line taller. `line`: the small button at the end of a line that names the computer: it says only "Restart", and
   *  the name where it is read out. */
  look?: 'button' | 'sm' | 'row' | 'line' | 'text' | 'sentence';
}

export interface RestartSays {
  /** ask: nothing was pressed, the place's own words stand. working: it goes on. ended: it did not help, or could not be done. */
  at: 'ask' | 'working' | 'ended';
  /** A title for a frame that has one, while it goes on. */
  title: string | null;
  /** The sentence that takes the place of the place's own; null: its own stands. */
  line: string | null;
  /** The button (and its question); null: there is none. */
  action: ReactNode;
  /** What a line says as a whole: the place's own words with what the restart does, or why there is none, after them. While it goes
   *  on, only how far it is. */
  words: (own?: ReactNode) => ReactNode;
  /** The same in two parts, for a popover that goes away while the question is open: the question is drawn outside it. */
  button: ReactNode;
  question: ReactNode;
  /** "Open Computers" stands beside the button. */
  opens?: boolean;
  /** Before a send, even a line with its own progress words shows these. */
  before?: string;
  /** Nothing went out yet: the button takes the press back. */
  cancels?: boolean;
  /** Opens the question, for a row of a menu that stands elsewhere; only while the button asks. */
  open?: () => void;
  /** The question is open. */
  asking?: boolean;
  /** How far it is, for a place that draws the computer at work (ComputerWait), with `wayOut` as its button. Null: nothing was pressed. */
  wait: Waiting | null;
  /** The button while there is something to press: Cancel before it is sent, Try again or Check again after it ended. */
  wayOut: ReactNode;
}

/** A short text of a page may have no full stop: it gets one before a second sentence. */
const stopped = (own: ReactNode): ReactNode => (typeof own !== 'string' ? own : own + stopOf(own));

/** A first message can be a whole page: here it is a name inside a sentence. */
const short = (title: string): string => { const signs = [...title]; return signs.length > 80 ? `${signs.slice(0, 79).join('').trimEnd()}…` : title; };

interface RestartWorkProps {
  id: string;
  works?: string | undefined;
  /** Its address, where the place has it (the shell knows those of the running computers). */
  target?: Target | null;
  /** Its name, where the place has it (the shell's list can end before this computer). */
  name?: string | undefined;
}

/** What works there now, or that it can't be told. It brings core's query client along: the question can stand outside the app's. */
export function RestartWork(p: RestartWorkProps) {
  return <CoreQueryProvider><WorkLines key={p.id} {...p} /></CoreQueryProvider>;
}

function WorkLines({ id, works, target, name }: RestartWorkProps) {
  const t = useStrings(strings);
  const ts = useStrings(shellStrings);
  if (target) noteBotTarget(target);
  const inList = useShellData().computers.find((c) => c.id === id)?.name;
  const computer = name || inList || ts('top.computerUnnamed');
  const { names, unknown } = useWorkAtRestart(id, (name, firstMessage) => short(chatTitle(name, firstMessage)) || t('ask.untitled'));
  if (works && !names.includes(works)) names.unshift(works);
  if (!names.length && !unknown) return null;
  // One sentence with the names behind it: a chat is called after its task, so its name can't be the start of one.
  const named = listed(names.slice(0, 3));
  return (
    <Stack gap={1}>
      {names.length > 0 && <RowNote>{t('ask.works', { what: names.length > 3 ? `${named} ${t('ask.more', { count: names.length - 3 })}` : named })}</RowNote>}
      {unknown && <RowNote>{t('ask.unknown', { name: computer })}</RowNote>}
    </Stack>
  );
}

// Made at the first use: a kit module does nothing when it is loaded.
let listFmt: (() => Intl.ListFormat) | undefined;
const listed = (words: readonly string[]): string => (listFmt ??= byLocale((l) => new Intl.ListFormat(l, { type: 'unit', style: 'short' })))().format(words);

/** Shared by a single place and each row of the group question. */
function useRestartWords() {
  const t = useStrings(strings);
  const kit = useStrings(kitStrings);
  const track = useStrings(trackStrings);
  const waiting = track('track.state.wait');
  const why = t('wait.send');
  return { waiting, why, down: `${waiting} · ${why}`, notSent: kit('outcome.notSent.title'), retry: kit('action.retry'), cancel: kit('action.cancel') };
}

/** A press that waits belongs to the place it was made in. While the list says "stopped" or "starting", the shell draws its own frame
 *  over that page: the frame keeps the press (useKeepsPress) and gives it back to the page. A press that nobody takes in the same draw
 *  ends. */
interface Press { owner: AbortController; wants: string | null; covered: boolean }
const handed = new Map<string, Press>();
function handOver(id: string, press: Press): void {
  handed.set(id, press);
  queueMicrotask(() => {
    if (handed.get(id) !== press) return;
    handed.delete(id);
    press.owner.abort();
  });
}
function take(id: string, fits: (press: Press) => boolean): Press | undefined {
  const press = handed.get(id);
  if (!press || !fits(press)) return undefined;
  handed.delete(id);
  return press;
}

/** For what the shell draws over a page while its computer is away: a press made on that page stays alive. Called before
 *  useRestartComputer. */
export function useKeepsPress(id: string): void {
  useLayoutEffect(() => {
    const kept = take(id, (press) => !press.covered);
    return () => { if (kept) handOver(id, { ...kept, covered: true }); };
  }, [id]);
}

/** The words and the button of a place that is too old. */
export function useRestartComputer({ computer, target: given, needs, newest, onReady, saidAt, works, look = 'button' }: RestartComputerProps): RestartSays {
  const t = useStrings(strings);
  const wait = useRestartWords();
  const ts = useStrings(shellStrings);
  const th = useStrings(hintStrings);
  const current = useCurrentComputer();
  const id = computer?.id ?? given?.container.id ?? current?.container.id ?? '';
  const target = given !== undefined ? given : current?.container.id === id ? current : null;
  const view = useSyncExternalStore(subscribeRestart, useCallback(() => restartView(id), [id]), () => restartView(id));
  const held = useSyncExternalStore(subscribeRestart, useCallback(() => restartHeld(id), [id]), () => restartHeld(id));
  const listed = useShellData().computers.find((c) => c.id === id);
  const standing = listed?.lifecycle;
  const version = useKnownVersion(id), programs = version?.programs;
  const since = useSyncExternalStore(subscribeRestart, () => restartPressedAt(id), () => restartPressedAt(id));
  const sentAt = useSyncExternalStore(subscribeRestart, () => restartSentAt(id), () => restartSentAt(id));
  const served = useSyncExternalStore(subscribeRestart, () => restartServed(id), () => restartServed(id));
  const starts = useSyncExternalStore(subscribeRestart, () => restartStarts(id), () => restartStarts(id));
  // The server names the new version while the agent still starts; what is known of it is asked anew when it is back. What was known
  // before the restart says nothing about the one after it.
  const lastReady = useRef<boolean | undefined>(undefined);
  if (view.at !== 'ready' && !(view.at === 'working' && served)) lastReady.current = undefined;
  // `at` 0: still the answer from before, until the one that was asked for comes (core recheckVersion).
  else if (programs && version.at > 0) lastReady.current = programs.ready;
  const steps = waitingOf(view, { since, sentAt, served, starts, current: lastReady.current === false });
  // Said unless the server itself says that nothing newer is waiting there.
  const brings = programs?.ready === false ? null : t('brings');
  const op: RestartOp = standing === 'stopped' ? 'start' : 'restart';
  const mayRestart = useCan('computers.actions.restart');
  const mayStart = useCan('computers.actions.start');
  const support = usePageLink('support');
  const computersPage = usePageLink('computers');
  const go = useGo();
  // The question belongs to the computer it was opened for, and to the button it was opened from: once either is gone (another
  // computer is shown, somebody else restarted it) it is over, and it never opens again by itself.
  const [askingFor, setAskingFor] = useState<string | null>(null);
  // While it stands open it goes by every answer, not by the round of all computers.
  useVersionsAtOnce(askingFor ? [askingFor] : []);
  const who = { name: computer?.name || listed?.name || ts('top.computerUnnamed') };
  // A start that came to nothing, or a restart that ended with the computer off: the place's own words say what is, with Start.
  const far = steps && !((op === 'start' || steps.starts) && !waitGoesOn(steps.step) && steps.step !== 'done')
    ? { ...steps, of: id, ...(steps.queued ? { queue: t('busy', who) } : {}), lines: [t('busy', who), t('noRight', who)] } : null;
  const wants = needs ?? null;
  const reachable = target !== null;
  const place = useRef<{ owner: AbortController; pressed: boolean } | null>(null);
  useLayoutEffect(() => {
    const back = take(id, (p) => p.covered && p.wants === wants);
    const mine = { owner: back?.owner ?? new AbortController(), pressed: back !== undefined };
    place.current = mine;
    return () => {
      if (mine.pressed) handOver(id, { owner: mine.owner, wants, covered: false });
      else mine.owner.abort();
    };
  }, [id, wants]);
  const restart = () => {
    // Only a newer answer that nothing is waiting any more refuses it; the version line is gone with that answer.
    if (!target || !mayRestart || !place.current || (newest && knownVersion(id)?.programs?.ready === false)) return;
    place.current.pressed = true;
    void beginRestart(target, 'restart', wants, { signal: place.current.owner.signal, update: newest !== undefined });
  };
  const offered = (view.at === 'idle' || (view.at === 'old' && newest !== undefined && programs?.ready === true)) && op === 'restart' && mayRestart && reachable;
  useEffect(() => { setAskingFor(null); }, [id, offered]);

  const latest = useRef({ onReady, target });
  useEffect(() => { latest.current = { onReady, target }; });
  // A proven start or restart says nothing about a computer that was switched off after it: that one can be started, and somebody
  // else's start of it is followed. Seen off here, and not while a start of this page is on its way (the list is behind then).
  const [seenOff, setSeenOff] = useState<string | null>(null);
  const goesOn = view.at === 'working' || view.at === 'ready';
  useEffect(() => {
    if (goesOn) setSeenOff(null);
    else if (standing === 'stopped') setSeenOff(id);
  }, [goesOn, standing, id]);
  // Somebody else is at it already: watched, never sent again.
  const others: RestartOp | null = view.at === 'idle' ? held ?? (standing === 'starting' ? 'start' : null)
    : view.at === 'old' && standing === 'starting' && seenOff === id ? 'start' : null;
  useEffect(() => {
    const at = latest.current.target;
    if (others && reachable && at) followRestart(at, others, wants);
  }, [others, id, wants, reachable]);
  // Somebody else's start that the list called one, and then off: it is over, and the page must not promise to open by itself.
  useEffect(() => { restartListed(id, standing); }, [view.at, held, standing, id]);
  // Another browser or another person can restart it, and nothing tells this page: while "too old" stands here, core looks by itself.
  const looks = view.at === 'idle' && op === 'restart' && reachable;
  useEffect(() => {
    const at = latest.current.target;
    return looks && at && wants !== null ? offerRestart(at, wants) : undefined;
  }, [looks, id, wants]);
  // Nothing reached the computer, and nothing newer waits there: there is nothing to try again.
  const noNeed = view.at === 'notSent' && newest !== undefined && programs?.ready === false;
  useEffect(() => { if (noNeed) restartNotNeeded(id); }, [noNeed, id]);
  // It is back. A place that still stands here after a while is still too old. Nothing goes on by itself when it is not.
  const back = view.at === 'ready' ? view.n : null;
  useEffect(() => {
    if (back === null) return undefined;
    const taken = restartTaking(id);
    void latest.current.onReady?.();
    const timer = setTimeout(() => restartTaken(id), RESTART_SEEN_MS);
    return () => { clearTimeout(timer); taken(); };
  }, [back, id]);

  // `paired`: another button stands beside it.
  const button = (label: string, onPress: () => void, busy = false, quiet = false, paired = false): ReactNode => (look === 'text' || look === 'sentence'
    ? <TextButton literal busy={busy} onPress={onPress} look={look === 'sentence' && !paired ? 'sentence' : 'text'}>{label}</TextButton>
    : <Button literal variant={quiet || look === 'row' || look === 'line' ? 'secondary' : 'primary'} chip={label !== wait.cancel} {...(look === 'line' ? { size: 'xs' as const, 'aria-label': label } : look === 'sm' || look === 'row' ? { size: 'sm' as const } : {})} busy={busy} onPress={onPress}>{look === 'line' && label === t('restart', who) ? t('ask.go') : label}</Button>);
  const ask = (
    <ConfirmDialog
      overlayId="kit-restart-computer"
      isOpen={askingFor !== null && askingFor === id}
      onOpenChange={(open) => setAskingFor(open ? id : null)}
      title={t('ask.title', who)}
      body={t('ask.body', who)}
      confirmIcon="reload"
      confirmLabel={t('ask.go')}
      cancelLabel={t('ask.later')}
      onConfirm={() => {
        setAskingFor(null);
        if (offered) restart();
      }}
    >
      {askingFor === id && <RestartWork id={id} works={works} target={target} name={who.name} />}
    </ConfirmDialog>
  );
  // Without a way to the computer (its server is not known right now) there is nothing to press.
  const again = (paired = false): ReactNode => target && button(t('again'), () => void checkRestart(target, wants), false, false, paired);
  const says = (at: RestartSays['at'], line: string | null, shown: ReactNode = null, title: string | null = null, question: ReactNode = null): RestartSays => ({
    at, title, line, button: shown, question, action: question === null ? shown : <>{shown}{question}</>,
    wait: at === 'ask' ? null : far, wayOut: at === 'ended' ? shown : null,
    words: (own) => (at === 'working' || !own ? line ?? (shown === null ? null : brings) : line === null && (shown === null || brings === null) ? own : <>{stopped(own)} {line ?? brings}</>),
  });

  if (view.at === 'working' || view.at === 'ready') {
    const doing = view.at === 'ready' ? 'checking' : view.doing;
    if (doing === 'looking' || doing === 'waiting' || doing === 'busy' || (view.at === 'ready' && view.current)) {
      const down = doing === 'waiting';
      const label = down || doing === 'busy' ? wait.waiting : t('step.checking');
      // Nothing went out yet: the person can take the press back.
      if (down) {
        const back = button(wait.cancel, () => cancelRestart(id), false, true);
        return { ...says('working', wait.why, back, t('title.waiting', who)), before: wait.down, cancels: true, wayOut: back };
      }
      // One word is no title: a frame keeps the page's own. Something else goes on at the computer: that is said.
      return { ...says('working', doing === 'busy' ? t('busy', who) : label, button(label, () => undefined, true)), before: label, ...(far && doing === 'busy' ? { wait: { ...far, line: t('busy', who) } } : {}) };
    }
    if (view.restarted) return { ...says('working', t('already', who), button(t('step.checking'), () => undefined, true)), before: t('already', who) };
    const elsewhere = view.at === 'working' && view.elsewhere && doing === 'restarting';
    const starts = view.op === 'start';
    // Words about something that is over (`saidAt`): nothing opens by itself after it, the person tries it again.
    return says('working', t(saidAt !== undefined ? 'now.thenAgain' : elsewhere ? 'now.elsewhere' : `now.${doing}`, who), button(t(`step.${doing}`), () => undefined, true), t(starts ? 'title.starting' : 'title.restarting', who));
  }
  // Only of a computer that is up: one that is off is started below.
  const stillOld = view.at === 'old' && op !== 'start';
  if (stillOld && saidAt !== undefined && restartedSince(id, saidAt)) return says('ended', t('since', who));
  if (stillOld && !newest) return says('ended', t('old', who), support ? button(t('support'), () => followPageLink(support, go)) : null);
  // Its answer got lost: the Computers page is where it can be checked and dismissed, and only then is there a Restart again.
  if (view.at === 'slow') {
    if (held === null || !computersPage) return says('ended', t('slow', who), again());
    return { ...says('ended', t('slow', who), <>{again(true)} {button(th('hint.pick.link'), () => followPageLink(computersPage, go), false, true, true)}</>), opens: true };
  }
  // Somebody else's change came first, and nobody knows what became of it: "Nothing was sent" would say too much.
  if (view.at === 'notSent' && op === 'restart') return says('ended', view.other ? t('slow', who) : stopped(wait.notSent) as string,target && mayRestart ? button(wait.retry, restart) : null);
  if (view.at === 'refused') {
    const noRight = view.error?.status === 403;
    return { ...says('ended', t(noRight ? 'noRight' : 'refused', who), again()), ...(far && noRight ? { wait: { ...far, line: t('noRight', who) } } : {}) };
  }
  if (!(op === 'start' ? mayStart : mayRestart)) return says('ended', t('noRight', who));
  if (!target) return says('ask', null);
  if (op === 'start') return says('ask', t('stopped', who), button(t('start', who), () => void beginRestart(target, 'start', wants)));
  const open = () => { setAskingFor(id); if (newest) askVersions([id]); };
  return { ...says('ask', null, button(t('restart', who), open), null, ask), open, asking: askingFor === id };
}

// A specific notice about a missing capability takes precedence over the general update line on the same screen.
const reasons = new Map<string, number>();
const observers = new Set<() => void>();
function onReasons(fn: () => void) {
  observers.add(fn);
  return () => { observers.delete(fn); };
}
function reason(id: string, delta: number) {
  const count = (reasons.get(id) ?? 0) + delta;
  if (count) reasons.set(id, count); else reasons.delete(id);
  for (const fn of observers) fn();
}

interface VersionLineProps {
  /** Without one the line only says how far a restart is that was pressed here. */
  fact: VersionFact | undefined;
  computer: { id: string; name: string };
  target: Target | null;
  /** Said while the restart goes on, in place of "Restarting <name>": for a place that already shows this state. The first is said; the
   *  others are what it or `ended` can say later, and a band holds the room for the longest of them from the start. */
  meanwhile?: readonly string[];
  /** Said when it did not come back in time, in place of the general sentence: for a place that knows more about it. */
  ended?: string;
  /** A band under a page's head, with what the restart brings and a real button, in place of the grey line. */
  band?: boolean;
  /** Counts the presses of a menu's row that asks for the same restart: each one opens the question, also while the words are put
   *  away. */
  asked?: number;
  /** Told whether the question is open, or the line says what came of it: no other word about the restart then. */
  onAsking?: (open: boolean) => void;
}

export function NewVersionLine(props: VersionLineProps) {
  const hasReason = () => reasons.has(props.computer.id);
  const covered = useSyncExternalStore(onReasons, hasReason, hasReason);
  const listed = useShellData().computers.find((c) => c.id === props.computer.id);
  const goesOn = useRestartGoesOn(props.computer.id);
  // It did not come back in time, or nothing was sent: said with the way out, also when the server already names the new version.
  // Where a menu's row asks too, everything that comes of its press is said, also while the words are put away.
  const told = props.asked === undefined ? ['slow', 'notSent'] : ['slow', 'notSent', 'working', 'refused'];
  const hasOutcome = () => told.includes(restartView(props.computer.id).at);
  const outcome = useSyncExternalStore(subscribeRestart, hasOutcome, hasOutcome);
  const waits = props.fact?.programs?.ready && props.fact.id === props.computer.id ? props.fact : undefined;
  // The words are put away or said by another line: only the question is drawn, where a menu's row can ask for it.
  const quiet = props.asked !== undefined && waits ? <VersionActions {...props} newest={waits.programs?.newest} quiet /> : null;
  if (covered) return quiet;
  if (goesOn) return <VersionActions {...props} />;
  // Pressed here and still waiting for the computer to answer: Cancel stays, whatever the list calls it meanwhile.
  if (outcome && restartView(props.computer.id).at === 'working') return <VersionActions {...props} newest={waits?.programs?.newest} />;
  // How it ended too, unless the computer is off now: then there is a Start, and the page says so itself. "Try again" only of one that
  // runs: one that is coming up would be stopped again.
  const ended = restartView(props.computer.id).at;
  if (outcome && props.band && listed?.lifecycle !== 'stopped' && ended !== 'notSent') return <VersionActions {...props} newest={waits?.programs?.newest} />;
  if ( (listed?.lifecycle && listed.lifecycle !== 'running') || listed?.running === false) return null;
  if (outcome && (!waits || waits.later)) return <VersionActions {...props} />;
  if (!waits) return null;
  return waits.later ? quiet : <VersionActions {...props} newest={waits.programs?.newest} />;
}

function VersionActions({ fact, computer, target, meanwhile: room = [], ended, newest, band = false, asked = 0, onAsking, quiet = false }: VersionLineProps & { newest?: string | undefined; quiet?: boolean }) {
  const t = useStrings(strings);
  const allowed = useCan('computers.actions.restart');
  // Retry brings the same version as the press before it, also when its words were put away meanwhile.
  const brings = newest ?? (fact?.id === computer.id && fact.programs?.ready ? fact.programs.newest : undefined);
  const says = useRestartComputer({ computer, target, look: band ? 'row' : 'text', ...(brings ? { newest: brings } : {}) });
  const good = useGoodEnd(computer.id);
  const meanwhile: string | undefined = room[0];
  const mine = allowed && target !== null;
  const open = useRef(says.open);
  useEffect(() => { open.current = says.open; });
  const heard = useRef(asked);
  useEffect(() => {
    if (heard.current === asked) return;
    heard.current = asked;
    open.current?.();
  }, [asked]);
  const asking = says.asking === true || says.at !== 'ask';
  useEffect(() => {
    if (!asking || !onAsking) return undefined;
    onAsking(true);
    return () => onAsking(false);
  }, [asking, onAsking]);
  if (quiet) return <>{says.question}</>;
  // Nothing opens here by itself afterwards, so only what goes on is said.
  // Without the right to restart, or before a version is known to wait, there is nothing else to say.
  const words = says.at === 'working' ? says.before ?? meanwhile ?? says.title : (says.at === 'ended' && ended ? ended : mine ? says.line : null) ?? (newest ? t(band && mine ? 'update.one' : 'version.ready', { name: computer.name }) : null);
  if (words === null) return null;
  if (band) {
    // While it goes on nothing waits for the person: a calm band says how far it is.
    // What the place knows about these seconds (what opens, or that the terminal is worth a try) is the sentence; before the send and at
    // a good end there is nothing of the kind to say.
    if (says.wait) {
      if (good.over) return null;
      const { step } = says.wait;
      const own = step === 'restart' || step === 'programs' ? meanwhile : step === 'slow' ? ended : undefined;
      const lines = [...(says.wait.lines ?? []), ...room];
      return <ComputerWait form="row" name={computer.name} wait={{ ...says.wait, lines, ...(own ? { line: own } : {}) }} action={says.wayOut} leaving={good.leaving} onLeft={good.onLeft} />;
    }
    const asks = says.at === 'ask' && mine && newest;
    // What came of a press stands until it is checked: "Later" would not put that away.
    const puts = fact && newest && (says.at === 'ask' || !allowed);
    return (
      <UpdateBand title={words} why={asks ? t('update.why') : !allowed && newest ? says.line : null} spoken={says.at !== 'ask'} actions={mine || puts ? (
        <Row gap={3} wrap>
          {mine && says.action}
          {puts && <TextButton literal onPress={() => laterVersion(fact)}>{t('version.later')}</TextButton>}
        </Row>
      ) : null} />
    );
  }
  return (
    <Row gap={1} wrap>
      <RowNote><span role={says.at === 'ask' ? undefined : 'status'}>{words}</span></RowNote>
      {/* The two ways stay side by side: on a phone they go under the words together. */}
      {says.at !== 'working' && (
        <Row gap={3} wrap>
          {mine && says.action}
          {allowed && fact && newest && <TextButton literal onPress={() => laterVersion(fact)}>{t('version.later')}</TextButton>}
        </Row>
      )}
    </Row>
  );
}

export interface RestartLineProps extends Omit<RestartComputerProps, 'look'> {
  /** What is too old for what, in the place's words. That a restart helps is said here. */
  children?: ReactNode;
  /** A place with a state on one side and its actions on the other (a list's group) takes the line in two halves. 'words': the
   *  children as they are, then how far it is or why it did not help. 'button': the button alone. */
  only?: 'words' | 'button';
  /** The computer's name in front of the words, as GroupNotes puts it: where nothing beside the line says which one is meant. */
  named?: boolean;
}

/** The words with the restart behind them as a text button: in a band, a note, a setting's help or a line of a form. */
export function RestartLine(props: RestartLineProps | RestartProgress) {
  // The group already follows the job. Its labels need neither an offer nor another owner.
  if ('progress' in props) return <RestartLabel {...props} />;
  return <RestartOffer {...props} />;
}

type RestartProgress = { progress: 'waiting' | 'down' | 'notSent' } | { progress: 'retry'; onPress: () => void; disabled: boolean };

function RestartLabel(props: RestartProgress) {
  const words = useRestartWords();
  if (props.progress === 'retry') return <TextButton literal look="sentence" isDisabled={props.disabled} onPress={props.onPress}>{words.retry}</TextButton>;
  return words[props.progress];
}

function RestartOffer({ children: own, only, named = false, ...p }: RestartLineProps) {
  const current = useCurrentComputer();
  const id = p.computer?.id ?? p.target?.container.id ?? current?.container.id;
  useLayoutEffect(() => {
    if (!id) return;
    reason(id, 1);
    return () => reason(id, -1);
  }, [id]);
  const says = useRestartComputer({ ...p, look: only === undefined ? 'sentence' : 'text' });
  const g = useStrings(groupStrings);
  const children = named && typeof own === 'string' && p.computer?.name ? g('groupNotes.named', { name: p.computer.name, note: own }) : own;
  if (only === 'button') return says.action;
  if (only === 'words') return <>{says.at !== 'working' && children}{says.line !== null && <RowNote><span role="status">{says.line}</span></RowNote>}</>;
  // The space belongs to the words: where the button wraps to a line of its own, no space starts that line (the terminal draws it).
  return <><span role={says.at === 'ask' ? undefined : 'status'}>{says.words(children)}{says.action !== null && ' '}</span>{says.action}</>;
}

export interface RestartReasonProps extends Omit<RestartComputerProps, 'look'> {
  /** The words of the control that cannot be used yet. */
  label: string;
  /** Why. */
  reason: string;
  chipIcon?: PxIconName;
}

/** A control that cannot be used because the computer is too old: a press opens the reason, with the restart in it. */
export function RestartReason({ label, reason, chipIcon, ...p }: RestartReasonProps) {
  const says = useRestartComputer({ ...p, look: 'text' });
  const [open, setOpen] = useState(false);
  return (
    <>
      <Popover label={label} width="sm" isOpen={open} onOpenChange={setOpen} trigger={<Button literal variant="secondary" {...(chipIcon ? { chipIcon } : {})}>{label}</Button>}>
        <Stack gap={2}>
          <span role="status">{says.words(reason)}</span>
          {says.button}
        </Stack>
      </Popover>
      {says.question}
    </>
  );
}

export interface RestartFrameProps extends Omit<RestartComputerProps, 'look'> {
  /** What is too old for what, in the page's words. */
  title: string;
  body?: ReactNode;
  icon?: IconName;
  /** The kit's drawing in place of the icon tile. While the restart goes on, the computer that starts stands there. */
  picture?: ShellPictureKind;
  /** The way beside it ("Check again", "Open Computers"): away while it goes on. `ended`: a restart did not help, and the main
   *  button is "Check again" or "Contact support" by then. `opens`: "Open Computers" stands there already. */
  secondary?: (ended: boolean, opens: boolean) => ReactNode;
}

/** The whole frame of a page that this computer is too old for. */
export function RestartFrame({ title, body, icon = 'computer', picture, secondary, ...p }: RestartFrameProps) {
  const says = useRestartComputer(p);
  return (
    <EmptyState
      icon={icon}
      picture={picture && <ShellPicture kind={says.at === 'working' ? 'starting' : picture} />}
      waiting={says.at === 'working'}
      title={says.title ?? title}
      body={<span role="status">{says.line ?? body ?? says.words()}</span>}
      action={says.action}
      secondary={says.at === 'working' ? undefined : secondary?.(says.at === 'ended' && says.action !== null, says.opens === true)}
    />
  );
}

/** Whether a restart or start that was pressed for this computer goes on, and which: a page keeps its place then, though the
 *  computer is down. 'back': it runs again, and the place that waited for it is just opening. */
export function useRestartGoesOn(id: string | undefined): RestartOp | 'back' | null {
  const on = (): RestartOp | 'back' | null => {
    const v = id === undefined ? null : restartView(id);
    return v?.at === 'ready' ? 'back' : v?.at === 'working' && !v.elsewhere && v.doing !== 'looking' && v.doing !== 'waiting' ? v.op : null;
  };
  return useSyncExternalStore(subscribeRestart, on, on);
}
