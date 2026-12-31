// SSH access on the Connect tab: the one step this computer needs next (add a key, or the command to run), then the two
// other ways in side by side. Drawn with the tab's own section and rows, like the program links under it.
import { ActionBar, AnatomySection, CodeBlock, CodeLine, Link, RowNote, Stack, StepList, SubSection, When, cliCommand, currentPlatformHosts, maskId, platformText, useStrings, type ActionSpec } from '@kit';
import type { ReactNode } from 'react';
import { computerSel } from '@core';
import { featureValue } from '../features-logic';
import { bucket, dateOf, dayText, hasSshKey, sshHost } from '../logic';
import { useOut } from './useOut';
import strings from '../strings.en.json';
import type { Computer } from '../types';
import { Half, Halves, Keep, Padded } from './TabA';
import { FactRow, FactRows, Mark } from './TabRows';

export const GATEWAY = 'ssh hoody.com';
// Written for hoody.com and pointed at the platform the Hub runs on (kit platformText); the sign-in names the platform
// only when it is not the CLI's default (kit cliCommand).
export const INSTALL = 'curl -fsSL https://install.hoody.com | sh';

export interface ConnectSshProps {
  c: Computer;
  /** The session may set and replace the key: the account's own, never shared access or an access key. */
  canSshKey: boolean;
  onSshKey: () => void;
}

/** The SSH access card: the line under its title says what SSH needs or what keeps it from connecting now, with a key or
 *  without; under it the state's one step, then the other ways in. */
export function ConnectSsh(props: ConnectSshProps) {
  const t = useStrings(strings);
  const { c } = props;
  const state = bucket(c.status);
  const v = { name: c.name };
  // It never starts again: no key is asked for and none is explained.
  if (c.server_expired === true)
    return (
      <AnatomySection headingStyle="group" id="connect-ssh" title={t('ssh.title')} description={t('ov.expiredBandNoDate', v)} flush>
        <Stack gap={0}>
          {hasSshKey(c) ? <><Command c={c} /><KeyRow {...props} /></> : <NoKeyRow {...props} />}
          <OtherWays c={c} />
        </Stack>
      </AnatomySection>
    );
  // A placed computer always has an address, running or not: without one its server is missing or not ready yet, and
  // starting the computer would not help.
  if (!sshHost(c))
    return (
      <AnatomySection headingStyle="group" id="connect-ssh" title={t('ssh.title')} description={t(state === 'starting' ? 'ssh.noAddress.starting' : 'ssh.noAddress.lost', v)} flush>
        <Stack gap={0}>
          {hasSshKey(c) ? <><Command c={c} /><KeyRow {...props} /></> : <NoKeyRow {...props}>{t(props.canSshKey ? 'ssh.none.why' : 'ssh.none.owner', v)}</NoKeyRow>}
          <OtherWays c={c} />
        </Stack>
      </AnatomySection>
    );
  const line = state === 'running' ? t('sshd.lede') : t(state === 'stopped' ? 'ssh.stopped' : 'ssh.notRunning', v);
  return (
    <AnatomySection headingStyle="group" id="connect-ssh" title={t('ssh.title')} description={line} flush>
      {/* One block: its parts bring their own room and rules, so the card's gap between children stays out. */}
      <Stack gap={0}>
        {hasSshKey(c) ? (
          <><Command c={c} /><KeyRow {...props}>{props.canSshKey ? null : <Keep>{t('ssh.key.owner', v)}</Keep>}</KeyRow></>
        ) : (
          <NoKeyRow {...props}>{t(props.canSshKey ? 'ssh.none.why' : 'ssh.none.owner', v)}</NoKeyRow>
        )}
        <OtherWays c={c} />
      </Stack>
    </AnatomySection>
  );
}

/** No key: what it is for (its children) and the one button that adds it, for who may add one while it can still help. */
function NoKeyRow({ c, canSshKey, onSshKey, children }: ConnectSshProps & { children?: ReactNode }) {
  const t = useStrings(strings);
  const add: ActionSpec = { id: 'ssh-key', label: t('ssh.key.set'), icon: 'key', onPress: onSshKey, opens: 'dialog' };
  return (
    <FactRows label={t('ssh.fact.key')}>
      <FactRow lead={<Mark icon="key" />} name={t('ssh.none')} end={canSshKey && c.server_expired !== true ? <ActionBar label={t('ssh.fact.key')} size="sm" primary={add} /> : undefined}>
        {children}
      </FactRow>
    </FactRows>
  );
}

/** The command, the main thing once a key is set; without an address a row says that there is none. */
function Command({ c }: { c: Computer }) {
  const t = useStrings(strings);
  const host = sshHost(c);
  return host ? (
    <Padded>
      <CodeBlock code={`ssh ${host}`} label={t('ssh.direct.command')} prompt wrap lang="shell" />
    </Padded>
  ) : (
    <FactRows label={t('ssh.direct.command')}>
      <FactRow lead={<Mark icon="warn" />} name={t('ssh.noAddress')} />
    </FactRows>
  );
}

/** The key that is set, a quiet row: its day, what its children add, and its buttons for who may change it. */
function KeyRow({ c, canSshKey, onSshKey, children }: ConnectSshProps & { children?: ReactNode }) {
  const t = useStrings(strings);
  const out = useOut();
  const added = dateOf(c.ssh_key_installed_at);
  const replace: ActionSpec = { id: 'ssh-key', label: t('ssh.key.replace'), onPress: onSshKey, opens: 'dialog' };
  // Only for who may change a key: the Keys page tells anyone else that keys are managed from the account.
  const manage: ActionSpec = { id: 'ssh-keys', label: t('ssh.key.manage'), onPress: () => out.sshKeys(computerSel(c)) };
  return (
    <FactRows label={t('ssh.fact.key')}>
      <FactRow
        lead={<Mark icon="key" />}
        name={t('ssh.fact.key')}
        end={canSshKey ? <ActionBar label={t('ssh.fact.key')} size="sm" secondary={out.has.keys ? [manage, replace] : [replace]} /> : undefined}
      >
        <Keep>{added ? <When at={added} text={`${t('ov.keyAdded')} ${dayText(added)}`} /> : t('ssh.key.on')}</Keep>
        {children}
      </FactRow>
    </FactRows>
  );
}

/** A step's words, and its command on the line under them, so every command starts on one edge. */
function Step({ words, children }: { words: string; children: ReactNode }) {
  return (
    <Stack gap={0}>
      <span>{words}</span>
      {children}
    </Stack>
  );
}

/** The two ways in that need no key on this computer: the Hoody CLI on the person's device, and hoody.com's session. */
function OtherWays({ c }: { c: Computer }) {
  const t = useStrings(strings);
  return (
    <Halves>
      <Half>
        <SubSection title={t('ssh.cli.title')}><CliWay c={c} /></SubSection>
      </Half>
      <Half>
        <SubSection title={t('ssh.gateway.title')}><GatewayWay /></SubSection>
      </Half>
    </Halves>
  );
}

/** With the command line: its steps, without a title (the place Access folds them under one). */
export function CliWay({ c }: { c: Computer }) {
  const t = useStrings(strings);
  const hosts = currentPlatformHosts();
  // `hoody shell` goes through the computer's own terminal program, which comes with the Hoody Kit: no step without it.
  const shell = featureValue(c, 'hoody_kit') === true;
  return (
    <>
      {shell ? <RowNote>{t('ssh.cli.body', { name: c.name })}</RowNote> : null}
      {/* Each command with its own Copy. The computer's id is masked here and copied whole. */}
      <StepList
        label={t('ssh.cli.title')}
        groups={[
          {
            items: [
              {
                id: 'install',
                text: <Step words={t('ssh.cli.install')}><CodeLine value={platformText(INSTALL, hosts)} copyLabel={t('ssh.cli.installCopy')} /></Step>,
                note: <Link href={`https://${hosts.install}`} variant="nav" iconEnd="external">{t('ssh.cli.from')}</Link>,
              },
              {
                id: 'login',
                text: <Step words={t('ssh.cli.login')}><CodeLine value={cliCommand('login', hosts)} copyLabel={t('ssh.cli.loginCopy')} /></Step>,
                note: <Link href={`https://${hosts.sdk}`} variant="nav" iconEnd="external">{t('ssh.cli.sdk')}</Link>,
              },
              ...(shell
                ? [
                    {
                      id: 'shell',
                      text: <Step words={t('ssh.cli.shell', { name: c.name })}><CodeLine value={cliCommand(`shell ${maskId(c.id)}`, hosts)} copy={cliCommand(`shell ${c.id}`, hosts)} copyLabel={t('ssh.cli.shellCopy')} /></Step>,
                    },
                  ]
                : []),
            ],
          },
        ]}
      />
    </>
  );
}

/** Through hoody.com: its one step, without a title. */
export function GatewayWay() {
  const t = useStrings(strings);
  return (
    <>
      <RowNote>{t('ssh.gateway.body')}</RowNote>
      <StepList
        label={t('ssh.gateway.title')}
        groups={[
          {
            items: [
              {
                id: 'gateway',
                text: <Step words={t('ssh.gateway.command')}><CodeLine value={GATEWAY} copyLabel={t('ssh.gateway.copy')} /></Step>,
                note: <Link href="https://ssh.hoody.com" variant="nav" iconEnd="external">{t('ssh.gateway.link')}</Link>,
              },
            ],
          },
        ]}
      />
    </>
  );
}
