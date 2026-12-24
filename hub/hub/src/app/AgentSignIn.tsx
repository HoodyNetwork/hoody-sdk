// Agent sign-in for writers and standalone actions. A writer asks for consent before its next action.
// Only a checked status allows writing. An uncertain outcome offers a read-only check.
import { Band, Button, Checkbox, Outcome, PanelNote, Row, SettingRow, SR_ONLY, Stack, StatusPill, useStrings, type Translate } from '@kit';
export { useAgentSignIn } from './AgentSignIn.pure';
export type { SignInComp, Reread, SignInShown, AgentSignInState } from './AgentSignIn.pure';
import type { SignInComp, SignInShown, AgentSignInState } from './AgentSignIn.pure';
import { useId, type ReactNode } from 'react';
import strings from './agentSignIn.strings.en.json';
import s from './AgentSignIn.module.css';

type T = Translate<typeof strings>;

function failWords(t: T, r: Extract<SignInShown, { kind: 'refused' }>, computer: string, own: boolean): string {
  const why = { key: 'signin.why.key', disabled: 'signin.why.disabled', notThisBox: 'signin.why.notThisBox', computerLogin: 'signin.why.computerLogin', liveLogin: 'signin.why.liveLogin', workRunning: 'signin.why.workRunning', notChecked: '', ownerUnread: 'signin.why.ownerUnread', refused: 'signin.why.refused', cancelled: '', busy: '' }[r.reason];
  return `${t(own ? 'signin.notDone.own' : 'signin.notDone')} ${t(why as never, { computer })}`;
}

/** The box, the note for why the agent cannot work for the place, and what a press or Check again found. Its own row.
 *  `place` 'writer': `button` is the label of the place's own press (Write it for me, Send) and `myself` says the place has Write it
 *  myself; 'own': the box's own Sign the agent in button, and `need` the place's own sentence for a signed-out agent.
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
  const otherWords = t(notChecked ? 'signin.replaceNotChecked' : state.replace ? 'signin.otherAccount.replace' : own ? 'signin.otherAccount' : 'signin.otherAccount.writer', { computer });
  // What a replace press found is newer than that note, so it shows.
  const r = pageBlocks && !state.replaced && (state.shown?.kind === 'signedIn' || state.shown?.kind === 'unknown') ? null : state.shown;

  const showBox = !!state.box && r?.kind !== 'unknown' && r?.kind !== 'notAllowed' && r?.kind !== 'signedIn';
  const writer = showBox && !own;
  let result: ReactNode = null;
  if (state.pressing && !r) result = <p className={s.hint} role="status">{t('signin.busy')}</p>; // reason: one-line busy hint while the press runs
  // The box's own button: "signed in" only while the page's own read shows it (any later read that does not takes it back);
  // until then the agent's word is reported as such, with Check again.
  else if (r?.kind === 'signedIn' && own && (r.continue || !comp.agent.writer)) result = <Band tone="neutral" actions={checkBtn}>{t('signin.unconfirmed.own', { computer })}</Band>;
  else if (r?.kind === 'signedIn') result = <Band tone="neutral" icon="check-circle">{t(!own && r.continue ? 'signin.doneContinue' : 'signin.done', { computer, button })}</Band>;
  else if (r?.kind === 'unknown') result = <Band tone="warn" actions={checkBtn} /* noDetails: signInAgent resolves a fixed result, never a rejection (the sign-in route is secret: no detail to show) */>{t(own ? 'signin.unknown.own' : 'signin.unknown')}</Band>;
  else if (r?.kind === 'refused' && r.reason === 'busy') result = <Band tone="warn" /* noDetails: signInAgent resolves a fixed result, never a rejection (nothing was asked or sent) */ actions={retryBtn}>{t('signin.stillFinishing')}</Band>;
  // A replace the agent could not check: the other-account words with Try again (the page's own note carries them when it shows).
  else if (r?.kind === 'refused' && r.reason === 'notChecked') result = why === 'account' ? null : <Band tone="warn" actions={replaceBtn} /* noDetails: replaceAgentLogin resolves a fixed result, never a rejection */>{otherWords}</Band>;
  else if (r?.kind === 'refused' && r.reason === 'cancelled') result = <p className={s.hint} role="status">{t('signin.cancelled')}</p>; // reason: one-line quiet hint, nothing changed
  else if (r?.kind === 'refused') {
    const action = r.reason === 'ownerUnread' ? (state.replaced ? (why === 'account' ? undefined : replaceBtn) : retryBtn)
      : r.reason === 'key' || r.reason === 'refused' ? retryBtn
        // The hook takes the box away for these (another press gets the same answer): Check again reads whether that changed.
        : r.reason === 'disabled' || r.reason === 'notThisBox' || r.reason === 'computerLogin' ? checkBtn : undefined;
    const message = failWords(t, r, computer, own);
    // noDetails: the sign-in result has fixed words and carries no public rejection details.
    result = writer ? (
      <Row>
        <Outcome outcome="failed" title={message} wrap />
        {action}
      </Row>
    ) : <Band tone="danger" actions={action} /* noDetails: only a fixed refusal reason is available */>{message}</Band>;
  }
  // Another account, found by a press: the page's own note says it when the page already shows that (one note, one action).
  else if (r?.kind === 'notAllowed' && r.reason === 'otherAccount') result = why === 'account' ? null : <Band tone="warn" actions={replaceBtn} /* noDetails: signInAgent resolves a fixed result, never a rejection (the sign-in route is secret: no detail to show) */>{otherWords}</Band>;
  else if (r?.kind === 'notAllowed') result = <Band tone="warn" /* noDetails: signInAgent resolves a fixed result, never a rejection (the sign-in route is secret: no detail to show) */>{t(r.reason === 'shared' ? (!own && myself ? 'signin.sharedMyself' : 'signin.shared') : r.reason === 'notOwner' ? (state.replaced ? 'signin.notOwner' : 'signin.notOwner.signIn') : 'signin.admin', { computer })}</Band>;

  // Try again shows in the result (the bands above): its reason, when the place blocks it, goes under it.
  const retryShown = r?.kind === 'refused' && (r.reason === 'busy' || r.reason === 'key' || r.reason === 'refused' || (r.reason === 'ownerUnread' && !state.replaced));
  const retryWhy = retryShown && blocked ? <p id={whyId} className={s.hint}>{blocked}</p> : null; // reason: one-line hint, why Try again cannot go yet

  // What the page shows now. The account and identity notes always show (above); a refusal or not-allowed result shows beside them.
  let note: ReactNode = null;
  if (why === 'account') note = <Band tone="warn" actions={replaceBtn} /* noDetails: a fact the page's status read shows, not a rejection */>{otherWords}</Band>;
  else if (why === 'identity') note = <Band tone="neutral" actions={checkBtn}>{t('signin.identity', { computer })}</Band>;
  else if (why === 'login' && !state.offered) note = <p className={s.hint}>{t(!own && myself ? 'signin.sharedMyself' : 'signin.shared')}</p>;
  else if (pageNote) note = pageNote;
  // Signed out with no realm chosen where the place needs one: the box stays, and this says why the press cannot go yet.
  else if (state.box && comp.agentRealm === null) note = <p className={s.hint}>{t(own ? 'signin.pickRealm.own' : 'signin.pickRealm')}</p>;

  // Keep consent outside any live region. Its description follows the selected action.
  const renew = state.box === 'renew';
  if (!showBox && !note && !result) return null;
  return (
    <div className={s.signIn} data-testid="agent-signin">
      {showBox && own ? (
        <PanelNote icon="agent">
          <Stack gap={3} align="start">
            <p className={s.signInText}>{need ?? t('signin.need.own', { computer })}</p>
            <Button size="sm" busy={state.pressing} isDisabled={!state.canPress || state.busy} onPress={() => void state.press()}>{t('signin.press')}</Button>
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
