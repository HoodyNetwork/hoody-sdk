// "Use from your PC": the computer pane A shows, and how to reach its files from a PC.
// The tab asks one question first, "What do you want to do?", as one list of four choices (kit ChoiceCards, kept in the
// URL as way=): a folder on the PC (hoody mount), a network drive (the files address, nothing to install), a PC folder
// inside the computer (hoody share), or from code (the Hoody SDK). Under it only the chosen way shows, as numbered steps:
// install (a picker over every install method, each with its sign-in line), what else the PC needs, then the lines to
// run with what the person gets as the section's sentence. The network drive shows the Mount dialog's own steps in
// place. Last, About this computer: its name, id, access rules, what this session may do and its files address.
// The computer id is masked on screen (kit maskId) and copied whole (CodeBlock `copy`); the files address shows only
// masked (core maskAddress) in the address and SDK lines, copied whole. A session that cannot change files sees the
// read-only lines first (mount and share) and the line that the CLI signs in on its own. The lines are POSIX shell; a
// computer name with a ' gets the PowerShell spelling said under both blocks of lines. The PC folder stays under
// ~/hoody/ (logic mountFolderName: a name or leaf that could leave it gives the id tail instead), and a pane A path that
// is not one the page opens, or holds a ' or a control character, gets no folder-only line (logic mountPathOk).
// Layout: kit sections only.
import { AddressText, AnatomySection, Band, Button, ChoiceCards, CodeBlock, ComputerLink, CopyButton, Disclosure, Facts, QrButton, Row, RowNote, SegmentedControl, SettingGroup, SettingRow, Stack, cliCommand, currentPlatformHosts, systemOfAgent, useSearch, useSearchParam, useStrings, useWindow, webAddress, type CodeLine, type Fact, type IconName } from '@kit';
import { Area, Rows, ThingRow } from '@kit/look';
import { hostEnv, maskAddress, useCurrentComputer } from '@core';
import { useMemo, useState } from 'react';
import { DriveSection, MountDialog } from '../Mount';
import { useComputerById } from '../byId';
import { filesAddress, useCanChange, type FilesComputer, type FilesComputers } from '../data';
import { paneGiven, paneHref, paneNamed, panesOf } from '../logic';
import mountStrings from '../Mount.strings.en.json';
import type { FirstPane } from '../viewmode';
import { CLI_INSTALL, NPX, SDK_IMPORT, SDK_INSTALL, WAYS, mountLinesOf, sdkOf, shareLinesOf, wayOf, type Way } from './lines';
import { PcGuide } from './PcGuide';
import strings from './pc.strings.en.json';

/** Each way's mark in the choice: a folder, a drive on the network, a folder that goes up, code. */
const WAY_ICON: Record<Way, IconName> = { folder: 'files', drive: 'server', share: 'upload', code: 'scripts' };
/** The install picker's choices, in order. */
export const CLI_METHODS = ['unix', 'windows', 'npm', 'npx'] as const;
export type CliMethod = (typeof CLI_METHODS)[number];
export const SDK_MANAGERS = ['npm', 'bun'] as const;
export type SdkManager = (typeof SDK_MANAGERS)[number];

export function PcPanel({ computers, first = 'only' }: { computers: FilesComputers; first?: FirstPane }) {
  const t = useStrings(strings);
  const search = useSearch();
  const canChange = useCanChange();
  const [wayParam, setWay] = useSearchParam('way');
  // How many steps of which way are done ("folder-2"): another way starts at its first step.
  const [stepParam, setStep] = useSearchParam('step');
  // The computer pane A shows, found as Browse finds it: a link may name one by id that is not among the rows Files read.
  const url = panesOf(search).a;
  const listed = paneNamed(computers, url);
  const byId = useComputerById(url.id && !listed && computers.rows !== null ? url.id : null);
  // An address that names none (the menu's own line) is about the top bar's computer, as the page's head says.
  const top = useCurrentComputer()?.container.id;
  const own = !url.handle && !url.id ? computers.rows?.find((x) => x.id === top) : undefined;
  const c = listed ?? byId.computer ?? own;
  const wayOptions = useMemo(
    () => WAYS.map((w) => ({ value: w, icon: WAY_ICON[w], name: t(`way.${w}`, { name: c?.name ?? '' }), line: t(`way.${w}.what`, { name: c?.name ?? '' }) })),
    [t, c?.name],
  );
  if (!c && url.id && !byId.settled) return <AnatomySection id="files-pc-way" title={t('way.title')} state={{ kind: 'loading', rows: 4 }}>{null}</AnatomySection>;
  if (!c && hostEnv().browserPage === true && computers.rows?.length) return (
    <Area id="files-pc-pick" title={t('pick.here')}>
      <Rows label={t('pick.here')}>
        {computers.rows.map((x) => <ThingRow key={x.id} name={x.name} colour={x.color ?? null} {...(x.city ? { place: { country: x.country, name: x.city } } : {})} href={paneHref(search, 'a', paneGiven(computers, x, '/'))} />)}
      </Rows>
    </Area>
  );
  if (!c) return <AnatomySection id="files-pc-pick" title={t('pick.title')} description={first === 'left' ? t('pick.bodyLeft') : first === 'from' ? t('pick.bodyFrom') : t('pick.body')} />;
  const address = filesAddress(c);
  const way = wayOf(typeof wayParam === 'string' ? wayParam : undefined);
  const name = c.name;
  const [stepWay, stepCount] = (stepParam ?? '').split('-');
  const done = stepWay === way && /^\d$/.test(stepCount ?? '') ? Number(stepCount) : 0;
  const choose = (w: Way) => setWay(w === WAYS[0] ? undefined : w);
  // The web has a guide of its own; the sections below are the terminal's.
  if (hostEnv().browserPage === true) return <PcGuide key={c.id} c={c} path={own ? '/' : url.path ?? '/'} canChange={canChange} address={address} way={way} onWay={choose} step={done} onStep={(n) => setStep(n > 0 ? `${way}-${n}` : undefined, { replace: true })} />;
  return (
    <Stack>
      <AnatomySection id="files-pc-way" title={t('way.title')} description={t('way.body')} note={t('notOffered')}>
        <ChoiceCards<Way>
          joined
          label={t('way.title')}
          options={wayOptions}
          value={way}
          onChange={choose}
        />
      </AnatomySection>
      {way === 'drive' ? (
        <DriveSection name={name} url={address} />
      ) : way === 'share' ? (
        <>
          <Install step={1} />
          <Needs c={c} step={2} />
          <ShareLines c={c} canChange={canChange} />
        </>
      ) : way === 'code' ? (
        <>
          <SdkInstall />
          <Needs c={c} step={2} fuse />
          <SdkLines name={name} address={address} />
        </>
      ) : (
        <>
          <Install step={1} />
          <Needs c={c} step={2} fuse />
          <MountLines c={c} path={own ? '/' : url.path ?? '/'} canChange={canChange} address={address} />
        </>
      )}
      <About c={c} address={address} canChange={canChange} drive={way === 'drive'} />
    </Stack>
  );
}

/** The reader's browser agent, read through the host: none where the Hub is not a web page (a terminal), so the
 *  Unix way shows first there. */
function readerAgent(): { userAgent: string; maxTouchPoints: number } | undefined {
  const env = hostEnv();
  const facts = env.browserPage === true ? env.alertHost?.facts() : undefined;
  return facts ? { userAgent: facts.ua, maxTouchPoints: facts.touch } : undefined;
}

/** Step 1 of the command-line ways: every way to get the hoody command, each with its sign-in line. The reader's own
 *  system shows first. */
function Install({ step }: { step: number }) {
  const t = useStrings(strings);
  // The sign-in names the platform only when it is not the CLI's default (kit cliCommand): the mount and share lines
  // below use the platform the CLI signed in to.
  const signIn = cliCommand('login --web', currentPlatformHosts());
  const [method, setMethod] = useState<CliMethod>(() => (systemOfAgent(readerAgent()) === 'windows' ? 'windows' : 'unix'));
  const lines = (install: string): CodeLine[] => [{ caption: t('need.install'), code: install }, { caption: t('need.signIn'), code: signIn }];
  const methods = {
    unix: lines(CLI_INSTALL.unix),
    windows: lines(CLI_INSTALL.windows),
    npm: lines(CLI_INSTALL.npm),
    npx: [{ caption: t('need.signIn'), code: signIn.replace(/^hoody /, `${NPX} `) }],
  } satisfies Record<CliMethod, CodeLine[]>;
  return (
    <AnatomySection id="files-pc-install" title={t('step', { n: String(step), what: t('need.title') })} description={t('need.cli')}>
      <Stack gap={2}>
        <SegmentedControl<CliMethod>
          label={t('need.method')}
          fullWidth
          items={CLI_METHODS.map((id) => ({ id, label: t(`need.m.${id}`) }))}
          value={method}
          onChange={setMethod}
          description={t(`need.m.${method}.note`)}
        />
        <CodeBlock key={method} lang="shell" label={t('need.cliLabel')} lines={methods[method]} />
      </Stack>
    </AnatomySection>
  );
}

/** Step 1 from code: the package in the project. */
function SdkInstall() {
  const t = useStrings(strings);
  const [manager, setManager] = useState<SdkManager>('npm');
  return (
    <AnatomySection id="files-pc-sdk-install" title={t('step', { n: '1', what: t('sdk.install') })} description={t('sdk.installBody')}>
      <Stack gap={2}>
        <SegmentedControl<SdkManager> label={t('sdk.manager')} fullWidth items={SDK_MANAGERS.map((id) => ({ id, label: t(`sdk.m.${id}`) }))} value={manager} onChange={setManager} />
        <CodeBlock key={manager} lang="shell" label={t('sdk.installLabel')} code={SDK_INSTALL[manager]} />
      </Stack>
    </AnatomySection>
  );
}

/** What else the PC needs, in the open: a mount or a share stops without them. `fuse`: the ways that mount a folder
 *  on the PC also need the system's own mount driver. */
function Needs({ c, step, fuse }: { c: FilesComputer; step: number; fuse?: boolean }) {
  const t = useStrings(strings);
  const needs: Fact[] = [
    { label: t('need.rclone.label'), value: t('need.rclone') },
    ...(fuse ? [
      { label: t('need.mac.label'), value: t('need.mac') },
      { label: t('need.windows.label'), value: t('need.windows') },
      { label: t('need.linux.label'), value: t('need.linux') },
    ] : []),
    { label: c.name, value: t('need.kit') },
  ];
  return (
    <AnatomySection id="files-pc-needs" title={t('step', { n: String(step), what: t('need.more') })} description={t('need.moreBody')}>
      <Facts layout="grid" items={needs} columns={1} label={t('need.more')} />
    </AnatomySection>
  );
}

function MountLines({ c, path, canChange, address }: { c: FilesComputer; path: string; canChange: boolean; address: string }) {
  const t = useStrings(strings);
  // Three lines first: the session's own mount, the folder in pane A (or read-only), and unmount; the rest is folded below.
  const { dir, first, second, stop, more, quoted } = mountLinesOf(t, c, path, canChange, address);
  const lines: CodeLine[] = [first, second, stop];
  return (
    <AnatomySection
      id="files-pc-mount"
      title={t('step', { n: '3', what: t('mount.title', { name: c.name }) })}
      description={t('mount.get', { name: c.name, dir })}
    >
      <Stack gap={2}>
        {c.rules === 'open' ? null : <RowNote>{t(c.rules === 'set' ? 'mount.rules' : 'mount.rulesUnknown', { name: c.name })}</RowNote>}
        {canChange ? null : <RowNote>{t('mount.signIn')}</RowNote>}
        <CodeBlock lang="shell" label={t('mount.label', { name: c.name })} lines={lines} footer={quoted ? t('shell.quote') : t('shell.posix')} />
        <Disclosure title={t('mount.more')} description={t('mount.forceNote')}>
          <CodeBlock lang="shell" label={t('mount.moreLabel', { name: c.name })} lines={more} footer={quoted ? t('shell.quote') : t('shell.posix')} />
        </Disclosure>
      </Stack>
    </AnatomySection>
  );
}

function ShareLines({ c, canChange }: { c: FilesComputer; canChange: boolean }) {
  const t = useStrings(strings);
  // One of the two shares runs, never both: each has a box of its own, so no Copy all puts the writable one after the
  // read-only one.
  const { first, second, list, stop } = shareLinesOf(t, c, canChange);
  const after: CodeLine[] = [list, stop];
  return (
    <AnatomySection
      id="files-pc-share"
      title={t('step', { n: '3', what: t('share.title', { name: c.name }) })}
      description={t('share.get', { name: c.name })}
      notices={<Band /* noDetails: a standing warning, nothing was refused */ tone="warn" size="table">{t('share.deletes')}</Band>}
    >
      <Stack gap={2}>
        {canChange ? null : <RowNote>{t('share.signIn', { name: c.name })}</RowNote>}
        <CodeBlock lang="shell" label={t('share.label', { name: c.name })} lines={[first]} />
        <CodeBlock lang="shell" lines={[second]} />
        <CodeBlock lang="shell" lines={after} />
      </Stack>
    </AnatomySection>
  );
}

/** The Hoody SDK way: the files address is shown masked, copied whole. */
function SdkLines({ name, address }: { name: string; address: string }) {
  const t = useStrings(strings);
  return (
    <AnatomySection id="files-pc-sdk" title={t('step', { n: '3', what: t('sdk.title') })} description={address ? t('sdk.body', { name }) : t('sdk.noAddress', { name })}>
      {address ? (
        <CodeBlock
          label={t('sdk.label')}
          lang="ts"
          lines={[
            { code: SDK_IMPORT, copyLabel: t('sdk.copyImport') },
            { code: sdkOf(maskAddress(address)), copy: sdkOf(address), copyLabel: t('sdk.copyCall') },
          ]}
        />
      ) : null}
    </AnatomySection>
  );
}

/** About this computer: its name, access rules, what this session may do, a copy action for its id, and its files
 *  address row (with Mount as that row's action) wherever the network-drive way does not already show it. */
function About({ c, address, canChange, drive }: { c: FilesComputer; address: string; canChange: boolean; drive: boolean }) {
  const t = useStrings(strings);
  const tm = useStrings(mountStrings);
  const [mounting, setMounting] = useWindow('files-mount');
  const web = webAddress(address);
  const facts: Fact[] = [
    { label: t('atGlance.computer'), value: <Row gap={2} align="center"><ComputerLink name={c.name} id={c.id} /><CopyButton text={c.id} label={t('atGlance.copyId')} /></Row> },
    { label: t('atGlance.rules'), value: t(c.rules === 'set' ? 'atGlance.rules.set' : c.rules === 'open' ? 'atGlance.rules.open' : 'atGlance.rules.unknown') },
    { label: t('atGlance.session'), value: t(canChange ? 'atGlance.session.change' : 'atGlance.session.read') },
    ...(address ? [] : [{ label: t('atGlance.address'), value: t('atGlance.noAddress') }]),
  ];
  return (
    <AnatomySection id="files-pc-glance" title={t('atGlance.title', { name: c.name || t('computer.this') })} description={t('atGlance.body')}>
      <Stack>
        <Facts layout="grid" columns={3} items={facts} label={t('atGlance.title', { name: c.name || t('computer.this') })} />
        {address && !drive ? (
          <SettingGroup label={t('atGlance.address')}>
            <SettingRow
              label={t('atGlance.address')}
              actions={(
                <>
                  <CopyButton text={address} label={t('atGlance.copyAddress')} />
                  <QrButton url={web || undefined} name={t('atGlance.address')} size="sm" resetKey={address} />
                  <Button size="sm" variant="ghost" icon="link" literal onPress={() => setMounting(true)}>{tm('mount.short')}</Button>
                </>
              )}
            >
              <AddressText url={address} open name={t('atGlance.address')} />
            </SettingRow>
          </SettingGroup>
        ) : null}
        {mounting && address ? <MountDialog name={c.name} url={address} onClose={() => setMounting(false)} /> : null}
      </Stack>
    </AnatomySection>
  );
}
