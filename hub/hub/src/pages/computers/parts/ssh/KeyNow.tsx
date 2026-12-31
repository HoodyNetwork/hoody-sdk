// How this computer is opened over SSH now: the one command to copy, and the key it takes with its name, its short
// fingerprint and since when. Drawn twice from here: in the window behind the head's "SSH" (Drawers.tsx SshDrawer) and
// in the place Access under SSH, whose button opens that same window. The window is the only place where a key changes.
import { CodeBlock, InfoTip, PixelSign, Tooltip, When, useStrings } from '@kit';
import type { ReactNode } from 'react';
import { dateOf, dayText, hasSshKey, sshHost } from '../../logic';
import { keyName } from '../../ssh-logic';
import strings from '../../strings.en.json';
import type { Computer } from '../../types';
import s from './ssh.module.css';
import tipStrings from './SshTip.strings.en.json';

/** "SHA256:Xq0hF1x7Uu3m…": enough to tell two keys apart; the whole one stands on hover and focus. */
const shortPrint = (print: string) => (print.length > 20 ? `${print.slice(0, 19)}…` : print);

/** The key's name as a person knows it (its comment), or how it ends. */
export function useKeyName(c: Pick<Computer, 'ssh_public_key'>): string {
  const t = useStrings(strings);
  const { name, end } = keyName(c.ssh_public_key ?? '');
  return name || t('ssh.key.ending', { end });
}

export function KeyNow({ c, note, tip = true, children }: {
  c: Computer;
  /** A line under the key: what it is for, or who can change it. */
  note?: string | null | undefined;
  tip?: boolean;
  /** What can be done with the key, at the row's end. */
  children?: ReactNode;
}) {
  const t = useStrings(strings);
  const tipT = useStrings(tipStrings);
  const name = useKeyName(c);
  const host = sshHost(c);
  const key = hasSshKey(c);
  const print = key && c.ssh_key_fingerprint ? c.ssh_key_fingerprint : null;
  const added = key ? dateOf(c.ssh_key_installed_at) : null;
  return (
    <div className={s.now}>
      {key && host ? <CodeBlock code={`ssh ${host}`} label={t('ssh.direct.command')} prompt wrap lang="shell" /> : null}
      <div className={s.key}>
        <span className={s.who}>
          <PixelSign name="key" size={20} />
          <span className={s.words}>
            <span className={s.name}>
              <span className={s.text}>{key ? name : t('ssh.none')}</span>
              {tip ? <InfoTip text={`${tipT('own')} ${tipT('one', { name: c.name })}`} subject={t('ssh.fact.key')} /> : null}
            </span>
            {print ? <Tooltip content={print}><span tabIndex={0} className={s.print}>{shortPrint(print)}</span></Tooltip> : null}
            {key ? <span className={s.quiet}>{added ? <When at={added} text={`${t('ov.keyAdded')} ${dayText(added)}`} /> : t('ssh.key.on')}</span> : null}
            {note ? <span className={s.quiet}>{note}</span> : null}
          </span>
        </span>
        <span className={s.acts}>{children}</span>
      </div>
    </div>
  );
}
