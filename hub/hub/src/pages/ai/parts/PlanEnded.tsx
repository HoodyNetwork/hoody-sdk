// The end of an open chat whose newest turn stopped on the sign-in of the person's own plan (Claude's, Google's): the sign-in right
// there (kit PlanSignIn), and once the plan can answer, the message goes again with one press. As a Bot's chat does it
// (pages/bots/parts/PlanCard.tsx).
//
// It asks the computer first (a read). Not signed in: sign in. Signed in and off: get it ready. Reads ready and the turn still
// failed on the sign-in (`auth`): it ended at Claude, and only a new one helps. Ready, and the turn failed on another code: the
// message can go again. Nothing changes on the computer without a press.
import { agent, type plan, type Target } from '@core';
import { Button, PanelHint, PlanSignIn, Row, Stack, usePlanJob, usePlanView, useStrings, type SignInTurn } from '@kit';
import { useCallback, useEffect, useState } from 'react';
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
}

/** `asked`: when the computer was asked (epoch ms). */
interface Now { state: agent.ClaudeSet['state']; login: agent.ClaudeSet['login'] | undefined; asked: number }

export function PlanEnded({ member, target, realm, computer, model, turn, onFill }: PlanEndedProps) {
  const t = useStrings(strings);
  const [now, setNow] = useState<Now | null>(null);
  const at = `${target.project.id}|${target.container.id}|${target.container.server_name ?? ''}|${realm}|${member}`;
  const read = useCallback(() => {
    const asked = Date.now();
    void agent.readClaude(agent.agentApi(target, realm)).then((r) => {
      if (!r.stale) setNow(member === 'claude' ? { state: r.set.state, login: r.set.login, asked } : { state: r.agy.state, login: undefined, asked });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `at` names the target, the realm and the plan
  }, [at]);
  useEffect(read, [read]);
  const job = usePlanJob(member, target, realm);
  const ended = turn.code === 'auth' && now?.state === 'ready';
  // A sign-in that was done before this turn failed, or before the computer said that it cannot answer, is not this one's.
  const view = usePlanView(job, ended ? turn.at : now?.state === 'setup' || now?.state === 'absent' ? now.asked : null);
  const done = view?.at === 'done';
  const busy = view !== null && (view.at === 'working' || view.at === 'link' || view.at === 'problem');
  // Until the computer has answered nothing is claimed: the line above says that there is no answer.
  if (now === null && !busy) return null;
  const signIn = !done && (busy || ended || now?.state !== 'ready');
  return (
    <Stack gap={2}>
      {signIn && (
        <PlanSignIn
          member={member}
          target={target}
          realm={realm}
          computer={computer}
          screen={PlanScreen}
          // The line above an `auth` failure already says that a sign-in is asked for; the other codes' line does not.
          titled={turn.code !== 'auth'}
          {...(ended ? { signedIn: 'ended' as const } : now?.login === 'in' ? { signedIn: 'off' as const } : {})}
          onReady={read}
        />
      )}
      {done && <PanelHint icon="check">{t('conv.plan.ready', { model })}</PanelHint>}
      {/* Also beside the sign-in when nobody can tell whether the new one worked: the message itself finds out. */}
      {(!signIn || view?.why === 'unsure') && (
        <Row>
          {turn.again ?? (turn.text !== '' && <Button variant="secondary" size="sm" onPress={() => onFill(turn.text)}>{t('conv.plan.fill')}</Button>)}
        </Row>
      )}
    </Stack>
  );
}
