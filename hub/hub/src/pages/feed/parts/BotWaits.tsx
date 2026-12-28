// A Bot that is not in the Feed yet because the agent could not tell whether visitors write to it. Nothing is wrong with the Bot, so
// it is never swapped for another one: the same is asked for again, by a press, or by itself once the agent is signed in to
// Hoody where that was what it lacked. Whoever wants the Feed at once can go on without that Bot, and presses that.
import { AgentSignIn, useAgentSignIn, type SignInComp } from '@app/AgentSignIn';
import { Button, Row, Stack, useShellData, useStrings } from '@kit';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { At, Change } from '../data';
import pageStrings from '../strings.en.json';
import s from '../feed.module.css';
import { botRefusal } from './AboutFields';
import { ChangeOutcome } from './ChangeOutcome';
import strings from './Making.strings.en.json';

type Refused = Omit<Change<never>, 'run'>;

/** The Bot a refused change waits for; null: it ended otherwise. */
export function waitsFor(change: Refused): { bot: string; name: string; signIn: boolean } | null {
  const no = change.outcome === 'failed' ? botRefusal(change.error) : null;
  return no === null || no.key === 'bots.visitors' ? null : { bot: no.bot, name: no.name || no.bot, signIn: no.signIn };
}

export interface BotWaitsProps {
  at: At;
  change: Refused;
  /** The same once more. */
  onAgain: () => void;
  /** The Feed without that Bot; not given where the Bot is all it is about. */
  onWithout?: ((bot: string) => void) | undefined;
}

/** What a refused change says while its Bot waits. The caller asks `waitsFor` first; each refusal begins it anew (`key`). */
export function BotWaits({ at, change, onAgain, onWithout }: BotWaitsProps) {
  const p = useStrings(pageStrings);
  const t = useStrings(strings);
  const waits = waitsFor(change);
  if (waits === null) return null;
  const { bot, name, signIn } = waits;
  const without = onWithout && <Button size="sm" chip={false} literal onPress={() => onWithout(bot)}>{t('without', { bot: name })}</Button>;
  if (signIn) return <SignInFirst at={at} name={name} onAgain={onAgain}>{without}</SignInFirst>;
  return <ChangeOutcome change={change} words={p('bots.unknown', { bot: name })} action={<><Button size="sm" onPress={onAgain}>{t('again')}</Button>{without}</>} />;
}

/** The same below a row that says "refused" itself (Settings, and the Feeds a Bot can be put in): only where the sign-in helps. */
export function BotSignIn({ at, error, onAgain }: { at: At; error: unknown; onAgain: () => void }) {
  const no = botRefusal(error);
  return no?.signIn ? <SignInFirst at={at} name={no.name || no.bot} onAgain={onAgain} /> : null;
}

function SignInFirst({ at, name, onAgain, children }: { at: At; name: string; onAgain: () => void; children?: ReactNode }) {
  const t = useStrings(strings);
  const id = at.target.container.id;
  const computer = useShellData().computers.find((c) => c.id === id)?.name ?? '';
  /** The agent's own status said "signed in" since. */
  const [isIn, setIn] = useState(false);
  const comp = useMemo<SignInComp>(() => ({ id, name: computer, agent: isIn ? { writer: true } : { writer: false, writerWhy: 'login', signIn: 'offer' } }), [id, computer, isIn]);
  const signIn = useAgentSignIn(comp, onAgain, (_, proven) => {
    if (proven) setIn(true);
    return Promise.resolve(proven);
  });
  // The press that led here can stand far below on a phone.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollIntoView?.({ block: 'nearest' }); }, []);
  const needs = t('needs', { bot: name });
  return (
    <div ref={box} className={s.refused} role="status" /* reason: what is missing for the Bot, with the kit's own sign-in in it, which reports its failures itself */ data-feed-signin="">
      <Stack gap={2}>
        {signIn.box === null && <span className={s.small}>{needs}</span>}
        <AgentSignIn comp={comp} state={signIn} place="own" need={needs} />
        <Row>
          <Button size="sm" chip={false} isDisabled={signIn.busy} onPress={onAgain}>{t('again')}</Button>
          {children}
        </Row>
      </Stack>
    </div>
  );
}
