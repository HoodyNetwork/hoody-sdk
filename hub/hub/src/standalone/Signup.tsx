// Signup.tsx: the standalone Hub's "Create an account" (core/signin.ts startSignup holds the rules). Returns the card's
// title and body (the one primary directly under the fields), like usePasswordSignIn, which shows it in its 'sign-up'
// mode.
//
// Contract:
//   - Reads GET /auth/config when opened: sign-up closed shows one sentence and no form; the invite code field shows
//     only where Hoody asks for one. Unreadable config = the form, and the request's answer decides.
//   - The card keeps its two tabs (`tabs`: Sign up shown, Sign in the way back). The form ends with "Already have an
//     account? Sign in" (`foot`); sign-up closed has the tabs and a Back button, no foot.
//   - On the card's base (`base`, under "or"), one "Continue with GitHub" / "Continue with Google" button per provider that read
//     names (ProviderWays.tsx), only while sign-up is open and none while it is unread or unreadable. A press empties
//     the typed password and hands the provider to the page (`onProvider`), which starts its device flow: the account
//     is made with that provider on Hoody's own page. Disabled while an account request is out.
//   - On the base, under the provider buttons (or alone when there are none, then with no "or"), one sentence: creating
//     an account agrees to the Terms and the Privacy Policy, each a link to Hoody's site in a new tab (core/site.ts),
//     underlined: in muted text colour alone does not set a link apart. Only beside the form: not on sign-in, the check,
//     "check your email" or sign-up closed.
//   - The form, as approved in the sign-up design: Email (prefilled with the address typed on Sign in, `prefill`, each
//     time the person comes over from there), Password with "Generate" on its label line and the strength meter under
//     it (PasswordStrength.tsx), Confirm password, "Have a referral code?" (opens an optional field), Create account.
//   - The password must pass the API's rule before anything is sent (passwordFitsRule), and Confirm must equal it (one
//     inline "Passwords don't match" on Confirm, which takes the focus; a matching Confirm says "Passwords match" in
//     ink). The meter is advice only. Both live in the fields' state only (kit SecretInput, with its Show toggle) and
//     are emptied when the request ends, whatever the answer: nothing keeps them after sign-up.
//   - Generate (only with Web Crypto: passwordStrength.ts) fills both fields with one 20-character password, masks both
//     (even after Show), and says so under the meter until either field is edited.
//   - While the request is out the kit Form locks every field and Create account reads "Creating your account…" with
//     the kit spinner; the card stays.
//   - A refusal is one band over the fields: danger when it is about what was typed (Hoody refused the email's domain:
//     the Email field is marked invalid and names the band; Hoody refused the details), warn otherwise (too many tries,
//     the stripe edge; the network; Hoody unavailable).
//   - A check (CHALLENGE_REQUIRED) is done on Hoody's own page in a new tab (link + the match code to compare); this
//     screen keeps asking until it passes. Leaving the screen or Cancel stops asking.
//   - Success is "check your email" (the answer is the same for a new and a known address). The person opens the
//     link, then signs in here; "Send the email again" asks again (same answer for every address).
//   - Focus: the form's address when it appears; a state with no field (the check, "check your email", sign-up
//     closed) sets `focusTitle`, so the card's title takes it. A refusal hands it back to the form: the address when
//     Hoody refused its domain, else the password, which every request empties.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Band, Button, Facts, Form, Link, LinkButton, SecretInput, StatusLine, TextButton, TextField } from '@kit';
import { useStringParts, useStrings } from '@kit/strings';
import { LEGAL } from '@core/site';
import { passwordFitsRule, readSignupConfig, resendVerification, startSignup, type ResetResult, type SignInProvider, type SignupRefusal, type SignupRun, type SignupState } from '@core/signin';
import type { CardTabs } from './Card';
import s from './FirstRun.module.css';
import { useFocusOnMount } from './focusOnMount';
import { PasswordStrength } from './PasswordStrength';
import { generatePassword, randomSource, scorePassword } from './passwordStrength';
import { ProviderWays } from './ProviderWays';
import { retryWords } from './retryWords';
import strings from './strings.en.json';

type Key = keyof typeof strings;

const REFUSED: Record<Exclude<SignupRefusal, 'retry' | 'stopped'>, Key> = {
  invalid: 'up.err.invalid',
  domain: 'up.err.domain',
  closed: 'up.closed',
  paused: 'up.err.paused',
  'challenge-expired': 'up.err.challenge',
  network: 'pw.err.network',
  unavailable: 'up.err.unavailable',
  framed: 'pw.err.framed',
  'no-api': 'signIn.err.noApi',
};

/** What Hoody's `GET /auth/config` says about new accounts (core/signin.ts readSignupConfig). */
export type SignupConfig = NonNullable<Awaited<ReturnType<typeof readSignupConfig>>>;

export interface SignupOptions {
  enabled: boolean;
  /** True while the sign-up screen is the one shown. */
  active: boolean;
  /** Back to sign in, with the address to prefill (empty when none was sent). */
  onBack: (email: string) => void;
  /** A provider button was pressed: the page starts its device flow with it. Without it, no provider button. */
  onProvider?: (provider: SignInProvider) => void;
  /** The provider whose device sign-in is starting (its button shows busy). */
  providerBusy?: SignInProvider | null;
  /** Ends the page's other sign-in ways (a device flow a provider press started): called before an account request
   *  goes out and on Back, so a late device answer never covers the way the person chose. */
  onOtherWay?: () => void;
  /** This screen's own config read starts: answers the function that takes its answer, null when it could not be read.
   *  The sign-in card follows the newest read by start (sign-ups closed since its own read = no Sign up there either). */
  onConfig?: () => (config: SignupConfig | null) => void;
  /** The address typed on Sign in, taken each time the person comes over from there (`activation` counts the visits):
   *  a new visit with an address puts it in Email; a re-render of the same visit changes nothing. */
  prefill?: { activation: number; email: string };
}

/** The referral code's length cap, as on the sign-up page a Hoody serves. */
const REFERRAL_MAX = 20;

/** What the sign-up hook gives the card (usePasswordSignIn passes it on). `baseHasProviders`: the base starts with
 *  provider buttons, so the card puts "or" on its line. */
export interface SignupPart {
  title: string;
  lead?: string;
  body: ReactNode;
  focusTitle?: boolean;
  tabs?: CardTabs;
  base?: ReactNode;
  baseHasProviders?: boolean;
  foot?: ReactNode;
}

export function useSignup({ enabled, active, onBack, onProvider, providerBusy = null, onOtherWay, onConfig, prefill }: SignupOptions): SignupPart {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  // Generate filled both fields: the note under the meter, until either field is edited. `masked` counts the fills, so
  // each one masks both fields again (kit SecretInput maskKey).
  const [generated, setGenerated] = useState(false);
  const [masked, setMasked] = useState(0);
  const [invite, setInvite] = useState('');
  const [referral, setReferral] = useState('');
  const [referralOpen, setReferralOpen] = useState(false);
  const referralId = useId();
  const bandId = useId();
  const [config, setConfig] = useState<{ open: boolean; invite: boolean; providers: readonly SignInProvider[] } | null | 'reading'>('reading');
  const [state, setState] = useState<SignupState | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 'domain': Hoody refused the email's domain; the band over the form says so and Email is marked (no line of its own).
  const [fieldError, setFieldError] = useState<'email' | 'password' | 'confirm' | 'domain' | null>(null);
  const [resent, setResent] = useState<string | null>(null);
  // "Send the email again": one request at a time, bound to the "check your email" screen it was pressed on. Back, a
  // new account request or leaving the screen numbers a new one, so a late answer for an earlier address says nothing.
  const [resending, setResending] = useState(false);
  const resendRun = useRef(0);
  const endResend = (): void => { resendRun.current += 1; setResending(false); };
  const run = useRef<SignupRun | null>(null);
  // First focus on the address when the form appears (as autoFocus, without the attribute: focusOnMount.ts).
  const emailFirst = useFocusOnMount<HTMLInputElement>(true);
  // The referral field takes the focus when its opener shows it.
  const referralFirst = useFocusOnMount<HTMLInputElement>(true);
  // While a request is out the kit Form locks its fields (disabled), so the focus falls to <body>. A refusal hands it
  // back (focusAgain): the address when Hoody refused its domain, Confirm on a mismatch, else the password. The kit
  // SecretInput's focusOnError moves the focus only when its own error appears, and most of these refusals are not the
  // password's; it has no input ref, so its box is reached through a wrapper.
  const passwordBox = useRef<HTMLDivElement>(null);
  const confirmBox = useRef<HTMLDivElement>(null);
  const emailInput = useRef<HTMLInputElement | null>(null);
  const emailRef = (el: HTMLInputElement | null): void => { emailInput.current = el; emailFirst(el); };
  const [refocus, setRefocus] = useState<{ field: 'password' | 'confirm' | 'email'; n: number } | null>(null);
  const focusAgain = (field: 'password' | 'confirm' | 'email'): void => { setRefocus((p) => ({ field, n: (p?.n ?? 0) + 1 })); };
  useEffect(() => {
    if (!refocus) return;
    const el = refocus.field === 'email' ? emailInput.current : (refocus.field === 'confirm' ? confirmBox : passwordBox).current?.querySelector<HTMLInputElement>('input');
    el?.focus();
  }, [refocus]);

  // The address typed on Sign in, once per visit from there (a re-render of the same visit keeps what was typed here).
  const seeded = useRef(0);
  useEffect(() => {
    if (!active || !prefill || prefill.activation === seeded.current) return;
    seeded.current = prefill.activation;
    if (!prefill.email) return;
    setEmail(prefill.email);
    setFieldError((f) => (f === 'email' || f === 'domain' ? null : f));
  }, [active, prefill]);

  // The newest callback, without restarting the read when the page re-renders.
  const told = useRef(onConfig);
  told.current = onConfig;
  useEffect(() => {
    if (!active) return undefined;
    let live = true;
    setConfig('reading');
    const answer = told.current?.();
    void readSignupConfig().then((c) => {
      // The sign-in card hears every answer, a failed one (null) and one that lands after this screen closed included:
      // it decides which read is the newest (FirstRun beginConfigRead).
      answer?.(c);
      if (!live) return;
      setConfig(c);
    });
    return () => {
      live = false;
      endResend();
      // A sign-up still out ends with the screen (as Cancel): its check stops polling and its password goes.
      if (run.current) { run.current.stop(); run.current = null; setState(null); clearPasswords(); }
    };
  }, [active]);

  // A wait, said the same way on every step of this card (retryWords.ts).
  const waitText = (retryAfter: number | undefined): string => {
    const w = retryWords(retryAfter);
    return 'vars' in w ? t(w.key, w.vars) : t(w.key);
  };
  const busy = state?.kind === 'sending' || state?.kind === 'challenge';
  const closed = config !== null && config !== 'reading' && !config.open;
  const source = randomSource();
  // How the band over the form reads: danger when the refusal is about what was typed, warn for the rest.
  const [bandTone, setBandTone] = useState<'danger' | 'warn'>('warn');

  /** Both passwords and what was said about them go together. */
  function clearPasswords(): void {
    setPassword('');
    setConfirm('');
    setGenerated(false);
  }
  const clearFieldError = (field: 'email' | 'password' | 'confirm'): void => {
    if (fieldError === field || (field === 'email' && fieldError === 'domain')) { setFieldError(null); setError(null); }
  };

  const generate = (): void => {
    if (!source || busy || !enabled) return;
    const pw = generatePassword(source);
    setPassword(pw);
    setConfirm(pw);
    setGenerated(true);
    setMasked((n) => n + 1);
    if (fieldError === 'password' || fieldError === 'confirm') { setFieldError(null); setError(null); }
  };

  const submit = async (): Promise<void> => {
    // run.current as well as busy: a second submit before React renders the busy form sends nothing.
    if (!enabled || busy || closed || run.current) return;
    if (state?.kind === 'sent') { back(); return; }
    if (!email.trim().includes('@')) { setFieldError('email'); setError(t('forgot.err.address')); return; }
    if (!passwordFitsRule(password)) { setFieldError('password'); setError(t('up.err.passwordRule')); focusAgain('password'); return; }
    if (confirm !== password) { setFieldError('confirm'); setError(t('up.mismatchPassword')); focusAgain('confirm'); return; }
    setError(null);
    setFieldError(null);
    setResent(null);
    endResend();
    onOtherWay?.(); // one way at a time: a device sign-in still starting ends
    const code = referralOpen ? referral.trim() : '';
    const r = startSignup({ email, password, inviteCode: invite, ...(code ? { referralCode: code } : {}) }, setState);
    run.current = r;
    const end = await r.done;
    // A run ended by Cancel, Back or leaving the screen settles late: cancel() already dropped its password, and what
    // the field holds now was typed afterwards, so the old run changes nothing.
    if (run.current !== r) return;
    run.current = null;
    clearPasswords();
    if (end.kind !== 'refused' || end.why === 'stopped') return;
    setError(end.why === 'retry' ? waitText(end.retryAfter) : t(REFUSED[end.why]));
    setBandTone(end.why === 'domain' || end.why === 'invalid' ? 'danger' : 'warn');
    if (end.why === 'domain') { setFieldError('domain'); focusAgain('email'); return; }
    focusAgain('password');
  };

  const cancel = (): void => {
    run.current?.stop();
    run.current = null;
    setState(null);
    clearPasswords();
  };

  const back = (): void => {
    onOtherWay?.();
    cancel();
    setError(null);
    setFieldError(null);
    setResent(null);
    endResend();
    onBack(state?.kind === 'sent' || state?.kind === 'unknown' ? email.trim() : '');
  };

  // One way at a time: no account request is out (the buttons are disabled then); the typed password is emptied.
  const withProvider = (provider: SignInProvider): void => {
    if (!enabled || busy || !onProvider) return;
    clearPasswords();
    setError(null);
    setFieldError(null);
    onProvider(provider);
  };
  const providers = config !== null && config !== 'reading' ? config.providers : [];

  const resend = async (): Promise<void> => {
    if (resending) return;
    const mine = ++resendRun.current;
    setResending(true);
    setResent(null);
    const r: ResetResult = await resendVerification(email);
    // Back, another account request or leaving the screen came first: this answer belongs to another screen.
    if (resendRun.current !== mine) return;
    setResending(false);
    if (r.kind === 'sent') { setResent(t('up.resent')); return; }
    setResent(r.why === 'retry' ? waitText(r.retryAfter) : t('pw.err.unavailable'));
  };

  const shownBand = error && (!fieldError || fieldError === 'domain');
  const errorBand = shownBand ? (
    <div id={bandId}>
      <Band tone={bandTone} /* noDetails: a sign-up refusal mapped to one sentence; nothing the server said is shown */>{error}</Band>
    </div>
  ) : null;
  // Sent, or its answer lost (core 'unknown': the account may exist now): the same screen, never "try again", which
  // a second sign-up of the address would refuse; it points to the email's link, sending it again, and sign-in.
  if (state?.kind === 'sent' || state?.kind === 'unknown') {
    const lost = state.kind === 'unknown';
    return {
      title: t(lost ? 'up.unknownTitle' : 'up.sentTitle'),
      focusTitle: true,
      body: (
        <>
          <p className={s.text}>{t(lost ? 'up.unknown' : 'up.sent', { email: email.trim() })}</p>
          <Button className={s.hit} variant="primary" fullWidth onPress={back}>{t('forgot.back')}</Button>
          <StatusLine>{resent}</StatusLine>
          <div className={s.links}>
            <TextButton className={s.action} busy={resending} onPress={() => { void resend(); }}>{t('up.resend')}</TextButton>
          </div>
        </>
      ),
    };
  }
  if (state?.kind === 'challenge') {
    return {
      title: t('up.checkTitle'),
      focusTitle: true,
      body: (
        <>
          <p className={s.text}>{t('up.checkLead')}</p>
          {state.matchCode && <Facts columns={1} layout="spec" items={[{ label: t('up.match'), value: <span translate="no">{state.matchCode}</span> }]} />}
          <LinkButton className={s.hit} href={state.url} target="_blank" rel="noopener noreferrer" variant="primary">{t('up.openCheck')}</LinkButton>
          <StatusLine>{t('up.waiting')}</StatusLine>
          <div className={s.links}>
            <TextButton className={s.action} onPress={cancel}>{t('up.cancel')}</TextButton>
          </div>
        </>
      ),
    };
  }
  const tabs: CardTabs = { current: 'sign-up', onOther: back };
  if (closed) {
    return {
      title: t('up.title'),
      focusTitle: true,
      tabs,
      body: (
        <>
          <p className={s.text}>{t('up.closed')}</p>
          <Button className={s.hit} variant="primary" fullWidth onPress={back}>{t('forgot.back')}</Button>
        </>
      ),
    };
  }
  const hasProviders = Boolean(onProvider) && providers.length > 0;
  const score = scorePassword(password);
  const matched = confirm !== '' && confirm === password;
  // Typing a Confirm that is not (or no longer) the password says so at once; empty says nothing until a submit. Two
  // equal fields never say both: an earlier refusal goes once either field is fixed (Password edited to match, too).
  const mismatch = !matched && (fieldError === 'confirm' || (confirm !== '' && confirm !== password));
  return {
    title: t('up.title'),
    lead: t('up.lead'),
    tabs,
    baseHasProviders: hasProviders,
    base: (
      <>
        {hasProviders && <ProviderWays providers={providers} busy={providerBusy} isDisabled={!enabled || busy} onStart={withProvider} />}
        <p className={s.legal}>
          {tp('up.legal', { terms: <Link href={LEGAL.terms} variant="plain" underlined>{t('up.legalTerms')}</Link>, privacy: <Link href={LEGAL.privacy} variant="plain" underlined>{t('up.legalPrivacy')}</Link> })}
        </p>
      </>
    ),
    foot: (
      <p className={s.text}>
        {t('up.have')} <TextButton className={s.action} onPress={back}>{t('up.haveSignIn')}</TextButton>
      </p>
    ),
    body: (
      <>
        {errorBand}
        <Form onSubmit={() => { void submit(); }} busy={busy}>
          <TextField
            label={t('forgot.email')}
            placeholder={t('pw.loginHint')}
            type="email"
            value={email}
            onChange={(v) => { setEmail(v); clearFieldError('email'); }}
            autoComplete="email"
            spellCheck="false"
            inputRef={emailRef}
            isDisabled={!enabled}
            isInvalid={fieldError === 'email' || fieldError === 'domain' ? true : undefined}
            aria-describedby={fieldError === 'domain' && shownBand ? bandId : undefined}
            errorMessage={fieldError === 'email' ? error ?? undefined : undefined}
            focusOnError
          />
          <div ref={passwordBox}>
            <SecretInput
              kind="new-password"
              label={t('pw.password')}
              placeholder={t('up.passwordPlaceholder')}
              value={password}
              onChange={(v) => { setPassword(v); setGenerated(false); clearFieldError('password'); }}
              labelAction={source ? (
                <TextButton className={`${s.action} ${s.labelAction}`} icon="sparkle" aria-label={t('up.generateAria')} isDisabled={!enabled || busy} onPress={generate}>{t('up.generate')}</TextButton>
              ) : undefined}
              description={(
                <>
                  <PasswordStrength score={score} />
                  {/* Always mounted, so the save-it instruction is announced when Generate fills the fields. */}
                  <span role="status">{generated && <span className={s.inkNote}>{t('up.generated')}</span>}</span>
                </>
              )}
              maskKey={masked}
              isDisabled={!enabled}
              errorMessage={fieldError === 'password' ? error ?? undefined : undefined}
            />
          </div>
          <div ref={confirmBox}>
            <SecretInput
              kind="new-password"
              label={t('up.confirm')}
              placeholder={t('up.repeatPassword')}
              value={confirm}
              onChange={(v) => { setConfirm(v); setGenerated(false); clearFieldError('confirm'); }}
              description={matched ? <span className={s.inkNote}>{t('up.matchPassword')}</span> : undefined}
              maskKey={masked}
              isDisabled={!enabled}
              errorMessage={mismatch ? t('up.mismatchPassword') : undefined}
            />
          </div>
          {config !== null && config !== 'reading' && config.invite && (
            <TextField label={t('up.invite')} value={invite} onChange={setInvite} spellCheck="false" description={t('up.inviteOptional')} isDisabled={!enabled} />
          )}
          {referralOpen ? (
            <TextField
              id={referralId}
              label={t('up.referralLabel')}
              value={referral}
              onChange={(v) => { setReferral(v.slice(0, REFERRAL_MAX)); }}
              maxLength={REFERRAL_MAX}
              spellCheck="false"
              autoComplete="off"
              inputRef={referralFirst}
              isDisabled={!enabled}
              // The device sign-in a provider button starts has no referral surface in the API: only an email sign-up
              // carries the code, and the field says so rather than dropping it unannounced.
              description={t('up.referralEmailOnly')}
            />
          ) : (
            <div className={s.formLinks}>
              <TextButton className={s.action} isDisabled={!enabled || busy} onPress={() => { setReferralOpen(true); }}>{t('up.referralOpen')}</TextButton>
            </div>
          )}
          <Button className={s.hit} variant="primary" fullWidth type="submit" busy={busy} chip={false} iconEnd="chevron-right" isDisabled={!enabled || config === 'reading'}>
            {t(busy ? 'up.sending' : 'up.create')}
          </Button>
        </Form>
      </>
    ),
  };
}
