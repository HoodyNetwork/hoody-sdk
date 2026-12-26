// "This computer is too old for this": the one way on, wherever that is said. A computer takes its server's programs when it
// starts, so a restart is enough most of the time.
//
// Contract, in plain words:
//   - `useRestartComputer` gives a place its words and its button; the place draws them in the frame, band or line it has.
//     `RestartFrame` is the whole frame of a page (an EmptyState). core/restart.ts keeps the journey, so it goes on while the
//     page behind it is replaced ("atlas is stopped") and is the same in every place that asks for the same computer.
//   - Nothing restarts without two presses: the button, then the question. A computer that is stopped has nothing to lose: it
//     gets Start, without a question.
//   - While it goes on the same button stays (busy), so the keyboard keeps its place. Then `onReady` is called: the place reads
//     again and opens what the person wanted.
//   - After a restart that changed nothing there is no second one: the server is what is old. Without the right to restart there
//     is no button either, and the words say who can.
//   - A place that names what it waits for (`needs`) notices a restart from elsewhere, also for a person who may not restart: core
//     looks by itself, and once more when the question is answered (offerRestart, beginRestart). The place then goes on as after its
//     own restart, and nothing is restarted a second time. A place without `needs` can't tell.
import { type ReactNode, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { beginRestart, checkRestart, followRestart, offerRestart, restartedSince, restartHeld, restartTaken, restartTaking, restartView, subscribeRestart, useCan, useCurrentComputer, type RestartOp, type Target } from '@core';
import { useShellData } from '../../shell/context';
import { followPageLink, usePageLink } from '../../shell/pageLinks';
import shellStrings from '../../shell/strings.en.json';
import { Button } from '../controls/Button';
import { TextButton } from '../controls/Link';
import { RowNote } from '../data/Display';
import groupStrings from '../data/GroupNotes.strings.en.json';
import { ShellPicture, type ShellPictureKind } from '../drawings/ShellPicture';
import type { IconName, PxIconName } from '../icons';
import { Stack } from '../layouts/Stack';
import { useGo } from '../nav';
import { ConfirmDialog } from '../overlays/Dialog';
import { Popover } from '../overlays/Popover';
import { useStrings } from '../strings';
import hintStrings from '../widgets/AgentHint.strings.en.json';
import { EmptyState } from './States';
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
  /** The computer is back. Everything read from it is read again by itself (core/restart.ts); this is for what the place has to do
   *  besides: a read of its own, or going on with what the person pressed. */
  onReady?: () => unknown;
  /** When the computer said so, for words that stay after it (a launch that failed, a refused press). A restart after that moment
   *  makes them past: "Try again" then, never "the server is too old". */
  saidAt?: number;
  /** The name of what works there now, where the place knows it already (a Bot in the middle of a reply): the question says so. */
  works?: string;
  /** `button`: a page's main action. `sm`: in a banner or a drawer. `text`: on its own beside or under a reason. `sentence`: the same
   *  at the end of a sentence that wraps (a line, a band), where it must not make its line taller. */
  look?: 'button' | 'sm' | 'text' | 'sentence';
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
}

/** A short text of a page may have no full stop: it gets one before a second sentence. */
const stopped = (own: ReactNode): ReactNode => (typeof own !== 'string' || /[.!?。！？؟…]\s*$/u.test(own) ? own : `${own}${/[\u3040-\u30ff\u4e00-\u9fff]/u.test(own) ? '。' : '.'}`);

/** The words and the button of a place that is too old. */
export function useRestartComputer({ computer, target: given, needs, onReady, saidAt, works, look = 'button' }: RestartComputerProps): RestartSays {
  const t = useStrings(strings);
  const ts = useStrings(shellStrings);
  const th = useStrings(hintStrings);
  const current = useCurrentComputer();
  const id = computer?.id ?? given?.container.id ?? current?.container.id ?? '';
  const target = given !== undefined ? given : current?.container.id === id ? current : null;
  const view = useSyncExternalStore(subscribeRestart, useCallback(() => restartView(id), [id]), () => restartView(id));
  const held = useSyncExternalStore(subscribeRestart, useCallback(() => restartHeld(id), [id]), () => restartHeld(id));
  const listed = useShellData().computers.find((c) => c.id === id);
  const standing = listed?.lifecycle;
  const op: RestartOp = standing === 'stopped' ? 'start' : 'restart';
  const mayRestart = useCan('computers.actions.restart');
  const mayStart = useCan('computers.actions.start');
  const support = usePageLink('support');
  const computersPage = usePageLink('computers');
  const go = useGo();
  // The question belongs to the computer it was opened for, and to the button it was opened from: once either is gone (another
  // computer is shown, somebody else restarted it) it is over, and it never opens again by itself.
  const [askingFor, setAskingFor] = useState<string | null>(null);
  const who = { name: computer?.name || listed?.name || ts('top.computerUnnamed') };
  const wants = needs ?? null;
  const reachable = target !== null;
  const offered = view.at === 'idle' && op === 'restart' && mayRestart && reachable;
  useEffect(() => { setAskingFor(null); }, [id, offered]);

  const latest = useRef({ onReady, target });
  useEffect(() => { latest.current = { onReady, target }; });
  // Somebody else is at it already: watched, never sent again.
  const others: RestartOp | null = view.at !== 'idle' ? null : held ?? (standing === 'starting' ? 'start' : null);
  useEffect(() => {
    const at = latest.current.target;
    if (others && reachable && at) followRestart(at, others, wants);
  }, [others, id, wants, reachable]);
  // Another browser or another person can restart it, and nothing tells this page: while "too old" stands here, core looks by itself.
  const looks = view.at === 'idle' && op === 'restart' && reachable;
  useEffect(() => {
    const at = latest.current.target;
    return looks && at && wants !== null ? offerRestart(at, wants) : undefined;
  }, [looks, id, wants]);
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
    : <Button literal variant={quiet ? 'secondary' : 'primary'} {...(look === 'sm' ? { size: 'sm' as const } : {})} busy={busy} onPress={onPress}>{label}</Button>);
  const ask = (
    <ConfirmDialog
      overlayId="kit-restart-computer"
      isOpen={askingFor !== null && askingFor === id}
      onOpenChange={(open) => setAskingFor(open ? id : null)}
      title={t('ask.title', who)}
      body={works ? <>{t('ask.body', who)} {t('ask.works', { what: works })}</> : t('ask.body', who)}
      confirmIcon="reload"
      confirmLabel={t('ask.go')}
      cancelLabel={t('ask.later')}
      onConfirm={() => {
        setAskingFor(null);
        if (target) void beginRestart(target, 'restart', wants);
      }}
    />
  );
  const check = (): void => { if (target) void checkRestart(target, wants); };
  const says = (at: RestartSays['at'], line: string | null, shown: ReactNode = null, title: string | null = null, question: ReactNode = null): RestartSays => ({
    at, title, line, button: shown, question, action: question === null ? shown : <>{shown}{question}</>,
    words: (own) => (at === 'working' || !own ? line ?? (shown === null ? null : t('brings')) : line === null && shown === null ? own : <>{stopped(own)} {line ?? t('brings')}</>),
  });

  if (view.at === 'working' || view.at === 'ready') {
    const doing = view.at === 'ready' ? 'checking' : view.doing;
    const elsewhere = view.at === 'working' && view.elsewhere && doing === 'restarting';
    const starts = view.at === 'working' && view.op === 'start';
    // Words about something that is over (`saidAt`): nothing opens by itself after it, the person tries it again.
    return says('working', t(saidAt !== undefined ? 'now.thenAgain' : elsewhere ? 'now.elsewhere' : `now.${doing}`, who), button(t(`step.${doing}`), () => undefined, true), t(starts ? 'title.starting' : 'title.restarting', who));
  }
  if (view.at === 'old' && saidAt !== undefined && restartedSince(id, saidAt)) return says('ended', t('since', who));
  if (view.at === 'old') return says('ended', t('old', who), support ? button(t('support'), () => followPageLink(support, go)) : null);
  // Its answer got lost: the Computers page is where it can be checked and dismissed, and only then is there a Restart again.
  if (view.at === 'slow') {
    if (held === null || !computersPage) return says('ended', t('slow', who), button(t('again'), check));
    return { ...says('ended', t('slow', who), <>{button(t('again'), check, false, false, true)} {button(th('hint.pick.link'), () => followPageLink(computersPage, go), false, true, true)}</>), opens: true };
  }
  if (view.at === 'refused') return says('ended', t(view.error?.status === 403 ? 'noRight' : 'refused', who), button(t('again'), check));
  if (!(op === 'start' ? mayStart : mayRestart)) return says('ended', t('noRight', who));
  if (!target) return says('ask', null);
  if (op === 'start') return says('ask', t('stopped', who), button(t('start', who), () => void beginRestart(target, 'start', wants)));
  return says('ask', null, button(t('restart', who), () => setAskingFor(id)), null, ask);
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
export function RestartLine({ children: own, only, named = false, ...p }: RestartLineProps) {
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

/** Whether a restart that was pressed for this computer goes on: a page keeps its place then, though the computer is down. */
export function useRestartGoesOn(id: string | undefined): boolean {
  const on = (): boolean => { const v = id === undefined ? null : restartView(id); return v?.at === 'ready' || (v?.at === 'working' && !v.elsewhere); };
  return useSyncExternalStore(subscribeRestart, on, on);
}
