// Change password, in a drawer: current, new with a live rules checklist, again. Passwords live only in the
// fields: cleared after every send, never kept or logged. A wrong current password is said under that field;
// a change whose outcome is unknown locks the drawer (Check again reads it back, nothing is resent). An account that
// has no password has none to change: the drawer then says so, offers the mail that sets one, in place of the form.
import { Button, Drawer, DrawerCancel, OutcomeBanner, RuleChecklist, SecretInput, useStrings, useWipeOn } from '@kit';
import { useEffect, useState } from 'react';
import { type Change, pressContext, useArmedHolds, useChangePassword, useProfile } from '../data';
import { errorKey, limitWords, refusal, passwordChecks, passwordErrors, weakPasswordRefusal, type PasswordErrors, type PasswordProblem } from '../logic';
import strings from '../strings.en.json';
import { DismissNote } from './DismissNote';
import { LockedFooter } from './Footers';
import { locks, releaseOp, stillOut, useOpLock } from './locks';
import { NoPasswordBanner } from './NoPasswordBanner';
import s from './Rules.module.css';

const FORM = 'account-password-form';


const FIELD_ERROR: Record<PasswordProblem, 'pw.eCurrent' | 'pw.eWeak' | 'pw.eLong' | 'pw.eSame' | 'pw.eAgain'> = {
  required: 'pw.eCurrent',
  weak: 'pw.eWeak',
  long: 'pw.eLong',
  same: 'pw.eSame',
  mismatch: 'pw.eAgain',
};

export interface PasswordSheetProps {
  open: boolean;
  onClose: () => void;
  /** The change went through: every session of the account is now ended. */
  onChanged: () => void;
  /** Sign in again after an outcome nobody could confirm: the password may or may not have changed. */
  onUnsure: () => void;
}

/** Drawer to change the account password, or send a reset link when none is set. */
export function PasswordSheet({ open, onClose, onChanged, onUnsure }: PasswordSheetProps) {
  const t = useStrings(strings);
  const change = useChangePassword();
  const profile = useProfile();
  const lock = useOpLock('password');
  // Core's own hold counts too: after a reload or in another tab the page lock is empty while core still holds the change.
  const held = lock === 'pending' || change.pending;
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [errors, setErrors] = useState<PasswordErrors & { server?: string }>({});
  const [banner, setBanner] = useState<string | null>(null);
  // One form per send: an answered send empties the fields, and the form that follows starts at its first field.
  const [round, setRound] = useState(0);
  // The read-back could not tell: the change may have gone through (never worded as a failure).
  const [unsure, setUnsure] = useState(false);
  // The last Start over found its holds already replaced or freed: nothing was dismissed.
  const [nothing, setNothing] = useState(false);
  // The holds the warning was shown over: a press frees those, not what core holds by then (a newer attempt stays).
  const armed = useArmedHolds(unsure, change.heldNow, undefined, () => locks.version('password'));
  // The holds and the page lock version the warning was shown over, taken in this render: the kit's question keeps the
  // Stop tracking of the render it was opened in, so its confirm frees exactly these.
  const shownRows = armed.token(), shownV = armed.version();
  const [checking, setChecking] = useState(false);
  // No password is set on the account: the profile says so, or (an API that does not report it) the server refused
  // the change for that reason. There is no current password to type, so the form is off.
  const [passwordRefusal, setPasswordRefusal] = useState<Change>();
  const noPassword = !held && (profile.data?.hasPassword === false || !!passwordRefusal);
  useEffect(() => {
    if (noPassword) {
      setCurrent('');
      setNext('');
      setAgain('');
    }
  }, [noPassword]);

  // Signing in again is the one sure way to learn which password works: the account's sessions end with a change.
  const signInAgain = () => {
    onUnsure();
    close();
  };

  const close = () => {
    setCurrent('');
    setNext('');
    setAgain('');
    setErrors({});
    setBanner(null);
    setUnsure(false);
    setNothing(false);
    setPasswordRefusal(undefined);
    onClose();
  };

  const submit = async () => {
    // A 'sent' lock is a send still out (this sheet remounted, a different new password): nothing goes twice.
    if (change.running || lock || noPassword) return;
    setBanner(null);
    const found = passwordErrors(current, next, again);
    setErrors(found ?? {});
    if (found) return;
    // What the refusal below is judged against: the fields as sent (they are emptied right after), and what the profile
    // said about the account's password.
    const sent = { current, next, hasPassword: profile.data?.hasPassword };
    const ep = locks.sent('password');
    const r = await change.run({ current, password: next });
    setCurrent('');
    setNext('');
    setAgain('');
    // The three fields are empty again: the next thing to type is the current password, so the form starts over with
    // the focus there (a new form mounts and its first field takes the focus, as when the drawer opened).
    setRound((n) => n + 1);
    locks.settle('password', stillOut(r), ep);
    if (r.outcome === 'done') {
      onChanged();
      close();
    } else if (!stillOut(r) && (r.outcome === 'failed' || r.outcome === 'not_sent')) {
      const key = errorKey(refusal(r), 'password');
      // The account has no password to check: the drawer turns into the way to set the first one.
      if (r.code === 'PASSWORD_NOT_SET') setPasswordRefusal({ outcome: r.outcome, ...refusal(r) });
      // The server's own password rule, when nothing else can be behind a plain 400 (logic weakPasswordRefusal).
      else if (weakPasswordRefusal(r, sent)) setErrors({ password: 'weak' });
      else if (key === 'err.password') setErrors({ server: t(key) });
      else if (key === 'err.tooMany') {
        const wait = limitWords(refusal(r));
        setBanner(wait.key === 'err.tooManyWait' ? t(wait.key, wait.vars) : t(wait.key));
      } else setBanner(t(key));
    }
  };

  // A password change has no operation-specific read-back (a profile read answers the same either way, and a 401
  // can come from a session ended elsewhere), so a check never settles it: the drawer says so and offers the way out.
  const check = async () => {
    setChecking(true);
    // The change has no proves, so core's read-back frees nothing: the verdict stays unknown and only the warned Start over releases it.
    await Promise.all([change.readBack(), profile.refetch()]);
    setChecking(false);
    // An inconclusive Check again is the person's refresh: the warning is shown over the holds held now.
    armed.retake();
    setNothing(false);
    setUnsure(true);
  };

  // The context ended (account or realm switch, sign-out, page hide): typed passwords go with the drawer.
  useWipeOn(close);

  const checks = passwordChecks(current, next, again);

  return (
    <Drawer overlayId="account-password-sheet" resizeKey="account-password"
      isOpen={open}
      onOpenChange={(o) => {
        if (!o) close();
      }}
      title={t(noPassword ? 'pw.set' : 'pw.change')}
      subtitle={noPassword ? undefined : t('pw.signsOut')}
      size="sm"
      height="fit"
      dirty={!held && !noPassword && Boolean(current || next || again)}
      {...(change.running ? {} : { guardParams: ['sheet'] })}
      busy={change.running}
      footer={
        held ? (
          <LockedFooter onClose={close} onCheck={() => void check()} checking={checking} />
        ) : noPassword ? (
          <DrawerCancel label={t('sheet.close')} />
        ) : (
          <>
            <DrawerCancel />
            <Button variant="primary" type="submit" form={FORM} busy={change.running}>
              {t('pw.save')}
            </Button>
          </>
        )
      }
    >
      {held && (
        <div className={s.banner}>
          <OutcomeBanner
            kind="pending"
            known={unsure ? t('check.unknownPw') : undefined}
            checkLine={unsure ? t('check.checkLinePw') : undefined}
            stopLine={unsure ? t('check.stopLine') : undefined}
            // Sign in again sits on the banner that explains it, so the foot keeps Close and Check again only.
            actions={<Button size="sm" onPress={signInAgain}>{t('pw.signInAgain')}</Button>}
            // The warned Stop tracking (the kit asks first) frees the holds shown when its warning armed, each by its
            // token (a newer attempt that replaced one stays held). The page lock settles only once core stored the free,
            // in the context it was confirmed in, and only the lock version the warning was shown over.
            attempt={shownRows}
            onDismiss={
              unsure === true && shownRows
                ? () => {
                    const at = pressContext(), v = shownV;
                    void change.dismissRows(shownRows).then((freed) => {
                      if (!at.still()) return;
                      if (!freed) {
                        setNothing(true);
                        return;
                      }
                      // Only core held it (a reload, another tab): no page lock to settle, the warning goes.
                      if (releaseOp('password', v) || locks.snapshot().get('password') === undefined) setUnsure(false);
                    });
                  }
                : undefined
            }
          />
        </div>
      )}
      {held && <DismissNote show={nothing} />}
      {noPassword ? <NoPasswordBanner asks="change" error={passwordRefusal} /> : banner && <div className={s.banner}><OutcomeBanner kind="failed" title={t('pw.failedTitle')} body={banner} /></div>}
      {!noPassword && (
        <form
          key={round}
          id={FORM}
          className={s.form}
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className={s.current}>
            <SecretInput
              kind="current-password"
              label={t('pw.current')}
              // eslint-disable-next-line jsx-a11y/no-autofocus
              autoFocus
              reveal={false}
              isDisabled={held}
              value={current}
              onChange={setCurrent}
              errorMessage={errors.server ?? (errors.current ? t(FIELD_ERROR[errors.current]) : undefined)}
            />
          </div>
          <SecretInput
            kind="new-password"
            label={t('pw.new')}
            reveal={false}
            isDisabled={held}
            value={next}
            onChange={setNext}
            errorMessage={errors.password ? t(FIELD_ERROR[errors.password]) : undefined}
          />
          <SecretInput
            kind="new-password"
            label={t('pw.again')}
            reveal={false}
            isDisabled={held}
            value={again}
            onChange={setAgain}
            errorMessage={errors.again ? t(FIELD_ERROR[errors.again]) : undefined}
          />
          <RuleChecklist
            label={t('pw.rulesLabel')}
            rules={[
              { id: 'length', label: t('pw.ruleLength'), met: checks.length },
              { id: 'classes', label: t('pw.ruleClasses'), met: checks.classes },
              { id: 'differs', label: t('pw.ruleDiffers'), met: checks.differs },
            ]}
          />
        </form>
      )}
    </Drawer>
  );
}
