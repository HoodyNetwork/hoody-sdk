// SSH, opened under its row: one choice of three ways (the Hoody CLI, a key, hoody.com) and what the chosen one needs in the frame
// below. What keeps SSH from working now stands over them; while it works there is nothing to say.
import { computerSel } from '@core';
import { ActionMenu, AnatomySection, Button, CodeBlock, Link, SegmentedControl, cliCommand, currentPlatformHosts, maskId, platformText, useIsPhone, useStrings } from '@kit';
import { useState } from 'react';
import { featureValue } from '../../../features-logic';
import { links } from '../../../links';
import { bucket, hasSshKey, selOf, sshHost, withoutKit } from '../../../logic';
import pageStrings from '../../../strings.en.json';
import type { Computer } from '../../../types';
import { GATEWAY, INSTALL, type ConnectSshProps } from '../../ConnectSsh';
import { KeyNow } from '../../ssh/KeyNow';
import { SshTip } from '../../ssh/SshTip';
import { QuietNote } from '../../TabA';
import { useOut } from '../../useOut';
import s from './calm.module.css';
import strings from './strings.en.json';

// Names, the same in every language. The address alone keeps the three ways on one line of a phone.
const CLI = 'Hoody CLI';
const HOSTED = 'hoody.com';
type Way = 'cli' | 'key' | 'gateway';

export function Ssh({ c, canSshKey, onSshKey }: ConnectSshProps) {
  const t = useStrings(pageStrings);
  const ta = useStrings(strings);
  const out = useOut();
  const phone = useIsPhone();
  const v = { name: c.name };
  const state = bucket(c.status);
  const host = sshHost(c);
  const key = hasSshKey(c);
  const ended = c.server_expired === true;
  // Without a key the CLI is what works at once; it opens a shell only where the Hoody Kit is known to be there.
  const [picked, setPicked] = useState<Way | null>(null);
  const way = picked ?? (key || featureValue(c, 'hoody_kit') !== true ? 'key' : 'cli');
  const problem = ended ? t('ov.expiredBandNoDate', v)
    : !host ? t(state === 'starting' ? 'ssh.noAddress.starting' : 'ssh.noAddress.lost', v)
    : state === 'running' ? null
    : t(state === 'stopped' ? 'ssh.stopped' : 'ssh.notRunning', v);
  // What the key is for, or who can change it. A computer that never starts again asks for none.
  const why = ended ? null : key ? (canSshKey || !host ? null : t('ssh.key.owner', v)) : t(canSshKey ? 'ssh.none.why' : 'ssh.none.owner', v);
  return (
    <AnatomySection headingStyle="group" id="connect-ssh" title={t('ssh.title')} headless>
      {problem ? <QuietNote>{problem}</QuietNote> : null}
      <div className={s.sshWays}>
        <div className={s.sshHead}>
          <SegmentedControl label={t('ssh.title')} value={way} onChange={setPicked}
            items={[{ id: 'cli', label: CLI }, { id: 'key', label: t('ssh.fact.key') }, { id: 'gateway', label: phone ? HOSTED : t('ssh.gateway.title') }]} />
          <QuietNote>{withoutKit(c) ? t('connect.noKit', { name: c.name || t('computer.thisStart') }) : <>{ta('links')} <Link href={links.programs(selOf(c))}>{ta('links.go')}</Link></>}</QuietNote>
        </div>
        {way === 'cli' ? <CliCommands c={c} /> : way === 'gateway' ? <GatewayCommand /> : (
          <div className={s.sshFrame}>
            <KeyNow c={c} note={why} tip={!problem}>
              {canSshKey && (key || !ended) ? <Button size="sm" onPress={onSshKey}>{t(key ? 'ssh.key.replace' : 'ssh.key.set')}</Button> : null}
              {canSshKey && key && out.has.keys ? (
                <ActionMenu size="sm" label={ta('ssh.more')} items={[{ id: 'ssh-keys', label: t('ssh.key.manage'), icon: 'key', onAction: () => out.sshKeys(computerSel(c)) }]} />
              ) : null}
            </KeyNow>
            <SshTip c={c} />
          </div>
        )}
      </div>
    </AnatomySection>
  );
}

/** The CLI's commands in one block. The computer's id is masked here and copied whole. */
function CliCommands({ c }: { c: Computer }) {
  const t = useStrings(pageStrings);
  const hosts = currentPlatformHosts();
  // `hoody shell` goes through the computer's own terminal program, which comes with the Hoody Kit: no line without it.
  const shell = featureValue(c, 'hoody_kit') === true;
  return (
    <CodeBlock
      className={s.sshCode}
      lang="shell"
      chained // the sign-in asks: a line pasted after it would be taken as its answer
      label={shell ? t('ssh.cli.body', { name: c.name }) : CLI}
      lines={[
        { caption: t('ssh.cli.install'), code: platformText(INSTALL, hosts), copyLabel: t('ssh.cli.installCopy') },
        { caption: t('ssh.cli.login'), code: cliCommand('login', hosts), copyLabel: t('ssh.cli.loginCopy') },
        ...(shell ? [{ caption: t('ssh.cli.shell', { name: c.name }), code: cliCommand(`shell ${maskId(c.id)}`, hosts), copy: cliCommand(`shell ${c.id}`, hosts), copyLabel: t('ssh.cli.shellCopy') }] : []),
      ]}
      footer={
        <span className={s.sshFoot}>
          <Link href={`https://${hosts.install}`} variant="nav" iconEnd="external">{t('ssh.cli.from')}</Link>
          <Link href={`https://${hosts.sdk}`} variant="nav" iconEnd="external">{t('ssh.cli.sdk')}</Link>
        </span>
      }
    />
  );
}

/** hoody.com's one command, in the same block. */
function GatewayCommand() {
  const t = useStrings(pageStrings);
  return (
    <CodeBlock
      className={s.sshCode}
      lang="shell"
      label={t('ssh.gateway.body')}
      lines={[{ caption: t('ssh.gateway.command'), code: GATEWAY, copyLabel: t('ssh.gateway.copy') }]}
      footer={<Link href="https://ssh.hoody.com" variant="nav" iconEnd="external">{t('ssh.gateway.link')}</Link>}
    />
  );
}
