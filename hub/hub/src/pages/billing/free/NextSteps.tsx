// The free server's next step inside the Free card: the claim, an invite code, or the short check, each with what its last press
// came to. The check opens in a tab of its own (core claim-check): while it runs its code stands here.
import { Band, Button, Facts, FieldRow, OutcomeBanner, TextField, formatTime, useStrings } from '@kit';
import { hostEnv, isFramed, openClaimCheck, reportNoPhone, resetClaimCheck, startClaimCheck, useClaimCheck } from '@core';
import { useRef, useState } from 'react';
import { ContactSupport } from './ContactSupport';
import { codeRefused, useInviteCode, type Send } from './claim';
import strings from './strings.en.json';
import s from './free.module.css';

export function ClaimStep({ claim }: { claim: Send<void> }) {
  const t = useStrings(strings);
  const said = {
    wait: <OutcomeBanner kind="not_sent" title={t('claim.wait')} body={null} /* noDetails: the page's own minute between two presses, nothing was sent */ />,
    stopped: <OutcomeBanner kind="failed" title={t('claim.support')} body={null} actions={<ContactSupport subject={t('claim.support')} />} /* noDetails: an answer that worked says it needs Support */ />,
    failed: <OutcomeBanner kind="failed" error={claim.last} title={t('claim.failed')} body={null} />,
    unsent: <OutcomeBanner kind="not_sent" error={claim.last} />,
    pending: <OutcomeBanner kind="pending" body={t('claim.unclear')} attempt={claim.hold} {...(claim.forget ? { onDismiss: claim.forget } : {})} /* noDetails: a send whose answer was lost, not a refusal */ />,
    moved: null,
    done: null,
  };
  return (
    <>
      <div className={s.do}><Button variant="primary" busy={claim.busy} isDisabled={claim.isDisabled} onPress={() => claim.press()}>{t('ready.claim')}</Button></div>
      {claim.says && said[claim.says] && <div className={s.said}>{said[claim.says]}</div>}
    </>
  );
}

/** `failed`: the code given at sign-up did not work. */
export function CodeStep({ failed, refresh }: { failed: boolean; refresh: () => void }) {
  const t = useStrings(strings);
  const send = useInviteCode(refresh);
  const [code, setCode] = useState('');
  const [error, setError] = useState<'none' | 'empty' | 'edited'>('none');
  const pressed = useRef(false);
  const refused = error !== 'edited' && (codeRefused(send) || (failed && send.says === null));
  const redeem = () => {
    pressed.current = true;
    if (!code.trim()) { setError('empty'); return; }
    setError('none');
    // It stays in the field: refused or unanswered, it can be corrected or sent again.
    send.press(code);
  };
  return (
    <>
      <div className={s.do}>
        <FieldRow gap={2}>
          <TextField aria-label={t('invite.field')} placeholder={t('invite.field')} width="sm" value={code} onChange={(v) => { setCode(v); setError('edited'); }}
            errorMessage={error === 'empty' ? t('invite.empty') : refused ? t('invite.refused') : undefined} focusOnError={pressed.current} />
          <Button variant="primary" busy={send.busy} isDisabled={send.isDisabled} onPress={redeem}>{t('invite.redeem')}</Button>
        </FieldRow>
      </div>
      {send.says === 'pending' && <div className={s.said}><OutcomeBanner kind="pending" body={t('invite.unclear')} attempt={send.hold} {...(send.forget ? { onDismiss: send.forget } : {})} /* noDetails: a send whose answer was lost, not a refusal */ /></div>}
      {send.says === 'stopped' && <div className={s.said}><OutcomeBanner kind="failed" title={t('invite.stopped')} body={null} /* noDetails: an answer that worked says the code does not fit this account */ /></div>}
      {send.says === 'failed' && !codeRefused(send) && <div className={s.said}><OutcomeBanner kind="failed" error={send.last} title={t('invite.trouble')} body={null} /></div>}
      {send.says === 'unsent' && <div className={s.said}><OutcomeBanner kind="not_sent" error={send.last} /></div>}
    </>
  );
}

/** `phone`: the check asks for its phone step. */
export function CheckStep({ phone, refresh }: { phone: boolean; refresh: () => void }) {
  const t = useStrings(strings);
  const check = useClaimCheck();
  if (hostEnv().browserPage !== true || isFramed()) return <div className={s.said}><Band icon="info">{t('check.elsewhere')}</Band></div>;
  const { phase } = check;
  const onPhone = phone || check.phone === true;
  const words = phase === 'running' ? t('check.running') : phase === 'failed' ? t('check.failed') : phase === 'expired' ? t('check.expired')
    : phase === 'unavailable' ? t('check.unavailable') : phase === 'off' ? t('check.off')
      : phase === 'limited' ? (check.retryAt ? t('check.limitedUntil', { time: formatTime(check.retryAt) }) : t('check.limited')) : null;
  // A check that was switched off or whose wait is over is forgotten first, so that the next answer can offer it again.
  const again = () => {
    if (phase === 'off' || (phase === 'limited' && !(check.retryAt && Date.parse(check.retryAt) > Date.now()))) resetClaimCheck();
    refresh();
  };
  const waits = phase === 'off' || phase === 'limited';
  const busy = phase === 'starting';
  return (
    <>
      {words && <p role="status">{words}</p>}
      {phase === 'running' && check.matchCode && <div className={s.said}><Facts layout="spec" columns={1} items={[{ label: t('check.code'), value: check.matchCode, mono: true, copy: check.matchCode }]} /></div>}
      <div className={`${s.do} ${s.steps}`}>
        {waits ? <Button variant="secondary" onPress={again}>{t('again')}</Button> : (
          <Button variant="primary" busy={busy} isDisabled={busy || check.noPhoneSending === true} onPress={() => { if (phase === 'running') openClaimCheck(); else void startClaimCheck(); }}>
            {t(phase === 'running' ? 'check.open' : phase === 'failed' || phase === 'unavailable' ? 'check.again' : 'check.go')}
          </Button>
        )}
        {onPhone && phase !== 'off' && <Button variant="secondary" busy={check.noPhoneSending === true} isDisabled={check.noPhoneSending === true || busy} onPress={() => void reportNoPhone()}>{t('check.noPhone')}</Button>}
      </div>
      {onPhone && <p className={s.limit}>{t('check.whyPhone')}</p>}
    </>
  );
}
