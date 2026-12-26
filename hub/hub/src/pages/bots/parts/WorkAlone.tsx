// What a Bot misses while the agent on its computer is not signed in to Hoody: it answers, but it can set no timer.
// One calm line with the sign-in, for the Bot's own computer, which is often not the top bar's. Only a read that
// says "signed out" shows it: nothing is claimed while the state is not known, and it goes once the agent is signed in.
// A press takes seconds: until it ends the line says that the sign-in runs, and a toast says that it worked, since the line is
// gone by then.
// When its press finds another account's sign-in there, the line stays with what to do about it, though the read then says
// "another account" and no longer "signed out": the person comes back to it from the computer's terminal.
import { AGENT_SIGN_OUT, heldByOther, useAgentSignIn, useSignedInSaid, useSignInWords, withSignOut, type AgentSignInState, type SignInComp } from '@app/AgentSignIn';
import { capture, chooseComputer } from '@core';
import { Band, CopyButton, TextButton, useStrings } from '@kit';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { computerTarget, useAgentLogin, useShownComputer, type Computer } from '../data';
import pageStrings from '../strings.en.json';
import strings from './WorkAlone.strings.en.json';

/** The refusals another press can change, and those that need something done on the computer first, then Check again. */
const AGAIN: readonly string[] = ['busy', 'key', 'refused', 'ownerUnread'];
const FIRST: readonly string[] = ['disabled', 'notThisBox', 'computerLogin'];
/** The other account's sign-in stays there: no press of this line changes that. */
const STAYS: readonly string[] = ['liveLogin', 'workRunning'];

/** What a press found, as the line says it. */
function foundOf(state: AgentSignInState) {
  // Signed in, while the page's own read does not show it yet, is as uncertain here as no clear answer.
  const found = state.shown?.kind === 'signedIn' ? (state.shown.continue ? ({ kind: 'unknown' } as const) : null) : state.shown;
  // Another account's sign-in is there, and this agent can replace one that no longer works: that press, as in the shared box.
  const other = found?.kind === 'notAllowed' && found.reason === 'otherAccount';
  const replace = state.replace !== null && (other || (found?.kind === 'refused' && (found.reason === 'notChecked' || (found.reason === 'ownerUnread' && state.replaced))));
  // No press here changes these. For the other account's sign-in: the command for the computer's terminal, then Check again.
  const stays = found?.kind === 'refused' && STAYS.includes(found.reason);
  return { found, other, replace, stays };
}

/** `out`: the agent of the computer says that it is not signed in, or a press found another account's sign-in there and what to do
 *  about it still stands. `others`: that sign-in is there and no read has said "signed out" since, whatever a later press found.
 *  `signIn`: the sign-in and what its press found. */
export interface AloneLogin { out: boolean; others: boolean; signIn: AgentSignInState }
/** For a Bot that is there or is about to be made: the missing sign-in counts whether the computer has Bots yet or not. The sign-in
 *  is kept here and not in the line: the page draws the line in one place or the other, and not at all while it cannot read the Bot. */
export function useAloneLogin(computer: Computer | undefined): AloneLogin {
  const { out, ready, kept, reread } = useAgentLogin(computer, true);
  const id = computer?.id;
  const name = computer?.name ?? '';
  // The computer whose other account a press met. Before one did, the account there is no news here, and nothing is asked about it.
  // After it, only a read that says "signed out" or "signed in" ends it: not one that names no account, nor a press that changed nothing.
  const [met, setMet] = useState<string | null>(null);
  const others = !out && met !== null && met === id;
  const why = others ? 'account' : 'login';
  const comp = useMemo<SignInComp | undefined>(() => (id === undefined ? undefined : { id, name, agent: { writer: false, writerWhy: why, signIn: 'offer' } }), [id, name, why]);
  // It is told also when New Bot was closed, or went on to another computer, before the sign-in was through.
  const said = useSignedInSaid(name, reread);
  // Signed in, it is over: a sign-in that is lost after that starts anew, with nothing left of what an earlier press found.
  const signIn = useAgentSignIn(comp, null, said, ready ? 'in' : 'out', said);
  const { found, replace, stays } = foundOf(signIn);
  const holds = replace || stays || heldByOther(found) || (signIn.replaced && found !== null);
  const at = useRef(id);
  useEffect(() => {
    // On the way to another computer `found` is still the first one's: nothing of it counts there.
    if (at.current !== id) { at.current = id; setMet(null); return; }
    if (holds && id !== undefined) setMet(id);
    else if (out || ready) setMet(null);
  }, [holds, id, out, ready]);
  return { out: out || (kept && others), others, signIn };
}

/** The line and its press. The caller shows it while `login.out`. `onClose`: where the line takes room, it can be put away.
 *  `onShown`: told while the line is on the page, so that the notice above the list steps back only then. */
export function WorkAlone({ computer: { id, name }, computers, login, onClose, onShown }: { computer: Computer; computers: readonly Computer[]; login: AloneLogin; onClose?: () => void; onShown?: (computerId: string | null) => void }) {
  const t = useStrings(strings);
  const tp = useStrings(pageStrings);
  const words = useSignInWords();
  // Before the paint: the two are never seen side by side.
  useLayoutEffect(() => {
    onShown?.(id);
    return () => onShown?.(null);
  }, [id, onShown]);
  const state = login.signIn;
  const shown = useShownComputer(computers) === id;
  // The sign-in and its "Check again" work only on the computer the Hub shows, so a press shows this one first (as
  // ready/AgentHalt.tsx).
  const here = (go: () => Promise<void>) => async () => {
    if (capture().target?.container.id !== id) {
      const { project, container } = computerTarget(id);
      chooseComputer({ id: container.id, project_id: project.id, ...(container.server_name !== undefined ? { server_name: container.server_name } : {}) });
    }
    await go();
  };
  const press = here(state.press);
  const check = here(state.check);
  const replacePress = here(state.replacePress);
  const need = t('alone.need', { computer: name });
  // Before the press: what the sign-in gives that agent, and when it ends. The key is the account's, not this Bot's, and one
  // browser signs every agent in with the same one. The Hub's sign-out there deletes it (hub-boot-token.js revoke), and this
  // line is back: a timer already set still wakes its Bot, whose Hoody calls are then refused, so the words never say that
  // timers stop. The terminal ends its own key at `hoody logout` (termWords.json).
  const line = !state.box ? need : [need, t('alone.key', { computer: name }), ...(shown ? [] : [t('alone.other', { computer: name })])].join(' ');
  const { found, other, replace, stays } = foundOf(state);
  // The other account's sign-in is still there after a press that changed nothing (cancelled, its key failed), or after what that
  // press found is over: a note of its own says what to do about it, and has the buttons.
  const beside = login.others && !other && !stays && !replace && found?.kind !== 'unknown';
  const offer = beside && state.replace !== null;
  const again = !replace && !beside && found?.kind === 'refused' && AGAIN.includes(found.reason);
  const unsure = found?.kind === 'unknown' || (!beside && found?.kind === 'refused' && FIRST.includes(found.reason));
  const off = !state.canPress || state.busy;
  const signOut = !replace && heldByOther(found);
  // The press stands at the line, but for a result that has one of its own, or that no press here can change.
  const pressHere = state.box !== null && !replace && !again && !unsure && found?.kind !== 'notAllowed' && !stays;
  const replaceBtn = <TextButton literal busy={state.pressing} isDisabled={state.busy} onPress={() => void replacePress()}>{state.replace === 'again' ? tp('action.tryAgain') : words('replace', name)}</TextButton>;
  const checkBtn = <TextButton literal busy={state.busy} onPress={() => void check()}>{tp('gate.checkAgain')}</TextButton>;
  const copyBtn = <CopyButton text={AGENT_SIGN_OUT} label={words('copyCommand', name)} withLabel />;
  return (
    <>
      <Band size="table" onDismiss={onClose} actions={pressHere ? <TextButton busy={state.pressing} isDisabled={off} onPress={() => void press()}>{t('alone.press')}</TextButton> : undefined}>{line}</Band>
      {state.pressing ? <Band size="table">{words('signingIn', name)}</Band> : null}
      {/* A press that did not sign it in, in the sign-in's own words, with what helps. */}
      {found ? (
        <Band
          size="table"
          tone="warn"
          /* noDetails: signInAgent resolves a fixed result, never a rejection (the sign-in route is secret: no detail to show) */
          actions={replace ? replaceBtn
            : again ? <TextButton literal busy={state.pressing} isDisabled={off} onPress={() => void press()}>{tp('action.tryAgain')}</TextButton>
            : unsure || signOut ? <>{signOut ? copyBtn : null}{checkBtn}</> : undefined}
        >
          {withSignOut(words(other && replace ? 'replaceable' : found, name))}
        </Band>
      ) : null}
      {beside ? <Band size="table" tone="warn" /* noDetails: a fact the page's status read shows, not a rejection */ actions={offer ? replaceBtn : <>{copyBtn}{checkBtn}</>}>{withSignOut(words(offer ? 'replaceable' : 'otherAccount', name))}</Band> : null}
      {/* An access key cannot sign an agent in. */}
      {!found && !state.offered ? <Band size="table">{words('shared', name)}</Band> : null}
    </>
  );
}
