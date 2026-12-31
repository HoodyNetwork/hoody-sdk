// The end of an open chat whose newest turn stopped on the sign-in of the person's own plan (Claude's, Google's): the button to its
// window (kit PlanWindow), and once the plan can answer, the message goes again with one press. As a Bot's chat does it
// (pages/bots/parts/PlanCard.tsx).
//
// It asks the computer first (a read). Not signed in: sign in. Signed in and off: get it ready. Reads ready and the turn still
// failed on the sign-in (`auth`): it ended at Claude, and only a new one helps. Ready, and the turn failed on another code: the
// message can go again. Nothing changes on the computer without a press.
//
// Refused because Claude Code there is too old (a chat whose agent has a step limit; others run on it): "Claude Code on atlas is too
// old", with "Update it". Once that is through, the message goes again with one press as well. The same refusal in a chat on Google's
// plan: nothing here can update that, so the chat can go on in a copy on a Hoody model (`onward`).
//
// Drawn on the AI page and in the dock (ask/DockPlan.tsx).
import { agent, capture, type plan, type Target } from '@core';
import { Button, PanelHint, PlanWindow, Row, Stack, usePlanJob, usePlanStep, usePlanView, useStrings, type SignInTurn } from '@kit';
import { useCallback, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { PlanScreen } from '../../board/links';
import strings from './Conversation.strings.en.json';

export interface PlanEndedProps {
  /** The plan this chat runs on. */
  member: plan.PlanMember;
  /** The chat's own computer and realm: the sign-in and the switch go there. */
  target: Target;
  realm: string;
  /** The computer's name, for people. */
  computer: string;
  /** The model's name in the head, for the sentence once it can answer. */
  model: string;
  turn: SignInTurn;
  /** Puts what the person had written back into the box. */
  onFill: (text: string) => void;
  /** Continue on another model: the way on where neither a sign-in nor an update of Claude Code helps. */
  onward?: ReactNode;
}

/** When this page first saw a failure (epoch ms, this browser's clock, as the sign-in's own time is). Never the time of the message: sent
 *  again it keeps its first one, and a sign-in in between would pass for the cure of a failure that came after it. Kept while the chat
 *  is left and opened again. */
const firstSeen = new Map<string, number>();
function seenAt(key: string): number {
  const at = firstSeen.get(key) ?? Date.now();
  firstSeen.set(key, at);
  return at;
}

/** How long after Send again went away its words are offered for the box: the message shows sooner than that when it went. */
const BOX_AFTER_MS = 5000;

/** `asked`: when the computer was asked (epoch ms). `old`: its Claude Code is too old for a step limit; `known`: it names a version. */
interface Now { state: agent.ClaudeSet['state']; login: agent.ClaudeSet['login'] | undefined; asked: number; old: boolean; known: boolean }

/** One part per failure of one account's chat: another failure, in the same row too, starts with nothing known. */
export function PlanEnded(props: PlanEndedProps) {
  const failure = JSON.stringify([capture().account ?? '', props.target.container.id, props.realm, props.turn.failure]);
  return <Ended key={failure} {...props} failure={failure} />;
}

function Ended({ member, target, realm, computer, model, turn, onFill, onward, failure }: PlanEndedProps & { failure: string }) {
  const t = useStrings(strings);
  const [now, setNow] = useState<Now | null>(null);
  const [since] = useState(() => seenAt(failure));
  const at = `${target.project.id}|${target.container.id}|${target.container.server_name ?? ''}|${realm}|${member}`;
  const read = useCallback(() => {
    const asked = Date.now();
    void agent.readClaude(agent.agentApi(target, realm)).then((r) => {
      if (!r.stale) setNow(member === 'claude' ? { state: r.set.state, login: r.set.login, asked, old: r.set.old === true, known: r.set.version !== undefined } : { state: r.agy.state, login: undefined, asked, old: false, known: true });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `at` names the target, the realm and the plan
  }, [at]);
  const job = usePlanJob(member, target, realm);
  const ended = turn.code === 'auth' && now?.state === 'ready';
  // Refused as too old: by the version the computer names, or, where it names none, by the refusal itself.
  const refusedOld = member === 'claude' && agent.claudeTooOld(turn.code);
  const saysOld = refusedOld && now?.old === true;
  const unnamed = refusedOld && now?.state === 'ready' && !now.known;
  const says = now?.state === 'setup' || now?.state === 'absent';
  // When the turn failed, as the agent says it; where it does not say, when this page first saw it. Never later than that: a computer's
  // clock may run ahead.
  const stopped = Math.min(turn.failedAt ?? since, since);
  // A sign-in or an update that was done before the turn failed is not its cure, one done since is, also for a chat that is only opened
  // now. A read that lags behind an update never brings "too old" back. What the computer says ends one only when it was asked long
  // enough after (PlanSaw).
  const failed = (saysOld && now?.state === 'ready') || ended || unnamed || says ? stopped : null;
  const last = usePlanView(job, now === null ? null : { from: now.asked, can: says ? false : now.state === 'ready' && !ended && !refusedOld ? true : null, failed });
  // Made ready for another chat, on a Claude Code too old for this one: that says nothing here.
  const view = refusedOld && last?.at === 'done' && last.old ? null : last;
  const done = view?.at === 'done';
  // Asked when the line comes up, and at once when the sign-in is done (its own part is gone by then and tells nobody).
  useEffect(read, [read, done]);
  // The computer still says that nobody is signed in: asked again until it knows, or until the sign-in has really ended.
  usePlanStep({ member: done && says ? member : null, view, known: false, models: true, read });
  const busy = view !== null && (view.at === 'working' || view.at === 'link' || view.at === 'problem');
  const old = !done && now?.login !== 'out' && (saysOld || unnamed || (refusedOld && busy));
  const signIn = !done && (busy || ended || old || now?.state !== 'ready');
  // A chat on Google's plan with a step limit its program cannot keep to: the same message would be refused again.
  const refusedAgain = member !== 'claude' && agent.claudeTooOld(turn.code);
  // How it stands is known from the computer's answer, or from a sign-in done here after the turn failed.
  const known = now !== null || (done && stopped <= (view.doneAt ?? 0));
  // Put right, here or somewhere else: "… is ready." stands in place of the line above, never under it.
  const over = known && !signIn && !refusedAgain;
  const { onOver } = turn;
  useLayoutEffect(() => {
    onOver?.(over);
    return () => onOver?.(false);
  }, [onOver, over]);
  // Send again was pressed: the message is on its way, and the box is no way on beside it, unless it did not go.
  const offered = turn.again !== null;
  const [box, setBox] = useState(!offered);
  useEffect(() => {
    if (offered) { setBox(false); return undefined; }
    const late = setTimeout(() => setBox(true), BOX_AFTER_MS);
    return () => clearTimeout(late);
  }, [offered]);
  // Until it is known nothing is claimed: the line above says that there is no answer.
  if (!known && !busy) return null;
  return (
    <Stack gap={2}>
      {signIn && (
        <PlanWindow
          member={member}
          target={target}
          realm={realm}
          computer={computer}
          screen={PlanScreen}
          // The line above an `auth` failure already says that a sign-in is asked for; the other codes' line does not.
          titled={turn.code !== 'auth'}
          use={refusedOld ? 'stuck' : 'chat'}
          {...(old ? { signedIn: 'old' as const } : ended ? { signedIn: 'ended' as const } : now?.login === 'in' ? { signedIn: 'off' as const } : {})}
          onReady={read}
        />
      )}
      {over && <PanelHint icon="check">{t('conv.plan.ready', { model })}</PanelHint>}
      {refusedAgain && onward}
      {/* Also beside the sign-in when nobody can tell whether the new one worked: the message itself finds out. */}
      {(!signIn || view?.why === 'unsure') && (
        <Row>
          {turn.again ?? (box && turn.text !== '' && <Button variant="secondary" size="sm" onPress={() => onFill(turn.text)}>{t('conv.plan.fill')}</Button>)}
        </Row>
      )}
    </Stack>
  );
}
