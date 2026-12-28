// Why Add or Go on did not call: the agent on the chosen computer is signed out (the Hub's own sign-in stands here), or
// it could not be read. Nothing goes on by itself after a sign-in: the person presses the button again.
import { AgentSignIn, useAgentSignIn, type SignInComp } from '@app/AgentSignIn';
import { capture, chooseComputer } from '@core';
import { Button, OutcomeBanner, PlanSignIn, RowNote, Stack, usePlanJob, usePlanView, useStrings } from '@kit';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PlanScreen } from '../../board/links';
import { computerTarget } from '../data';
import { TooOldLine } from '../parts/AgentTooOld';
import pageStrings from '../strings.en.json';
import { agentNow } from './agentNow';
import strings from './Ready.strings.en.json';

/** The computer did not answer: nothing was sent, and Try again is the same press again (which reads anew first). */
export function NoAnswer({ name, onRetry }: { name: string; onRetry: () => void }) {
  const t = useStrings(strings);
  const ts = useStrings(pageStrings);
  return (
    <OutcomeBanner
      kind="not_sent"
      title={t('unread.title', { computer: name })}
      body={t('unread.body')}
      actions={<Button size="sm" onPress={onRetry}>{ts('action.tryAgain')}</Button>}
      /* noDetails: a read before the send, answered with a state and not a rejection */
    />
  );
}

/** The agent there is too old for ready-made Bots; nothing was made. A restart brings the new one. Then this is gone and the
 *  answers still stand in the form: nothing is added by itself, the person presses Add again. */
export function AgentOld({ id, name, words, onOpen, onReady }: { id: string; name: string; words: string; onOpen: (() => void) | undefined; onReady: () => void }) {
  const t = useStrings(strings);
  return (
    <OutcomeBanner
      kind="failed"
      title={t('add.refused')}
      body={<TooOldLine computerId={id} name={name} onReady={onReady}>{words}</TooOldLine>}
      actions={onOpen ? <Button size="sm" onPress={onOpen}>{t('add.why.agentGo')}</Button> : undefined}
      /* noDetails: the call answers with a code, not a rejection; the words say what it means */
    />
  );
}

/** The computer refused the Bot because Claude Code there is too old for one: its update by one press, as New Bot has it (kit
 *  PlanSignIn, which says that it is too old). Pressed, the refusal (`refusal`) is over and the sign-in's own line says what goes on.
 *  Nothing is added by itself: the person presses the button again. An update that was done before this refusal did not cure it. */
export function ClaudeOld({ id, name, realm, refusal, onReady }: { id: string; name: string; realm: string; refusal?: ReactNode; onReady: () => void }) {
  const target = useMemo(() => computerTarget(id), [id]);
  const [since] = useState(() => Date.now());
  const view = usePlanView(usePlanJob('claude', target, realm), since);
  return (
    <Stack gap={2}>
      {view === null || view.at === 'idle' ? refusal : null}
      <PlanSignIn member="claude" target={target} realm={realm} computer={name} screen={PlanScreen} use="stuck" signedIn="old" onReady={onReady} />
    </Stack>
  );
}

/** Sign in first. `again`: the words of the button to press after it. `shown`: the Hub shows this computer. `pressed`: a
 *  press led here, so the focus comes here too and it is read out. `unsure`: nobody knows whether it is signed out, so nothing
 *  here says that it is. `onSignedIn`: the page reads its Bots again. */
export function SignInFirst({ id, name, again, shown, pressed, unsure, onSignedIn }: { id: string; name: string; again: string; shown: boolean; pressed: boolean; unsure: boolean; onSignedIn: () => void }) {
  const t = useStrings(strings);
  const [signedIn, setSignedIn] = useState(false);
  const comp = useMemo<SignInComp>(() => ({ id, name, agent: signedIn ? { writer: true } : { writer: false, writerWhy: 'login', signIn: 'offer', unsure } }), [id, name, signedIn, unsure]);
  const state = useAgentSignIn(comp, null, async () => {
    const ready = (await agentNow(id)) === 'ready';
    setSignedIn(ready);
    if (ready) onSignedIn();
    return ready;
  });
  // The sign-in works only on the computer the Hub shows, so the press shows this one first (as peers.signin.ts).
  const press = async () => {
    if (capture().target?.container.id !== id) {
      const { project, container } = computerTarget(id);
      chooseComputer({ id: container.id, project_id: project.id, ...(container.server_name !== undefined ? { server_name: container.server_name } : {}) });
    }
    await state.press();
  };
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (pressed) box.current?.focus();
  }, [pressed]);
  return (
    <div ref={box} role="group" aria-label={t('signIn.title')} tabIndex={-1}>
      <Stack gap={2}>
        {/* Without the box (an access key, a sign-in that is not confirmed) its own notes say why; the sentence stands above. */}
        {signedIn || state.box ? null : <OutcomeBanner kind="not_sent" title={t('signIn.title')} body={null} /* noDetails: a state the page read, not a rejection */ />}
        <AgentSignIn comp={comp} state={{ ...state, press }} place="own" need={t('signIn.title')} />
        <RowNote>{t('signIn.again', { button: again })}</RowNote>
        {signedIn || shown ? null : <RowNote>{t('signIn.other', { computer: name })}</RowNote>}
      </Stack>
    </div>
  );
}
