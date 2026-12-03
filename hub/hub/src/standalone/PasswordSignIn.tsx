// PasswordSignIn.tsx: the standalone Hub's password sign-in and its 2FA step (core/signin.ts holds the rules).
// Returns what the sign-in card shows for it: the card's title and its body, with the one primary directly under the
// fields as the form's submit button (Enter in any field submits; the kit Form refuses while a request is out), and
// what sits under the card (FirstRun.tsx draws the card).
//
// Contract:
//   - Shown only once Hoody answered its config read and this file is new enough (FirstRun decides; same rule as the
//     access key).
//   - The password is held in the field's state only (kit SecretInput, with its Show toggle, wipes it when its context
//     ends) and emptied after every attempt that does not sign in. The 2FA temp token stays inside core/signin.ts's
//     step object.
//   - Leaving the screen (unmount) or starting again ends every attempt in flight: nothing of theirs is stored.
//   - `onBeforeSend` lets the page stop its other sign-in ways (the device flow) before a password goes out.
//   - `onProvider` / `providerBusy` go to "Create your account" (Signup.tsx), whose provider buttons start the page's
//     device flow.
//   - Every refusal is one sentence from strings.en.json; nothing the server said is shown. A wrong email/username or
//     password is a danger band over the fields: Password is marked invalid, names the band and
//     takes the focus. Other refusals are a warn band (too many tries: the stripe edge).
//   - Sign up carries the address typed here: each move to Sign up hands it over (Signup.tsx `prefill`) when it is an
//     email address (a username or a pasted key is not), so the person does not type it twice.
//   - "Forgot password?" asks Hoody to email a reset link (core/signin.ts requestPasswordReset). The answer is the same
//     whether or not the address has an account; the link opens Hoody's own reset page, and the person comes back here
//     to sign in.
//   - "Forgot password?" is a text action under Sign in. Sign up is reached from the card's second tab (`tabs`) and
//     from its last line (`foot`: "Don't have an account? Sign up"), never from a button beside Sign in. It shows
//     Signup.tsx in place of the sign-in form; back from it prefills the address it used.
//   - `others`: the plain sign-in form is shown, so the card may offer its other ways under it (its base).
//   - `focusTitle`: the state has no field (the reset link's "Check your email", sign-up's own), so the card's title
//     takes the focus when it appears.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Band, Button, Form, SecretInput, TextButton, TextField } from '@kit';
import { useStrings } from '@kit/strings';
import { cancelSignIn, passwordSignIn, requestPasswordReset, type ResetResult, type SignInProvider, type SignInRefusal, type SignInResult, type TwoFactorStep } from '@core/signin';
import type { CardTabs } from './Card';
import { useSignup, type SignupConfig, type SignupPart } from './Signup';
import { useFocusOnMount } from './focusOnMount';
import s from './FirstRun.module.css';
import { retryWords } from './retryWords';
import strings from './strings.en.json';

type Key = keyof typeof strings;

const RESET_REFUSED: Record<Exclude<Extract<ResetResult, { kind: 'refused' }>['why'], 'retry'>, Key> = {
  address: 'forgot.err.address',
  network: 'pw.err.network',
  unavailable: 'pw.err.unavailable',
  framed: 'pw.err.framed',
  'no-api': 'signIn.err.noApi',
};

const REFUSED: Record<Exclude<SignInRefusal, 'retry' | 'stale'>, Key> = {
  credentials: 'pw.err.credentials',
  unverified: 'pw.err.unverified',
  banned: 'pw.err.banned',
  otp: 'tfa.err.otp',
  expired: 'tfa.err.expired',
  ended: 'tfa.err.ended',
  network: 'pw.err.network',
  unavailable: 'pw.err.unavailable',
  framed: 'pw.err.framed',
  storage: 'signIn.err.storage',
  'no-api': 'signIn.err.noApi',
};

/** The address typed on Sign in, as Sign up's Email: a plain email address only (no username, nothing that looks like
 *  an access key), at most 254 characters; anything else hands over nothing. */
export function signupEmailDraft(value: string): string {
  const email = value.trim();
  const isMailbox = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/.test(email);
  return email.length <= 254 && isMailbox && !/hdy_[0-9a-f]{24}_[0-9a-f]{48}/i.test(email) ? email : '';
}

export interface PasswordSignInOptions {
  /** False while the page may not sign in. */
  enabled: boolean;
  onSignedIn: () => void;
  onBeforeSend: () => void;
  /** False: the sign-in form does not take the focus when it first appears (the card's title has it). */
  focusLogin?: boolean;
  /** A provider button on "Create your account" was pressed: the page starts its device flow (Signup.tsx). */
  onProvider?: (provider: SignInProvider) => void;
  /** The provider whose device sign-in is starting (its button shows busy). */
  providerBusy?: SignInProvider | null;
  /** The sign-up screen's own config read starts (Signup.tsx): answers the function its answer goes to, so the page
   *  can order it against its other reads by when each started. */
  onSignupConfig?: () => (config: SignupConfig | null) => void;
}

/** What the card shows: its title and lead, its body, whether the plain sign-in form is up (`others`), its tabs, its
 *  base and its last line; and `leavePassword`, for the screen to call when it leaves the password way for another one. */
export interface CardPart {
  title: string;
  /** One muted sentence under the title. */
  lead?: string;
  body: ReactNode;
  others: boolean;
  /** Sign in / Sign up heading the card: on the sign-in form and on "Create your account". */
  tabs?: CardTabs;
  /** The other ways in of this state, on the card's grey ground (sign-up's provider buttons). */
  base?: ReactNode;
  /** The card's last line. */
  foot?: ReactNode;
  /** The base starts with provider buttons (sign-up's own): the card puts "or" on its line. */
  baseHasProviders?: boolean;
  /** The state has no field: the card focuses its title (Card.tsx). */
  focusTitle?: boolean;
  /** The sign-up screen (Signup.tsx), in every state: the page shows no Hoody bar (Card.tsx `bar`). */
  signUp?: boolean;
  /** Ends the password way: every sign-in in flight is cancelled (core/signin.ts cancelSignIn: its late answer is
   *  'stale', stores nothing and changes nothing here), a 2FA step already granted is dropped (its verify answers
   *  'stale' unsent), and the typed password and code are emptied. The address is kept. */
  leavePassword: () => void;
}

export function usePasswordSignIn({ enabled, onSignedIn, onBeforeSend, focusLogin = true, onProvider, providerBusy = null, onSignupConfig }: PasswordSignInOptions): CardPart {
  const t = useStrings(strings);
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<TwoFactorStep | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<'login' | 'password' | 'code' | 'email' | null>(null);
  // The refusal was the credentials: its sentence is a danger band over the fields, which Password names.
  const [credentials, setCredentials] = useState(false);
  const credentialsId = useId();
  // Each move to Sign up is one visit; it carries the address typed here (Signup.tsx prefill).
  const signupVisit = useRef(0);
  const [signupPrefill, setSignupPrefill] = useState<{ activation: number; email: string } | undefined>(undefined);
  const [mode, setMode] = useState<'sign-in' | 'forgot' | 'sent' | 'sign-up'>('sign-in');
  const [email, setEmail] = useState('');
  // While a request is out the kit Form locks its fields and its submit button (disabled), so the focused one loses the
  // focus to <body>. Every refusal therefore hands it back: to the field to fill again (Password on the sign-in step,
  // whatever the refusal; the code on the 2FA step; the address on the reset form). The kit SecretInput has no
  // focusOnError or input ref, so the password box is reached through this wrapper.
  const passwordBox = useRef<HTMLDivElement>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);
  const [refocus, setRefocus] = useState<{ field: 'password' | 'code' | 'email'; n: number } | null>(null);
  const focusAgain = (field: 'password' | 'code' | 'email'): void => { setRefocus((p) => ({ field, n: (p?.n ?? 0) + 1 })); };
  useEffect(() => {
    if (!refocus) return;
    const el = refocus.field === 'password' ? passwordBox.current?.querySelector<HTMLInputElement>('input') : refocus.field === 'code' ? codeInput.current : emailInput.current;
    el?.focus();
  }, [refocus]);
  // First focus (as autoFocus, without the attribute: focusOnMount.ts): the login field when the sign-in form appears
  // (unless the card's title goes first), the address on the reset form, the code on the 2FA step.
  const loginFirst = useFocusOnMount<HTMLInputElement>(focusLogin);
  const emailFirst = useFocusOnMount(true, emailInput);
  const codeFirst = useFocusOnMount(true, codeInput);

  useEffect(() => () => { cancelSignIn(); }, []);

  const signup = useSignup({
    enabled,
    // Only while the card takes input: a card set aside (the maintenance card) stops a sign-up check in flight.
    active: mode === 'sign-up' && enabled,
    onBack: (address) => { if (address) setLogin(address); setMode('sign-in'); },
    onProvider,
    providerBusy,
    onOtherWay: onBeforeSend,
    onConfig: onSignupConfig,
    prefill: signupPrefill,
  });

  // A wait, said the same way on every step of this card (retryWords.ts).
  const waitText = (retryAfter: number | undefined): string => {
    const w = retryWords(retryAfter);
    return 'vars' in w ? t(w.key, w.vars) : t(w.key);
  };
  const textOf = (r: Extract<SignInResult, { kind: 'refused' }>): string | null => {
    if (r.why === 'stale') return null;
    // A lockout can last 15 minutes: from two minutes up the wait is said in minutes, beyond two hours as "later".
    if (r.why === 'retry') return waitText(r.retryAfter);
    return t(REFUSED[r.why]);
  };

  const settle = (r: SignInResult): void => {
    // An attempt this screen ended (left for reset or sign-up, started again, unmounted) changes nothing.
    if (r.kind === 'refused' && r.why === 'stale') return;
    setBusy(false);
    if (r.kind === 'signed-in') { setPassword(''); setCode(''); onSignedIn(); return; }
    if (r.kind === 'two-factor') { setPassword(''); setStep(r.step); setError(null); setFieldError(null); return; }
    const over = r.why === 'expired' || r.why === 'ended';
    if (over) { setStep(null); setCode(''); }
    if (r.why !== 'otp') setPassword('');
    setCode('');
    setError(textOf(r));
    setFieldError(r.why === 'otp' ? 'code' : r.why === 'credentials' ? 'password' : null);
    setCredentials(r.why === 'credentials' && !step);
    // A 2FA attempt that is over (it took too long, or it ended) is back on the password step; any other refusal stays on the step it was sent from.
    focusAgain(step && !over ? 'code' : 'password');
  };

  const leavePassword = (): void => {
    cancelSignIn();
    setBusy(false);
    setStep(null);
    setCode('');
    setPassword('');
    setError(null);
    setFieldError(null);
    setCredentials(false);
  };

  const openForgot = (): void => {
    onBeforeSend(); // one way at a time: a device sign-in in progress ends, so its late answer cannot replace the form
    leavePassword();
    setEmail(login.includes('@') ? login.trim() : '');
    setMode('forgot');
  };
  const openSignup = (): void => {
    onBeforeSend(); // one way at a time: a device sign-in in progress ends
    leavePassword();
    signupVisit.current += 1;
    setSignupPrefill({ activation: signupVisit.current, email: signupEmailDraft(login) });
    setMode('sign-up');
  };
  // Each reset request takes a number; Back moves it on, so an answer that comes back after the person left the reset
  // form (and maybe went on to sign-up) changes nothing: no 'sent' card, no busy sign-in form.
  const resetRun = useRef(0);
  const backToSignIn = (): void => {
    resetRun.current++;
    setBusy(false);
    setError(null);
    setFieldError(null);
    setMode('sign-in');
  };

  const sendReset = async (): Promise<void> => {
    if (!email.trim().includes('@')) { setFieldError('email'); setError(t('forgot.err.address')); return; }
    const mine = ++resetRun.current;
    setBusy(true);
    setError(null);
    setFieldError(null);
    const r = await requestPasswordReset(email);
    if (mine !== resetRun.current) return;
    setBusy(false);
    if (r.kind === 'sent') { setMode('sent'); return; }
    focusAgain('email');
    if (r.why === 'retry') { setError(waitText(r.retryAfter)); return; }
    setError(t(RESET_REFUSED[r.why]));
    if (r.why === 'address') setFieldError('email');
  };

  const submit = async (): Promise<void> => {
    if (busy || !enabled) return;
    if (mode === 'sent') { backToSignIn(); return; }
    if (mode === 'forgot') { await sendReset(); return; }
    if (step) {
      if (!code.trim()) { setFieldError('code'); setError(t('tfa.err.empty')); return; }
      setBusy(true);
      setError(null);
      settle(await step.verify(code));
      return;
    }
    if (!login.trim() || !password) {
      setFieldError(!login.trim() ? 'login' : 'password');
      setError(t('pw.err.empty'));
      if (login.trim()) focusAgain('password');
      return;
    }
    onBeforeSend();
    setBusy(true);
    setError(null);
    setFieldError(null);
    setCredentials(false);
    settle(await passwordSignIn(login, password));
  };

  const startAgain = leavePassword;
  // The card's one primary. Inside a Form it is the form's submit button, so Enter in a field submits too.
  // While a password is out, Sign in reads "Signing in…" (the Form refuses another submit meanwhile).
  // Sign in has the smooth chevron at its end, which the kit spinner takes while it is busy.
  const primary = (label: Key, inForm = true) => (
    <Button className={s.hit} variant="primary" fullWidth busy={busy} isDisabled={!enabled} {...(label === 'signIn.start' ? { chip: false, iconEnd: 'chevron-right' as const } : {})} {...(inForm ? { type: 'submit' as const } : { onPress: () => { void submit(); } })}>
      {t(busy && label === 'signIn.start' ? 'signIn.busy' : label)}
    </Button>
  );

  if (mode === 'sign-up') return { ...(signup satisfies SignupPart), others: false, signUp: true, leavePassword };

  const errorBand = error && !fieldError ? <Band tone="warn" /* noDetails: a sign-in refusal mapped to one sentence */>{error}</Band> : null;
  if (mode === 'sent') {
    return {
      title: t('forgot.sentTitle'),
      leavePassword,
      others: false,
      focusTitle: true,
      body: (
        <>
          <p className={s.text}>{t('forgot.sent', { email: email.trim() })}</p>
          {primary('forgot.back', false)}
        </>
      ),
    };
  }
  if (mode === 'forgot') {
    return {
      title: t('forgot.title'),
      leavePassword,
      others: false,
      lead: t('forgot.lead'),
      body: (
        <>
          {errorBand}
          <Form onSubmit={() => { void submit(); }} busy={busy}>
            <TextField
              label={t('forgot.email')}
              type="email"
              value={email}
              onChange={(v) => { setEmail(v); if (fieldError === 'email') { setFieldError(null); setError(null); } }}
              autoComplete="email"
              spellCheck="false"
              inputRef={emailFirst}
              isDisabled={!enabled}
              errorMessage={fieldError === 'email' ? error ?? undefined : undefined}
              focusOnError
            />
            {primary('forgot.send')}
          </Form>
          <div className={s.links}>
            <TextButton className={s.action} onPress={backToSignIn}>{t('forgot.back')}</TextButton>
          </div>
        </>
      ),
    };
  }
  if (step) {
    return {
      title: t('tfa.title'),
      leavePassword,
      others: false,
      lead: t('tfa.lead'),
      body: (
        <>
          {errorBand}
          <Form onSubmit={() => { void submit(); }} busy={busy}>
            <TextField
              label={t('tfa.label')}
              value={code}
              onChange={(v) => { setCode(v); if (fieldError === 'code') { setFieldError(null); setError(null); } }}
              autoComplete="one-time-code"
              spellCheck="false"
              inputRef={codeFirst}
              isDisabled={!enabled}
              errorMessage={fieldError === 'code' ? error ?? undefined : undefined}
              focusOnError
            />
            {primary('tfa.verify')}
          </Form>
          <div className={s.links}>
            <TextButton className={s.action} onPress={startAgain}>{t('tfa.again')}</TextButton>
          </div>
        </>
      ),
    };
  }
  const credentialsBand = credentials && error ? (
    <div id={credentialsId}>
      <Band tone="danger" /* noDetails: pre-auth credential refusal, one mapped sentence; nothing the server said */>{error}</Band>
    </div>
  ) : null;
  return {
    title: t('signIn.title'),
    lead: t('signIn.lead'),
    others: true,
    tabs: { current: 'sign-in', onOther: openSignup },
    leavePassword,
    body: (
      <>
        {credentialsBand ?? errorBand}
        <Form onSubmit={() => { void submit(); }} busy={busy}>
          <TextField
            label={t('pw.login')}
            placeholder={t('pw.loginHint')}
            value={login}
            onChange={(v) => { setLogin(v); if (fieldError === 'login') { setFieldError(null); setError(null); } }}
            autoComplete="username"
            spellCheck="false"
            inputRef={loginFirst}
            isDisabled={!enabled}
            errorMessage={fieldError === 'login' ? error ?? undefined : undefined}
            focusOnError
          />
          <div ref={passwordBox}>
            <SecretInput
              kind="current-password"
              label={t('pw.password')}
              placeholder={t('pw.passwordHint')}
              value={password}
              onChange={(v) => { setPassword(v); if (fieldError === 'password') { setFieldError(null); setError(null); setCredentials(false); } }}
              isDisabled={!enabled}
              isInvalid={fieldError === 'password' ? true : undefined}
              aria-describedby={credentialsBand ? credentialsId : undefined}
              errorMessage={fieldError === 'password' && !credentials ? error ?? undefined : undefined}
            />
          </div>
          {primary('signIn.start')}
        </Form>
        <div className={s.end}>
          <TextButton className={s.action} onPress={openForgot}>{t('forgot.open')}</TextButton>
        </div>
      </>
    ),
    foot: (
      <p className={s.text}>
        {t('up.prompt')} <TextButton className={s.action} onPress={openSignup}>{t('up.open')}</TextButton>
      </p>
    ),
  };
}
