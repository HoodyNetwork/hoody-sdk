// Change the account email, in a drawer. The new address and the current password go to the server, which
// mails a confirm link to the new address; nothing changes until it is opened. With 2FA on, core's prompt asks for
// the code (OTP_REQUIRED), as for every 2FA-gated change. The address is judged before it is sent (empty, not an
// address, unchanged). The password field is emptied as the send starts and whenever the drawer is locked: it never
// waits in the drawer for a prompt, a recovery or another tab's send. A send whose outcome is unknown locks the
// drawer: Check again reads the profile back, and only the asked address waiting proves it; nothing is resent.
import { keepsChanges, onBump } from '@core';
import { Button, Drawer, DrawerCancel, Facts, OutcomeBanner, SecretInput, StatusLine, TextField, Why, formatDate, useStrings, useWipeOn } from '@kit';
import { useEffect, useRef, useState } from 'react';
import { type Change, type EmailPress, emailKey, emailPressIn, emailPressOf, emailStartProves, emailStartSeen, pressContext, useArmedHolds, useEmailStart, useProfile } from '../data';
import { pageFaq } from '../faq';
import { emailErrorKey, emailProblem, limitWords, refusal } from '../logic';
import strings from '../strings.en.json';
import { LockedFooter } from './Footers';
import { locks, releaseOp, stillOut, useOpLock } from './locks';
import { NoPasswordBanner } from './NoPasswordBanner';
import s from './Rules.module.css';

const FORM = 'account-email-form';
const FIELD_ERROR = { empty: 'e.eEmpty', invalid: 'e.eInvalid', same: 'e.eSame' } as const;

// The address of the last send and what the profile showed at its press (never a secret), kept across the drawer's
// remounts so Check again judges the profile against this send, not against whatever is waiting now. Dropped with the
// page's locks (account change, sign-out).
let lastAsked: string | null = null;
let lastPress: EmailPress | null = null;
onBump((reason) => {
  if (!keepsChanges(reason)) {
    lastAsked = null;
    lastPress = null;
  }
});

/** The address core's current hold of the change names; null when it names none. */
function holdEmailOf(rows: readonly { identity: unknown }[]): string | null {
  for (const r of rows) {
    const e = (r.identity as { email?: unknown } | null)?.email;
    if (typeof e === 'string' && e) return e;
  }
  return null;
}
/** The press core's current hold of the change carries (the one naming an address); undefined when none does. */
function holdPressOf(rows: readonly { identity: unknown }[]): EmailPress | undefined {
  for (const r of rows) {
    const e = (r.identity as { email?: unknown } | null)?.email;
    if (typeof e === 'string' && e) return emailPressIn(r.identity);
  }
  return undefined;
}

/** Which request Check again reads, and whether it is this tab's. A tab announces only its own request: the address it
 *  asked, the address core holds and the address the profile waits on are one. A hold another tab put in place of this
 *  tab's send (`own`: this tab's lock is still out) leaves this send's outcome unknown; Check again then reads the other
 *  tab's request (`other`), and a proof says that one is waiting, never that this tab sent it. Without a send of its
 *  own (recovering after a reload) the tab reads core's hold. */
export function checkTarget(own: boolean, asked: string | null, rows: readonly { identity: unknown }[]): { email: string | null; other: boolean } {
  const hold = holdEmailOf(rows);
  if (!own) return { email: hold, other: false };
  if (hold !== null && hold !== asked) return { email: hold, other: true };
  return { email: asked, other: false };
}

export interface EmailSheetProps {
  open: boolean;
  onClose: () => void;
  /** A confirm link was sent to this address: by this tab, or (`other`) by the tab whose send replaced this one's.
   *  `confirmed`: a Check again found the link already opened (the address is now the account's). */
  onSent: (email: string, other: boolean, confirmed?: boolean) => void;
}

/** The current primary address is known: a profile read that succeeded and names an address. */
function currentKnown(p: { data?: { email: string }; isError: boolean }): boolean {
  return !!p.data && !p.isError && /^[^\s@]+@[^\s@]+$/.test(p.data.email.trim());
}

/** Drawer to request an email address change with confirmation link. */
export function EmailSheet({ open, onClose, onSent }: EmailSheetProps) {
  const t = useStrings(strings);
  const profile = useProfile();
  const start = useEmailStart();
  const lock = useOpLock('email');
  // Core's own hold of the change survives a reload (the page's lock does not): either one locks the drawer.
  const held = lock === 'pending' || start.pending;
  const current = profile.data?.email ?? '';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [banner, setBanner] = useState<{ text: string; error: Change } | null>(null);
  // An account without a password (a GitHub or Google sign-up, for one) cannot give the one this change asks for: the drawer says
  // so before anything is typed, and offers the mail whose link sets one (the password row's own action and state).
  // Only a profile that says so counts; otherwise the server's refusal (PASSWORD_NOT_SET) brings the same action.
  const passwordRefusal = banner?.error.code === 'PASSWORD_NOT_SET' ? banner.error : undefined;
  const noPassword = !held && (profile.data?.hasPassword === false || !!passwordRefusal);
  const [checking, setChecking] = useState(false);
  // The profile read a submit makes before its send: the drawer is busy from the press, and a second press waits.
  const [reading, setReading] = useState(false);
  const readingRef = useRef(false);
  // This drawer is still the one shown. Closed (Discard, Back, the URL), a submit still reading sends nothing, and an
  // answer that comes later never closes the drawer opened since: the page has one `sheet` for them all.
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);
  const [unsure, setUnsure] = useState(false);
  const [nothing, setNothing] = useState(false);
  const armed = useArmedHolds(unsure, start.heldNow, undefined, () => locks.version('email'));
  // The holds and the page lock version the warning was shown over, taken in this render: the kit's question keeps the
  // Stop tracking of the render it was opened in, so its confirm frees exactly these.
  const shownRows = armed.token(), shownV = armed.version();

  const forgetSecrets = () => setPassword('');
  // A locked drawer (this send, a send from another mount or tab, a recovery) keeps no password typed before it.
  useEffect(() => {
    if (held || noPassword) setPassword('');
  }, [held, noPassword]);
  const close = () => {
    setEmail('');
    forgetSecrets();
    setErrors({});
    setBanner(null);
    setUnsure(false);
    setNothing(false);
    onClose();
  };
  // The context ended (account or realm switch, sign-out, page hide): everything typed goes with the drawer.
  useWipeOn(close);

  // Another tab's send replaced this tab's: the banner says this one's outcome is unknown and that Check again reads theirs.
  const replaced = held ? checkTarget(!!lock, lastAsked, start.heldNow()) : null;
  const otherEmail = replaced?.other ? replaced.email : null;

  const lockedText = (): string => {
    const until = profile.data?.undoUntil;
    return until ? t('e.locked', { date: formatDate(until) }) : t('e.lockedNoDate');
  };

  const submit = async () => {
    // A 'sent' lock is a send still out (this drawer remounted): nothing goes twice.
    if (readingRef.current || start.running || lock || held || noPassword) return;
    setBanner(null);
    const problem = emailProblem(email, current);
    const next: typeof errors = {};
    // The address the change is asked from must be known: an unread profile, one whose answer named no address, or a
    // refresh that failed (cached data only) cannot tell an unchanged address from a new one, and a lost answer could
    // then be read back as a change confirmed (emailStartSeen 'confirmed').
    if (!currentKnown(profile)) next.email = t('e.eNoCurrent');
    else if (problem) next.email = t(FIELD_ERROR[problem]);
    if (!password) next.password = t('e.ePassword');
    setErrors(next);
    if (Object.keys(next).length) return;
    // The press is what a read answered at this submit shows (never the cached profile): a link another device asked
    // since the last read is then part of what was there before this send.
    readingRef.current = true;
    setReading(true);
    let fresh: Awaited<ReturnType<typeof profile.refetch>>;
    try {
      fresh = await profile.refetch();
    } finally {
      readingRef.current = false;
      setReading(false);
    }
    // The drawer was closed while that read was out: the person let the change go, so nothing is sent.
    if (!aliveRef.current) return;
    const now = currentKnown(fresh) ? fresh.data : undefined;
    const late = now ? emailProblem(email, now.email) : null;
    if (!now || late) {
      setErrors({ email: t(late ? FIELD_ERROR[late] : 'e.eNoCurrent') });
      return;
    }
    const press = emailPressOf(now);
    const asked = email.trim();
    const sentPassword = password;
    // The password leaves the drawer as the send starts (a 2FA prompt can keep the send open for minutes).
    forgetSecrets();
    lastAsked = emailKey(asked);
    lastPress = press;
    const ep = locks.sent('email');
    const r = await start.run({ email: asked, password: sentPassword, press });
    locks.settle('email', stillOut(r), ep);
    // Only a send still out is judged by its press later.
    if (!stillOut(r)) lastPress = null;
    if (r.outcome === 'done') {
      onSent(emailKey(asked), false);
      if (aliveRef.current) close();
    } else if (r.cancelled) {
      // Cancel on the two-step code prompt: nothing was sent and nothing is said; the address stays as typed.
    } else if (!stillOut(r) && (r.outcome === 'failed' || r.outcome === 'not_sent')) {
      const key = emailErrorKey(refusal(r), profile.data?.emailVerified);
      if (key === 'e.locked') void profile.refetch();
      // Too many tries: a lockout after wrong codes lasts 15 minutes, and the answer names it.
      const wait = limitWords(refusal(r));
      const text = key === 'e.locked' ? lockedText() : key !== 'err.tooMany' ? t(key) : wait.key === 'err.tooManyWait' ? t(wait.key, wait.vars) : t(wait.key);
      setBanner({ text, error: { outcome: r.outcome, ...refusal(r) } });
    }
  };

  // Only the profile showing the address this send asked, waiting or already confirmed (emailStartSeen), proves it, in
  // the read taken after core's read-back: a read-back that is true because no hold is left, or an address another
  // device asked, proves nothing.
  const check = async () => {
    const v = locks.version('email');
    const own = locks.snapshot().get('email') !== undefined;
    const rows = start.heldNow();
    const target = checkTarget(own, lastAsked, rows);
    // The press of the send Check again reads: core's hold's own, else this tab's last send's.
    const press = !own || target.other ? holdPressOf(rows) : (lastPress ?? undefined);
    setChecking(true);
    const proven = await start.readBack();
    const r = await profile.refetch();
    setChecking(false);
    // The same bound rule as core's proof: a state that was there at the press, or a send with no press known, says
    // nothing was sent.
    const bound = !r.isError && r.data && target.email ? emailStartProves({ email: target.email, press }, [[r.data]]) : undefined;
    if (proven && bound === 'applied' && (own ? releaseOp('email', v) : locks.snapshot().get('email') === undefined)) {
      lastAsked = null;
      lastPress = null;
      onSent(target.email!, target.other, emailStartSeen(r.data, target.email) === 'confirmed');
      if (aliveRef.current) close();
    } else if (proven && press === undefined && own && rows.length === 0 && releaseOp('email', v)) {
      // Core holds nothing and this tab has no press to judge by: its own tab lock goes, without saying it was sent.
      lastAsked = null;
      setUnsure(false);
    } else {
      armed.retake();
      setNothing(false);
      setUnsure(true);
    }
  };

  return (
    <Drawer
      overlayId="account-email-sheet"
      isOpen={open}
      onOpenChange={(o) => {
        if (!o) close();
      }}
      resizeKey="account-email"
      title={t('e.title')}
      subtitle={noPassword ? undefined : t('e.leadShort')}
      size="sm"
      height="fit"
      dirty={!held && !noPassword && (email !== '' || password !== '')}
      {...(reading || start.running ? {} : { guardParams: ['sheet'] })}
      busy={reading || start.running}
      footer={
        held ? (
          <LockedFooter onClose={close} onCheck={() => void check()} checking={checking} />
        ) : noPassword ? (
          <DrawerCancel label={t('sheet.close')} />
        ) : (
          <>
            <DrawerCancel />
            <Button variant="primary" type="submit" form={FORM} busy={reading || start.running}>
              {t('e.send')}
            </Button>
          </>
        )
      }
    >
      {/* The outcome first, then the current address, the form, and the Why below it. */}
      {held && (
        <div className={s.banner}>
          <OutcomeBanner
            kind="pending"
            // noDetails: a send whose answer never came has no rejection to show; the banner offers the read-back. The
            // "nothing stopped" note answers the banner's warned Stop tracking, so it is the banner's last sentence (the
            // banner is an alert: the note is announced as it appears).
            body={
              otherEmail || unsure || nothing
                ? [
                    otherEmail ? t('e.replaced', { email: otherEmail }) : unsure ? t('check.unknown') : '',
                    unsure ? t('check.dismissWarn') : '',
                    nothing ? t('check.nothing') : '',
                  ]
                    .filter(Boolean)
                    .join(' ')
                : undefined
            }
            // The warned Stop tracking: the kit asks first, then frees the shown hold in the context it was confirmed
            // in, and only the lock version it was confirmed over.
            attempt={shownRows}
            onDismiss={
              unsure && shownRows
                ? () => {
                    const at = pressContext(), v = shownV;
                    forgetSecrets();
                    void start.dismissRows(shownRows).then((freed) => {
                      if (!at.still()) return;
                      if (!freed) {
                        setNothing(true);
                        return;
                      }
                      if (releaseOp('email', v)) {
                        lastAsked = null;
                        lastPress = null;
                        setUnsure(false);
                      }
                    });
                  }
                : undefined
            }
          />
        </div>
      )}
      {/* A hold that went away while Start over ran (another tab settled it) unlocks the drawer and takes the banner with
          it: the "nothing stopped" answer then stays here, in a polite line that is always mounted. */}
      <StatusLine>{!held && nothing ? t('check.nothing') : null}</StatusLine>
      {noPassword ? (
        <NoPasswordBanner asks="email" error={passwordRefusal} />
      ) : banner && !passwordRefusal && (
        <div className={s.banner}>
          <OutcomeBanner
            kind="failed"
            title={t('sheet.failedTitle')}
            body={banner.text}
            error={banner.error}
          />
        </div>
      )}
      {current !== '' && (
        <div className={s.now}>
          <Facts layout="spec" columns={1} items={[{ label: t('e.current'), value: current }]} />
        </div>
      )}
      {!noPassword && (
        <form
          id={FORM}
          className={s.form}
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <TextField
            label={t('e.new')}
            type="email"
            autoComplete="email"
            // eslint-disable-next-line jsx-a11y/no-autofocus
            autoFocus
            isDisabled={held}
            // While the press reads the profile, what was pressed is what goes out: nothing is typed over it meanwhile. Read-only,
            // so an Enter pressed in the field keeps the keyboard there (the password field takes it back by itself).
            isReadOnly={reading}
            value={email}
            onChange={(v) => {
              setEmail(v);
              setErrors((x) => ({ ...x, email: undefined }));
            }}
            errorMessage={errors.email}
          />
          <SecretInput
            kind="current-password"
            label={t('e.password')}
            reveal={false}
            isDisabled={held || reading}
            value={password}
            onChange={(v) => {
              setPassword(v);
              setErrors((x) => ({ ...x, password: undefined }));
            }}
            errorMessage={errors.password}
          />
        </form>
      )}
      <Why question={t('e.why.q')} faq={{ item: pageFaq(t).byId.emailChange, label: t('e.more') }}>
        {t('e.why.a')}
      </Why>
    </Drawer>
  );
}
