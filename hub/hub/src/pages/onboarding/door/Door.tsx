// The pages before the Hub: sign in, sign up, check your email, signed out. The whole window is one card on the page's own
// ground, with the logo above it. A drawing board for the real pages, which the Hoody API serves itself: every field,
// link and message of theirs has its place here; nothing is sent, and no password is kept.
import { useEffect, useId, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BrandMark, Button, Disclosure, Icon, Link, LinkButton, SecretInput, TextButton, TextField, useGo, useStrings } from '@kit';
import { PlacePick } from '../../../kit/pick';
import { links } from '../links';
import strings from '../strings.en.json';
import s from './door.module.css';

export const DOORS = ['signin', 'signup', 'check-email', 'signed-out'] as const;
export type DoorId = (typeof DOORS)[number];
/** The shortest password the sign-up takes. */
const SHORTEST = 12;
/** Sample places: the real list comes with the page's settings. */
const REGIONS = ['DE', 'US', 'SG', 'JP'].map((country) => ({ id: country, country }));

/** A strong password of 20 characters, made on this device. */
function strongPassword(): string {
  const letters = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789-_';
  const out: string[] = [];
  // Only bytes below a whole multiple of the alphabet count, so each letter is as likely as the others.
  const limit = 256 - (256 % letters.length);
  while (out.length < 20) for (const n of crypto.getRandomValues(new Uint8Array(32))) if (n < limit && out.length < 20) out.push(letters.charAt(n % letters.length));
  return out.join('');
}

export function Door({ at }: { at: DoorId }) {
  const [root, setRoot] = useState<HTMLElement | null>(null);
  useEffect(() => setRoot(document.body), []);
  if (!root) return null;
  const page = at === 'signin' ? <SignIn /> : at === 'signup' ? <SignUp /> : at === 'check-email' ? <CheckEmail /> : <SignedOut />;
  return createPortal(<Frame wide={at === 'signup'}>{page}</Frame>, root);
}

function Frame({ wide, children }: { wide: boolean; children: ReactNode }) {
  const t = useStrings(strings);
  return (
    <div className={s.page} data-page-body="">
      <div className={s.inner} data-wide={wide ? '' : undefined}>
        <div className={s.logo}><BrandMark size="lg" /></div>
        {children}
      </div>
      <nav className={s.links} aria-label={t('door.links')}>
        <Link href="https://hoody.com">hoody.com</Link>
        <Link href="https://docs.hoody.com">{t('door.docs')}</Link>
        <Link href="https://github.com/HoodyNetwork/hoody-sdk">SDK</Link>
      </nav>
    </div>
  );
}

function Card({ title, why, children }: { title: string; why?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section className={s.card} aria-labelledby={id}>
      <h1 id={id} className={s.title}>{title}</h1>
      {why && <p className={s.why}>{why}</p>}
      {children}
    </section>
  );
}

/** Continue with GitHub or Google: the same two on both pages, with the line about the terms. */
function Others() {
  const t = useStrings(strings);
  return (
    <>
      <p className={s.or}><span>{t('offer.or')}</span></p>
      <div className={s.others}>
        <Button chip={false} icon="github">{t('door.github')}</Button>
        <Button chip={false} icon="google">{t('door.google')}</Button>
      </div>
      <p className={s.small}>
        {t('door.agree')} <Link href="https://hoody.com/terms">{t('door.terms')}</Link> {t('door.and')} <Link href="https://hoody.com/privacy">{t('door.privacy')}</Link>
      </p>
    </>
  );
}

function SignIn() {
  const t = useStrings(strings);
  const go = useGo();
  const [who, setWho] = useState('');
  const [password, setPassword] = useState('');
  const [tried, setTried] = useState(false);
  const send = () => {
    setTried(true);
    if (who.trim() && password) go(links.page);
  };
  return (
    <>
      <Card title={t('door.signIn')} why={t('door.signIn.why')}>
        <form className={s.form} noValidate onSubmit={(e) => { e.preventDefault(); send(); }}>
          <TextField label={t('door.who')} value={who} onChange={setWho} autoComplete="username" placeholder="you@example.com"
            errorMessage={tried && !who.trim() ? t('door.who.need') : undefined} />
          <SecretInput label={t('door.password')} value={password} onChange={setPassword} kind="current-password"
            errorMessage={tried && !password ? t('door.password.need') : undefined} />
          <Link href="/auth/forgot-password" className={s.forgot}>{t('door.forgot')}</Link>
          <Button type="submit" variant="primary" className={s.go}>{t('door.signIn')}</Button>
        </form>
        <Others />
        <Disclosure title={t('door.key')}>
          <p className={s.small}>{t('door.key.why')}</p>
          <LinkButton href="/auth/login?signin=token">{t('door.key.go')}</LinkButton>
        </Disclosure>
      </Card>
      <p className={s.other}>{t('door.new')} <Link href={links.signUp}>{t('door.create')}</Link></p>
    </>
  );
}

function SignUp() {
  const t = useStrings(strings);
  const go = useGo();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [code, setCode] = useState('');
  const [region, setRegion] = useState<string>();
  const [made, setMade] = useState(false);
  const make = () => {
    const one = strongPassword();
    setPassword(one);
    setAgain(one);
    setMade(true);
  };
  const [tried, setTried] = useState(false);
  const short = password.length < SHORTEST;
  const send = () => {
    setTried(true);
    if (/\S+@\S+/.test(email) && !short && again === password) go(links.checkEmail);
  };
  return (
    <div className={s.two}>
      <div>
        <Card title={t('door.create')} why={t('door.create.why')}>
          <form className={s.form} noValidate onSubmit={(e) => { e.preventDefault(); send(); }}>
            <TextField label={t('door.email')} type="email" value={email} onChange={setEmail} autoComplete="email" placeholder="you@example.com"
              errorMessage={tried && !/\S+@\S+/.test(email) ? t('door.email.need') : undefined} />
            <SecretInput label={t('door.password')} description={made ? t('door.made') : t('door.password.rule', { n: SHORTEST })} value={password} onChange={(v) => { setPassword(v); setMade(false); }} kind="new-password"
              errorMessage={tried && short ? t('door.password.rule', { n: SHORTEST }) : undefined} />
            <TextButton onPress={make}>{t('door.make')}</TextButton>
            <SecretInput label={t('door.again')} value={again} onChange={setAgain} kind="new-password"
              errorMessage={(tried || again.length >= password.length) && again !== password ? t('door.again.differs') : undefined} />
            <Button type="submit" variant="primary" className={s.go}>{t('door.create.go')}</Button>
          </form>
          <Others />
          <Disclosure title={t('door.more')}>
            <div className={s.form}>
              <TextField label={t('door.code')} description={t('door.code.why')} value={code} onChange={setCode} placeholder="HOODY-XXXXX" />
              <PlacePick label={t('door.region')} placeholder={t('door.region.auto')} places={REGIONS} value={region} onChange={(id) => setRegion(id)} />
              <p className={s.small}>{t('door.region.why')}</p>
            </div>
          </Disclosure>
        </Card>
        <p className={s.other}>{t('door.have')} <Link href={links.signIn}>{t('door.signIn')}</Link></p>
      </div>
      <Steps now={0} />
    </div>
  );
}

/** What comes, numbered: the same four on sign-up and after it. */
function Steps({ now }: { now: number }) {
  const t = useStrings(strings);
  return (
    <aside className={s.steps} aria-label={t('door.steps')}>
      <h2>{t('door.steps')}</h2>
      <ol>
        {(['account', 'email', 'server', 'computer'] as const).map((id, i) => (
          <li key={id} aria-current={i === now ? 'step' : undefined} data-done={i < now ? '' : undefined}>
            <span className={s.number} aria-hidden="true">{i < now ? <Icon name="check" size="sm" /> : i + 1}</span>
            <span><strong>{t(`door.step.${id}`)}</strong><span>{t(`door.step.${id}.why`)}</span></span>
          </li>
        ))}
      </ol>
    </aside>
  );
}

function CheckEmail() {
  const t = useStrings(strings);
  const [sent, setSent] = useState(false);
  return (
    <>
      <Card title={t('door.mail')} why={t('door.mail.why', { email: __HUB_FIXTURES__ ? 'ada@example.com' : '' })}>
        <p className={s.small} role="status">{t(sent ? 'door.mail.sent' : 'door.mail.none')}</p>
        <Button className={s.go} onPress={() => setSent(true)}>{t('door.mail.again')}</Button>
      </Card>
      <p className={s.other}><Link href={links.signIn}>{t('door.back')}</Link></p>
    </>
  );
}

function SignedOut() {
  const t = useStrings(strings);
  return (
    <>
      <Card title={t('door.out')} why={t('door.out.why')}>
        <LinkButton href={links.signIn} variant="primary" className={s.go}>{t('door.out.go')}</LinkButton>
      </Card>
      <p className={s.other}>{t('door.out.other')} <Link href="/auth/forgot-password">{t('door.forgot')}</Link></p>
    </>
  );
}
