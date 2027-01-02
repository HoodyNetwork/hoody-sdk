// A computer whose access settings ask for a user name and password (core/computer-login.ts). The browser never asks: the
// Hub does, here.
// - ComputerLoginBand: one quiet line in the notice row (notices.tsx NoticeRow) for the computer picked in the top bar, with
//   Sign in and Not now. A computer that asks once the page stands moves nothing: the same words come as a note over the page
//   (lateNotes.ts), whose × is Not now. Not now holds until the page is loaded again; the same form stays behind the Sign in of every
//   notice that says why something could not be read (kit useComputerLogin) and on the computer's own page.
// - ComputerLoginDialog: the one form. It checks the login with the computer before anything is kept and says plainly when
//   it is wrong. The password lives in this component only until it is sent (security tier: never logged; the kit's
//   SecretInput clears it on a route change, the end of its context and page hide).
import { useEffect, useState } from 'react';
import { COMPUTER_LOGIN, loginLapsed, loginWanted, onLoginSaved, openLogin, queryClient, useLoginRev, useOwnProject } from '@core';
import { closeLogin, isOwnProjectNow, loginPutOff, projectOwnerUnread, putOffLogin, signInToComputer, useLoginPrompt, watchProgramLinks, type LoginPrompt, type LoginTry } from '@core/shell';
import { Button } from '@kit/controls/Button';
import { RowNote } from '@kit/data/Display';
import { Checkbox, TextField } from '@kit/forms/fields';
import { SecretInput } from '@kit/forms/Secret';
import { Stack } from '@kit/layouts/Stack';
import { Dialog } from '@kit/overlays/Dialog';
import { useCloseOnLeave } from '@kit/overlays/shared';
import { Band, Notice } from '@kit/states/Band';
import { showToast } from '@kit/states/Toast';
import { useStrings } from '@kit/strings';
import { useShellData } from './context';
import { focusPage } from './focusPage';
import { forgetLines, takesRow, useLateNotes } from './lateNotes';
import strings from './ComputerLogin.strings.en.json';

/** The line for the picked computer, or nothing. */
export function ComputerLoginBand() {
  const t = useStrings(strings);
  useLoginRev();
  const { computerId, computers } = useShellData();
  const computer = computers.find((c) => c.id === computerId);
  const place = computer && !loginPutOff(computer.id) ? loginWanted(computer.id) : null;
  const lapsed = place !== null && loginLapsed(place);
  // The computer answers after the page stands: then the line is a note over the page, which waits for Sign in or its ×.
  // One line for each program that asks and each reason; once it is answered, the same one asking again is new.
  const lines = computer ? `login:${computer.id}/` : '';
  const line = place ? `${lines}${place.program}:${lapsed ? 'lapsed' : 'asks'}` : '';
  const note = line !== '' && !takesRow(line);
  // While the form is open it asks, not the note. Closed without a login, the note is back: only its × puts it off.
  const asking = useLoginPrompt().place !== null;
  const stands = note && asking ? '' : line;
  useEffect(() => {
    if (lines !== '') forgetLines(lines, stands);
  }, [lines, stands]);
  useLateNotes(
    note && !asking && computer && place
      ? [{
          key: line,
          show: () => showToast({ tone: 'info', title: t(lapsed ? 'line.lapsed' : 'line.asks', { name: computer.name }), action: { label: t('line.signIn'), onAction: () => openLogin(place), from: 'any' }, stays: true, onDismiss: () => putOffLogin(computer.id) }),
        }]
      : [],
  );
  if (!computer || !place || note) return null;
  const later = () => {
    const held = document.activeElement?.closest('[data-hub-notice-row]') != null;
    putOffLogin(computer.id);
    if (held) focusPage();
  };
  return (
    <Band
      tone="neutral"
      size="table"
      icon="key"
      actions={
        <>
          <Button variant="secondary" size="sm" onPress={() => openLogin(place)}>{t('line.signIn')}</Button>
          <Button variant="ghost" size="sm" onPress={later}>{t('line.notNow')}</Button>
        </>
      }
    >
      {t(lapsed ? 'line.lapsed' : 'line.asks', { name: computer.name })}
    </Band>
  );
}

/** A phone's keyboard starts a field with a capital letter: a user name is taken as it is typed. */
const asTyped = (el: HTMLInputElement | null) => el?.setAttribute('autocapitalize', 'off');

/** Every shown read that failed for a missing login goes out again once its computer can be read: not each notice names a
 *  way to read again. A notice's own read is on its way by then and is not sent twice. */
function readAgain(has: (loginAt: string) => boolean): void {
  queueMicrotask(() => {
    void queryClient.refetchQueries({
      type: 'active',
      predicate: (q) => {
        const e = q.state.error as { code?: unknown; loginAt?: unknown } | null;
        return q.state.fetchStatus === 'idle' && e?.code === COMPUTER_LOGIN && typeof e.loginAt === 'string' && has(e.loginAt);
      },
    }, { cancelRefetch: false });
  });
}

/** The form, drawn while core has an address to sign in to; every opening starts empty. */
export function ComputerLoginDialog() {
  const prompt = useLoginPrompt();
  useEffect(() => onLoginSaved(readAgain), []);
  // Links that open a program in a new tab wait for its login there (core/login-door.ts).
  useEffect(() => watchProgramLinks(document), []);
  return <LoginForm key={prompt.id} prompt={prompt} />;
}

function LoginForm({ prompt }: { prompt: LoginPrompt }) {
  const t = useStrings(strings);
  const { computers } = useShellData();
  const [user, setUser] = useState(prompt.user);
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [project, setProject] = useState(prompt.project);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Exclude<LoginTry, 'ok'> | null>(null);
  const place = prompt.place;
  // Closed, whichever way: the typed password does not stay behind.
  if (!place && password) setPassword('');
  // The computer stays named while the form fades out.
  const [asked, setAsked] = useState(place);
  if (place && asked !== place) setAsked(place);
  const name = computers.find((c) => c.id === asked?.target.container.id)?.name;
  // A login for the whole project is offered in the account's own projects only, so its computers are the account's too: never
  // for computers of somebody else, nor while the Hub can't tell. Where a login that served the project so far is renewed and
  // its owner could not be read, the form says what that means, and the press reads it again.
  const pid = asked?.target.project.id ?? '';
  const own = useOwnProject(pid) === true;
  const unread = project && !own && projectOwnerUnread(pid);
  const ready = user !== '' && password !== '';
  useCloseOnLeave(place !== null && !busy, closeLogin);

  const submit = async () => {
    if (!place || !ready || busy) return;
    setBusy(true);
    setSaid(null);
    const whole = project && (own || (unread && await isOwnProjectNow(pid)));
    // Another account is shown by now: this login was not typed for it.
    if (whole === null) { setBusy(false); return; }
    const found = await signInToComputer(place, { user, password }, { remember, project: whole, replace: prompt.replace });
    setBusy(false);
    if (found === 'ok') {
      setPassword('');
      closeLogin();
    } else setSaid(found);
  };

  return (
    <Dialog
      sign="computer"
      overlayId="computer-login"
      isOpen={place !== null}
      onOpenChange={(open) => !open && !busy && closeLogin()}
      title={name ? t('form.title', { name }) : t('form.titleUnnamed')}
      body={t(prompt.again ? 'form.again' : 'form.body')}
      primaryLabel={t('form.signIn')}
      primaryDisabled={!ready}
      primaryDisabledReason={t('form.missing')}
      onPrimary={() => void submit()}
      busy={busy}
    >
      <Stack gap={4}>
        <TextField label={t('form.user')} value={user} onChange={setUser} inputRef={asTyped} autoComplete="off" autoCorrect="off" spellCheck="false" isDisabled={busy} maxLength={256} />
        <SecretInput label={t('form.password')} value={password} onChange={setPassword} resetKey={place === null} isDisabled={busy} focusOnError errorMessage={said === 'wrong' ? t('try.wrong') : undefined} />
        <Checkbox label={t('form.remember')} description={t('form.rememberHelp')} isSelected={remember} onChange={setRemember} isDisabled={busy} />
        {own && <Checkbox label={t('form.project')} description={t('form.projectHelp')} isSelected={project} onChange={setProject} isDisabled={busy} />}
        {unread && <RowNote>{t('form.ownerUnread')}</RowNote>}
        {said !== null && said !== 'wrong' && <div role="alert"><Notice level="warn">{t(`try.${said}`)}</Notice></div>}
      </Stack>
    </Dialog>
  );
}
