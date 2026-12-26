// The Setup drawer: how to connect a device to the computer named in its title. The intro sits in the drawer subtitle;
// one flat Track holds the steps: What to connect (two choices), On your device (host and port, plus an Advanced fold
// whose label carries its hint), Run on your device (CLI or SDK tabs acting as the code block header once fields are
// valid, hidden until then), and a wait row naming the outcome, its access note and the two buttons beside it.
// Nothing is sent from here: the device opens the tunnel, and the live list shows it (new rows get a "New" mark).
import { keepsChanges, onBump, portAddress, type Target } from '@core';
import { AddressField, Band, Checkbox, ChoiceCards, CodeBlock, Disclosure, Drawer, FaqLink, Facts, InlineActions, SegmentedControl, Stack, TextField, Track, TrackStep, Why, cliCommand, currentPlatformHosts, maskId, platformText, useStrings, type TrackState } from '@kit';
import { useEffect, useMemo, useRef, useState } from 'react';
import { pageFaq } from '../faq';
import { buildSetup, checkSetup, kitUserErrorKey, riskyPorts, type SetupInput, type SetupMode } from '../setup';
import { accessActions } from './access';
import s from './Tunnels.module.css';
import strings from '../strings.en.json';

/** Props for the Connect a device setup drawer. */
export interface SetupProps {
  isOpen: boolean;
  onClose: () => void;
  computerId: string;
  /** The computer's name, said in the title and the lines that are about it. */
  computerName: string;
  target: Target | null;
  /** The Hub's own reads were refused: the computer likely asks for a password, so the box starts ticked (Advanced open). */
  loginLikely: boolean;
  access?: (() => void) | undefined;
  keys?: (() => void) | undefined;
}

// Written for hoody.com and pointed at the platform the Hub runs on (kit platformText); the sign-in names the platform only
// when it is not the CLI's default (kit cliCommand).
const INSTALL = 'curl -fsSL https://install.hoody.com | sh';
const SDK_INSTALL = 'npm install hoody-sdk';

/** What the person chose in the drawer. */
interface SetupDraft {
  input: SetupInput;
  tool: 'cli' | 'sdk';
  advancedOpen: boolean;
}
// The choices of a Setup still open, by computer, in this tab's memory: its Access settings and Keys buttons leave the
// page, and Back opens Setup again (the drawer is in the address) with the same port and command, never the first ones.
// Another computer chosen under the open drawer has its own. Closing Setup drops them all, and so does another account
// or a sign-out.
const drafts = new Map<string, SetupDraft>();
onBump((reason) => {
  if (!keepsChanges(reason)) drafts.clear();
});

/** Guided drawer that builds copy-paste CLI or SDK tunnel commands for the selected computer. */
export function Setup({ isOpen, onClose, computerId, computerName, target, loginLikely, access, keys }: SetupProps) {
  const t = useStrings(strings);
  const { byId } = pageFaq(t);
  const hosts = useMemo(() => currentPlatformHosts(), []);
  const [draft, setDraft] = useState<SetupDraft>(
    () => drafts.get(computerId) ?? { input: { mode: 'expose', host: '', port: '3000', computerPort: '', kitLogin: loginLikely, kitUser: '' }, tool: 'cli', advancedOpen: loginLikely },
  );
  const { input, tool, advancedOpen } = draft;
  const set = (patch: Partial<SetupInput>) => setDraft((d) => ({ ...d, input: { ...d.input, ...patch } }));
  // Kept once something was chosen: an untouched Setup opens as the computer's state says then.
  const opened = useRef(draft);
  useEffect(() => {
    if (draft !== opened.current) drafts.set(computerId, draft);
  }, [draft, computerId]);
  const close = () => {
    drafts.clear();
    onClose();
  };
  const check = useMemo(() => checkSetup(input), [input]);
  const built = check.ok ? buildSetup(check.value, computerId, hosts.api) : null;
  const problems = check.ok ? {} : check.problems;
  const expose = input.mode === 'expose';
  const name = { name: computerName };
  // A field inside Advanced that blocks the command keeps it open, and so does a risky computer port (its warning sits
  // under that field): what has to be fixed or seen is never folded away.
  const advancedBlocks = problems.computerPort !== undefined || problems.kitUser !== undefined;
  // The command shows the computer's id masked; Copy gives the whole command.
  const shown = (text: string) => text.split(computerId).join(maskId(computerId));

  // The one open step: the device's fields while one blocks the command, else running it.
  const fieldsBlock = !built;
  const laptopState: TrackState = fieldsBlock ? 'now' : 'done';
  const runState: TrackState = fieldsBlock ? 'later' : 'now';
  // Where the tunnel will answer, once the fields say it: a web address, or a port inside the computer. Unknown until
  // it connects when the computer picks the port.
  const shownAt =
    expose && built?.previewPort != null && target ? (
      <AddressField url={portAddress(target.project, target.container, built.previewPort)} label={t('web.label', { port: built.previewPort })} resetKey={computerId} />
    ) : !expose && built?.inside ? (
      <Facts layout="plain" columns={1} items={[{ label: t('col.address'), value: built.inside, mono: true, copy: built.inside }]} />
    ) : null;
  // The risky-port warning sits under the port it is about: the device's, the computer's, or both.
  const risky = check.ok ? riskyPorts(check.value) : { laptop: false, computer: false };
  const privileged = built?.warnings.includes('privileged') ?? false;
  const otherHost = built?.warnings.includes('otherHost') ?? false;

  const hostField = (
    <TextField label={t('setup.host')} description={t('setup.host.hint')} value={input.host} onChange={(host) => set({ host })} errorMessage={problems.host === 'v4only' ? t('setup.err.v4only') : problems.host ? t('setup.err.host') : undefined} mono />
  );
  const portField = (
    <TextField label={t('setup.port')} description={t('setup.port.hint')} inputMode="numeric" value={input.port} onChange={(port) => set({ port })} errorMessage={problems.port ? t('setup.err.port') : undefined} mono />
  );
  const computerPortField = (
    <TextField
      label={t('setup.computerPort', name)}
      description={expose ? t('setup.computerPort.hint') : t('setup.computerPort.hint.pull', name)}
      inputMode="numeric"
      value={input.computerPort}
      onChange={(computerPort) => set({ computerPort })}
      errorMessage={problems.computerPort === 'low' ? t('setup.err.low') : problems.computerPort ? t('setup.err.computerPort') : undefined}
      mono
    />
  );

  return (
    <Drawer
      overlayId="tunnels-setup"
      resizeKey="tunnels-setup"
      isOpen={isOpen}
      onOpenChange={(open) => !open && close()}
      title={t('setup.title', name)}
      subtitle={t(expose ? 'setup.intro' : 'setup.intro.pull', name)}
      size="md"
      cancel={t('setup.close')}
    >
      <Track label={t('setup.track')} flat open={fieldsBlock ? 'laptop' : 'run'}>
        <TrackStep id="what" state="done" name={t('setup.what')}>
          {/* One list, a choice a row: side by side the names broke into two and three lines. */}
          <ChoiceCards<SetupMode>
            joined
            // The step above is its visible heading; the group keeps the same name for assistive tech.
            label={t('setup.what')}
            value={input.mode}
            onChange={(mode) => set({ mode })}
            options={[
              { value: 'expose', icon: 'link', name: t('setup.expose'), line: t('setup.expose.hint') },
              { value: 'pull', icon: 'port', name: t('setup.pull'), line: t('setup.pull.hint') },
            ]}
          />
          <Why question={t('setup.twoWays.more')} faq={{ item: byId.twoWays, label: t('setup.twoWays.link') }}>
            {t('setup.what.why')}
          </Why>
        </TrackStep>

        <TrackStep id="laptop" state={laptopState} name={t('setup.where')}>
          <Stack gap={4}>
            <div className={s.endpoint}>
              {/* A warning sits under the field it is about, and the field names it. The band stays mounted with nothing to
                  say while the warning does not apply, so the field never remounts under the person's typing. */}
              <Band tone="warn" /* noDetails: a warning about the person's own choice; nothing was sent */ attach={hostField}>
                {otherHost ? (expose ? t('setup.warn.otherHost') : t('setup.warn.otherHost.pull', name)) : null}
              </Band>
              <Band tone="warn" /* noDetails: a warning about the person's own choice; nothing was sent */ attach={portField} actions={risky.laptop ? <FaqLink item={byId.riskyPorts}>{t('setup.risky.more')}</FaqLink> : null}>
                {risky.laptop ? t('setup.warn.risky') : null}
              </Band>
            </div>
            {/* The label says in a few words what is inside, on one line, so no orphan grey line sits beneath it. */}
            <Disclosure
              title={t('setup.advancedTitle', { title: t('setup.advanced'), hint: t('setup.advanced.hint', name) })}
              isExpanded={advancedOpen || advancedBlocks || risky.computer}
              onExpandedChange={(open) => setDraft((d) => ({ ...d, advancedOpen: open }))}
            >
              <Stack gap={4}>
                <Band tone={risky.computer ? 'warn' : 'neutral'} /* noDetails: a warning about the person's own choice; nothing was sent */ attach={computerPortField} actions={risky.computer ? <FaqLink item={byId.riskyPorts}>{t('setup.risky.more')}</FaqLink> : null}>
                  {risky.computer || privileged ? [risky.computer ? t('setup.warn.risky') : null, privileged ? t('setup.warn.privileged') : null].filter(Boolean).join(' ') : null}
                </Band>
                <Checkbox label={t('setup.login', name)} description={t('setup.login.hint', name)} isSelected={input.kitLogin} onChange={(kitLogin) => set({ kitLogin })} />
                {input.kitLogin && (
                  <TextField label={t('setup.user')} value={input.kitUser} onChange={(kitUser) => set({ kitUser })} errorMessage={problems.kitUser ? t(kitUserErrorKey(problems.kitUser)) : undefined} />
                )}
              </Stack>
            </Disclosure>
          </Stack>
        </TrackStep>

        <TrackStep id="run" state={runState} name={t('setup.run')} why={t(!built ? 'setup.fixFirst' : tool === 'sdk' ? 'setup.run.why.sdk' : 'setup.run.why')}>
          <Stack gap={4}>
            {/* Hide the CLI/SDK tabs until a valid command exists; when shown, they sit directly over the code block with no duplicate title. */}
            {built && (
              <Stack gap={1}>
                <SegmentedControl<'cli' | 'sdk'>
                  variant="folder"
                  label={t('setup.tool')}
                  value={tool}
                  onChange={(next) => setDraft((d) => ({ ...d, tool: next }))}
                  items={[
                    { id: 'cli', label: t('setup.tool.cli') },
                    { id: 'sdk', label: t('setup.tool.sdk') },
                  ]}
                />
                {tool === 'cli' ? (
                  <CodeBlock
                    prompt
                    lang="shell"
                    lines={[
                      { caption: t('setup.step.install'), code: platformText(INSTALL, hosts) },
                      { caption: t('setup.step.signIn'), code: cliCommand('login', hosts) },
                      { caption: t('setup.step.open'), code: shown(built.cli), copy: built.cli },
                    ]}
                    footer={t(input.kitLogin ? 'setup.cli.footer.login' : 'setup.cli.footer')}
                  />
                ) : (
                  <CodeBlock
                    lang="ts"
                    lines={[
                      { caption: t('setup.step.install'), code: SDK_INSTALL },
                      { caption: t('setup.step.program'), code: shown(built.sdk), copy: built.sdk },
                    ]}
                    footer={t('setup.sdk.footer')}
                  />
                )}
              </Stack>
            )}
            <Why question={t('setup.fails')} faq={{ item: byId.fails, label: t('setup.fails.more') }}>
              {t('setup.fails.why')}
            </Why>
          </Stack>
        </TrackStep>

        {/* The outcome: where the tunnel shows up, and who can open it on one meta line. */}
        <TrackStep
          id="online"
          state="wait"
          name={expose ? t('setup.wait.expose') : t('setup.wait.pull', name)}
          why={t(shownAt ? 'setup.listed' : expose ? 'setup.address.later' : 'setup.inside.later')}
          foot={
            expose
              ? {
                  say: t('access.line'),
                  // One group, side by side: loose in the foot each took the whole width on a line of its own.
                  secondary: access || keys ? <InlineActions label={t('access.who')} actions={accessActions(t, access, keys)} /> : undefined,
                }
              : undefined
          }
        >
          {shownAt}
        </TrackStep>
      </Track>
    </Drawer>
  );
}
