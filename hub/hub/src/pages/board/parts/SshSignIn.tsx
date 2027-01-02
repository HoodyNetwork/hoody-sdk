// How to sign in to a server over SSH, in the form of Connect over SSH: a password or a private key typed here, or a key that is on the
// computer already. The value lives in the form's state only; the kit's field wipes it when the page or the account changes.
//   - What the terminal would refuse (a sign in a password, a key with a passphrase) is said at the field while it is typed.
//   - An older terminal takes neither: one line says so, and the way of before stays.
import { SSH_KEY_MAX, SSH_PASSWORD_MAX } from '@core';
import { FileButton, Notice, SecretInput, SegmentedControl, Stack, useStrings, useWipeOn } from '@kit';
import { useEffect, useRef } from 'react';
import { keyFault, passwordFault, type SignWay } from './sshSecret';
import strings from './sshSign.strings.en.json';

export function SshSignIn({ way, onWay, password, onPassword, secretKey, onKey, tried, able, only, asRoot, isDisabled, wayDisabled }: {
  way: SignWay;
  onWay: (w: SignWay) => void;
  password: string;
  onPassword: (v: string) => void;
  secretKey: string;
  onKey: (v: string) => void;
  /** Connect was pressed: an empty field is a fault now. */
  tried: boolean;
  /** Whether this computer's terminal takes them; null: not known yet. */
  able: boolean | null;
  /** Only the way is chosen here, to be kept: nothing is asked for now. */
  only: boolean;
  /** A key on the computer is looked for in root's folder. */
  asRoot: boolean;
  isDisabled: boolean;
  /** The way alone: it also stays while a try whose outcome is unknown may be sent once more. */
  wayDisabled: boolean;
}) {
  const t = useStrings(strings);
  // How often what was typed was wiped (the page left, a kept Board hidden, the passcode lock): a key file whose reading began before
  // does not land.
  const left = useRef(0);
  useWipeOn(() => { left.current += 1; });
  // These fields go too while no computer runs: nobody hears a wipe then, and the form that stays would still take the key.
  useEffect(() => () => { left.current += 1; }, []);
  if (able === false) return <Notice>{t('old')}</Notice>;
  const pw = passwordFault(password);
  const bad = keyFault(secretKey);
  const passwordError = !pw || (pw.why === 'empty' && !tried) ? undefined
    : pw.why === 'sign' ? t('password.sign', { sign: pw.sign }) : pw.why === 'long' ? t('password.long', { n: SSH_PASSWORD_MAX }) : pw.why === 'control' ? t('password.control') : t('password.empty');
  const keyError = !bad || (bad === 'empty' && !tried) ? undefined : t(`key.${bad}`);
  const fromFile = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    const began = left.current;
    // Longer than any key: only as much is read as it takes to say so.
    const text = await file.slice(0, SSH_KEY_MAX + 1).text();
    if (left.current === began) onKey(text);
  };
  return (
    <Stack gap={3}>
      <SegmentedControl<SignWay> label={t('way')} showLabel fit="content" value={way} onChange={onWay} isDisabled={wayDisabled}
        items={[{ id: 'password', label: t('way.password') }, { id: 'key', label: t('way.key') }, { id: 'computer', label: t('way.computer') }]}
        {...(way === 'computer' ? { description: t(asRoot ? 'computer.help.root' : 'computer.help') } : only ? { description: t('each') } : {})} />
      {!only && way === 'password' && <SecretInput label={t('password')} description={t('once')} value={password} onChange={onPassword} errorMessage={passwordError} isDisabled={isDisabled} />}
      {!only && way === 'key' && (
        <SecretInput multiline rows={4} label={t('key')} description={t('once')} placeholder={t('key.paste')} value={secretKey} onChange={onKey} errorMessage={keyError} isDisabled={isDisabled}
          labelAction={<FileButton size="sm" variant="ghost" label={t('key.file')} icon="upload" onFiles={(f) => { void fromFile(f); }} isDisabled={isDisabled} />} />
      )}
    </Stack>
  );
}
