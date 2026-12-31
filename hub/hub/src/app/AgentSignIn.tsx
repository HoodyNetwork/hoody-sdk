// Agent sign-in for writers and standalone actions. A writer asks for consent before its next action.
// Only a checked status allows writing. An uncertain outcome offers a read-only check.
import { Band, Button, Checkbox, Code, CopyButton, Outcome, PanelNote, Row, SettingRow, showToast, SR_ONLY, Stack, StatusPill, useStrings, type Translate } from '@kit';
export { AGENT_SIGN_OUT, checksItself, heldByOther, useAgentSignIn } from './AgentSignIn.pure';
export type { SignInComp, Reread, SignInShown, AgentSignInState } from './AgentSignIn.pure';
import { AGENT_SIGN_OUT, type SignInComp, type Reread, type SignInShown, type AgentSignInState } from './AgentSignIn.pure';
import { alive, capture, type SignInResult } from '@core';
import { useId, type ReactNode } from 'react';
import { usePickRealm } from './PickRealm';
import strings from './agentSignIn.strings.en.json';
import s from './AgentSignIn.module.css';

type T = Translate<typeof strings>;

function failWords(t: T, r: Extract<SignInShown, { kind: 'refused' }>, computer: string, own: boolean): string {
  const why = { key: 'signin.why.key', disabled: 'signin.why.disabled', notThisBox: 'signin.why.notThisBox', computerLogin: 'signin.why.computerLogin', liveLogin: 'signin.why.liveLogin', workRunning: 'signin.why.workRunning', notChecked: '', ownerUnread: 'signin.why.ownerUnread', refused: 'signin.why.refused', cancelled: '', busy: '' }[r.reason];
  return `${t(own ? 'signin.notDone.own' : 'signin.notDone')} ${t(why as never, { computer })}`;
}

type SignInRefusal = Extract<SignInResult, { kind: 'unknown' | 'refused' | 'notAllowed' }>;

/** Why the agent on `computer` was not signed in, in the box's own words, for a place that signs it in as part of another
 *  action and shows its own notice. `notSignedIn` and `otherAccount`: what a status read shows; `shared`: what this session
 *  cannot do; `replaceable`: another account's sign-in that this agent can replace when it no longer works, and `replace` the
 *  words of that press; `signingIn`: what stands there while a press runs; `copyCommand`: the words of the button that copies
 *  AGENT_SIGN_OUT. */
export function useSignInWords(): (r: SignInRefusal | 'notSignedIn' | 'otherAccount' | 'shared' | 'replaceable' | 'replace' | 'signingIn' | 'copyCommand', computer: string) => string {
  const t = useStrings(strings);
  return (r, computer) => {
    if (r === 'replaceable') return t('signin.otherAccount.replace', { computer });
    if (r === 'replace') return t('signin.replace');
    if (r === 'signingIn') return t('signin.busy');
    if (r === 'copyCommand') return t('signin.copyCommand');
    if (r !== 'notSignedIn' && r !== 'otherAccount' && r !== 'shared' && r.kind === 'refused' && r.reason === 'notChecked') return t('signin.replaceNotChecked', { computer });
    if (r === 'notSignedIn') return t('signin.need.own', { computer });
    if (r === 'otherAccount') return t('signin.otherAccount', { computer });
    if (r === 'shared') return t('signin.shared');
    if (r.kind === 'unknown') return t('signin.unknown.own');
    if (r.kind === 'refused') return r.reason === 'cancelled' ? t('signin.cancelled') : r.reason === 'busy' ? t('signin.stillFinishing') : failWords(t, r, computer, true);
    return r.reason === 'shared' ? t('signin.shared') : r.reason === 'notOwner' ? t('signin.notOwner.signIn', { computer }) : r.reason === 'admin' ? t('signin.admin') : t('signin.otherAccount', { computer });
  };
}

/** The page's own read after a sign-in, for a place that goes away as soon as that read says "signed in": a toast says it, since
 *  the place no longer can. Only a person's press or Check again asks for this read (useAgentSignIn's `reread`), so a sign-in
 *  that came from elsewhere is not announced; nor is one of an account that is no longer the page's. It takes both the agent's
 *  own status (`proven`) and that read: a list of Bots that answers says nothing about the sign-in. `reread` must be about
 *  `computer` for as long as it runs. Two places that wait for one sign-in (core shares it) read at the same time: one toast. */
export function useSignedInSaid(computer: string, reread: () => Promise<boolean>): Reread {
  const t = useStrings(strings);
  return async (comp, proven) => {
    const ctx = capture();
    const shared = reading.get(comp.id) ?? { places: 0, said: false };
    reading.set(comp.id, shared);
    shared.places++;
    try {
      const ready = await reread();
      if (proven && ready && alive(ctx) && !shared.said) {
        shared.said = true;
        showToast({ title: t('signin.done', { computer }), tone: 'ok' });
      }
      return ready;
    } finally {
      if (--shared.places === 0) reading.delete(comp.id);
    }
  };
}
/** The reads of useSignedInSaid that are out, by computer: how many places wait, and whether one has said it. */
const reading = new Map<string, { places: number; said: boolean }>();

/** The command in a shown sentence. A right-to-left page puts invisible marks around its path (kit/strings.ts isolateLatin). */
const SIGN_OUT_SHOWN = new RegExp(AGENT_SIGN_OUT.split(' ').map((word) => `(?:\u2066${word}\u2069|${word})`).join(' '));

/** A sentence that may name the command that signs the agent out: the command as code, in one piece where a line has the room.
 *  Called, not mounted: the terminal lays out the pieces of a sentence itself. */
export function withSignOut(text: string): ReactNode {
  const found = SIGN_OUT_SHOWN.exec(text);
  return !found ? text : <>{text.slice(0, found.index)}<Code wholeWords>{AGENT_SIGN_OUT}</Code>{text.slice(found.index + found[0].length)}</>;
}

/** No realm is chosen: the realms to pick from. `atTop`: the words where none can be pressed here. */
function WhichRealm({ computer, atTop }: { computer: string; atTop: string }) {
  const pick = usePickRealm(computer);
  return <Band tone="neutral" live="off" actions={pick?.way}>{pick?.signIn ?? atTop}</Band>;
}

/** The box, the note for why the agent cannot work for the place, and what a press or Check again found. Its own row.
 *  `place` 'writer': `button` is the label of the place's own press (Write it for me, Send) and `myself` says the place has Write it
 *  myself; 'own': the box's own Sign the agent in button, and `need` the place's own sentence for a signed-out agent (not shown while
 *  nobody knows that it is: SignInComp `agent.unsure`).
 *  `pageNote`: the place's own note for any other reason (shown when no account, identity or shared-access note does).
 *  `blocked`: why the place's own press cannot go now, in the place's words (an empty idea, an ask under way); empty when it can.
 *  Try again is that press again, so it cannot go either, and the reason shows under it, tied to it (aria-describedby). */
export function AgentSignIn({ comp, state, place = 'writer', button = '', myself = false, need, pageNote, blocked = '' }: {
  comp: SignInComp | undefined; state: AgentSignInState; place?: 'writer' | 'own'; button?: string; myself?: boolean; need?: string; pageNote?: ReactNode; blocked?: string;
}) {
  const t = useStrings(strings);
  const whyId = useId();
  const contextId = useId();
  if (!comp) return null;
  const own = place === 'own';
  const computer = comp.name;
  const checkBtn = <Button size="sm" variant="ghost" busy={state.busy} onPress={() => void state.check()}>{t('signin.check')}</Button>;
  // Try again goes only when the press could: the hook's own checks (ticked, a realm, nothing holding it), and the place's.
  const retryBtn = <Button size="sm" variant="ghost" isDisabled={!state.canPress || state.busy || blocked !== ''} aria-describedby={blocked ? whyId : undefined} onPress={() => void state.press()}>{t('signin.retry')}</Button>;
  const why = comp.agent.writer ? undefined : comp.agent.writerWhy;
  // The page's newer account or identity note wins over an earlier proof's or unknown outcome's words (they no longer say what
  // stops the agent); the hook's hold still keeps any new sign-in out.
  const pageBlocks = why === 'account' || why === 'identity';
  // Another account's sign-in that the agent can replace when it no longer works: the one action, on the note that says so.
  const replaceBtn = state.replace ? <Button size="sm" busy={state.pressing} isDisabled={state.busy} onPress={() => void state.replacePress()}>{t(state.replace === 'again' ? 'signin.retry' : 'signin.replace')}</Button> : undefined;
  const notChecked = state.shown?.kind === 'refused' && state.shown.reason === 'notChecked';
  const otherWords = withSignOut(t(notChecked ? 'signin.replaceNotChecked' : state.replace ? 'signin.otherAccount.replace' : own ? 'signin.otherAccount' : 'signin.otherAccount.writer', { computer }));
  // What a replace press found is newer than that note, so it shows.
  const r = pageBlocks && !state.replaced && (state.shown?.kind === 'signedIn' || state.shown?.kind === 'unknown') ? null : state.shown;
  // The hook takes the box away for these (another press gets the same answer): Check again reads whether that changed.
  const inVain = r?.kind === 'refused' && (r.reason === 'disabled' || r.reason === 'notThisBox' || r.reason === 'computerLogin');
  // Check again stands once: the result's own band below has it for these, so the page's note leaves it out.
  const noteCheck = r?.kind === 'unknown' || (r?.kind === 'signedIn' && own) || inVain ? undefined : checkBtn;
  // No press here changes it: the command for the computer's terminal, and Check again for the way back from there.
  const signOutBtns = <><CopyButton text={AGENT_SIGN_OUT} label={t('signin.copyCommand')} withLabel />{noteCheck}</>;
  const otherBtns = replaceBtn ?? (notChecked ? undefined : signOutBtns);

  // A replace found that sign-in still working: that says all the page's own note would, with the same command.
  const live = r?.kind === 'refused' && r.reason === 'liveLogin';

  const showBox = !!state.box && r?.kind !== 'unknown' && r?.kind !== 'notAllowed' && r?.kind !== 'signedIn';
  const writer = showBox && !own;
  // What the press or Check again found.
  const resultNow = (): ReactNode => {
    if (state.pressing && !r) return <Band tone="neutral">{t('signin.busy')}</Band>;
    // The box's own button: "signed in" only while the page's own read shows it (any later read that does not takes it back);
    // until then the agent's word is reported as such, with Check again.
    if (r?.kind === 'signedIn' && own && (r.continue || !comp.agent.writer)) return <Band tone="neutral" actions={checkBtn}>{t('signin.unconfirmed.own', { computer })}</Band>;
    if (r?.kind === 'signedIn') return <Band tone="neutral" icon="check-circle">{t(!own && r.continue ? 'signin.doneContinue' : 'signin.done', { computer, button })}</Band>;
    if (r?.kind === 'unknown') return <Band tone="warn" actions={checkBtn} /* noDetails: signInAgent resolves a fixed result, never a rejection (the sign-in route is secret: no detail to show) */>{t(own ? 'signin.unknown.own' : 'signin.unknown')}</Band>;
    if (r?.kind === 'refused' && r.reason === 'busy') return <Band tone="warn" /* noDetails: signInAgent resolves a fixed result, never a rejection (nothing was asked or sent) */ actions={retryBtn}>{t('signin.stillFinishing')}</Band>;
    // A replace the agent could not check: the other-account words with Try again (the page's own note carries them when it shows).
    if (r?.kind === 'refused' && r.reason === 'notChecked') return why === 'account' ? null : <Band tone="warn" actions={replaceBtn} /* noDetails: replaceAgentLogin resolves a fixed result, never a rejection */>{otherWords}</Band>;
    if (r?.kind === 'refused' && r.reason === 'cancelled') return <Band tone="neutral">{t('signin.cancelled')}</Band>;
    if (r?.kind === 'refused') {
      const action = r.reason === 'ownerUnread' ? (state.replaced ? (why === 'account' ? undefined : replaceBtn) : retryBtn)
        : r.reason === 'key' || r.reason === 'refused' ? retryBtn
          : inVain ? checkBtn
            : live ? signOutBtns : undefined;
      const message = failWords(t, r, computer, own);
      // noDetails: the sign-in result has fixed words and carries no public rejection details.
      return writer ? (
        <Row>
          <Outcome outcome="failed" title={message} wrap />
          {action}
        </Row>
      ) : <Band tone="danger" actions={action} /* noDetails: only a fixed refusal reason is available */>{withSignOut(message)}</Band>;
    }
    // Another account, found by a press: the page's own note says it when the page already shows that (one note, one action).
    if (r?.kind === 'notAllowed' && r.reason === 'otherAccount') return why === 'account' ? null : <Band tone="warn" actions={otherBtns} /* noDetails: signInAgent resolves a fixed result, never a rejection (the sign-in route is secret: no detail to show) */>{otherWords}</Band>;
    if (r?.kind === 'notAllowed') return <Band tone="warn" /* noDetails: signInAgent resolves a fixed result, never a rejection (the sign-in route is secret: no detail to show) */>{t(r.reason === 'shared' ? (!own && myself ? 'signin.sharedMyself' : 'signin.shared') : r.reason === 'notOwner' ? (state.replaced ? 'signin.notOwner' : 'signin.notOwner.signIn') : 'signin.admin', { computer })}</Band>;
    return null;
  };
  const result = resultNow();

  // Try again shows in the result (the bands above): its reason, when the place blocks it, goes under it.
  const retryShown = r?.kind === 'refused' && (r.reason === 'busy' || r.reason === 'key' || r.reason === 'refused' || (r.reason === 'ownerUnread' && !state.replaced));
  const retryWhy = retryShown && blocked ? <p id={whyId} className={s.hint}>{blocked}</p> : null; // reason: one-line hint, why Try again cannot go yet

  // What the page shows now. The account and identity notes always show (above); a refusal or not-allowed result shows beside them.
  const noteNow = (): ReactNode => {
    if (why === 'account') return live ? null : <Band tone="warn" actions={otherBtns} /* noDetails: a fact the page's status read shows, not a rejection */>{otherWords}</Band>;
    if (why === 'identity') return <Band tone="neutral" actions={noteCheck}>{t('signin.identity', { computer })}</Band>;
    if (why === 'login' && !state.offered) return <Band tone="neutral" live="off">{t(!own && myself ? 'signin.sharedMyself' : 'signin.shared')}</Band>;
    if (pageNote) return pageNote;
    // Signed out with no realm chosen where the place needs one: the box stays, and this says why the press cannot go yet.
    if (state.box && comp.agentRealm === null) return <WhichRealm computer={comp.id} atTop={t(own ? 'signin.pickRealm.own' : 'signin.pickRealm')} />;
    return null;
  };
  const note = noteNow();

  // Keep consent outside any live region. Its description follows the selected action.
  const renew = state.box === 'renew';
  if (!showBox && !note && !result) return null;
  return (
    <div className={s.signIn} data-testid="agent-signin">
      {showBox && own ? (
        <PanelNote icon="agent">
          <Stack gap={3} align="start">
            {/* Nobody knows whether it is signed out: neither the place's words nor the box's say so, and asking again stands beside. */}
            <p className={s.signInText}>{(state.unsure ? undefined : need) ?? t(state.unsure ? 'signin.need.unsure' : 'signin.need.own', { computer })}</p>
            <Row>
              <Button size="sm" busy={state.pressing} isDisabled={!state.canPress || state.busy} onPress={() => void state.press()}>{t('signin.press')}</Button>
              {state.unsure ? checkBtn : null}
            </Row>
            <p className={s.hint}>{t('signin.hint.own')}</p>
          </Stack>
        </PanelNote>
      ) : null}
      {writer ? <span id={contextId} className={SR_ONLY}>{t(renew ? 'signin.needAgain' : 'signin.need', { computer })}</span> : null}
      {writer ? (
        <SettingRow
          wide
          label={t('signin.agent', { computer })}
          help={<StatusPill tone="neutral" dot>{t(renew ? 'signin.signedOut' : 'signin.notSignedIn')}</StatusPill>}
        >
          <Checkbox
            isSelected={state.checked}
            onChange={state.setChecked}
            isDisabled={state.busy}
            aria-describedby={contextId}
            label={t(renew ? 'signin.tickAgain' : 'signin.tick')}
            description={<span aria-live="polite">{state.checked ? t('signin.hint', { button }) : t(myself ? 'signin.offMyself' : 'signin.off')}</span>}
          />
        </SettingRow>
      ) : null}
      {note}
      {result}
      {retryWhy}
    </div>
  );
}
