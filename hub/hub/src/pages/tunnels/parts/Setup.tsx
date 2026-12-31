// Connect a device: three short steps, one open at a time. What to connect (two choices), On your laptop (the port, and
// what is rarely needed under Advanced), then the command, the one big thing with its Copy. Below it one line waits and
// says "Connected" when the list shows a tunnel that was not there when the window opened. A step that is done is one
// row with its answer; a press opens it again. Nothing is sent from here: the device opens the tunnel.
import { hostEnv, keepsChanges, onBump, portAddress, type Target } from '@core';
import { AddressField, AddressText, Band, Button, Checkbox, CodeBlock, CopyButton, Disclosure, Drawer, FaqLink, Facts, IconButton, InlineActions, QrButton, SegmentedControl, NumberTextField, Stack, TextButton, TextField, Track, TrackStep, Why, cliCommand, currentPlatformHosts, guessKeyOs, maskId, openOutside, platformText, useStrings, type KeyOs } from '@kit';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PickTiles } from '../../../kit/pick';
import { pageFaq } from '../faq';
import { arrivedPlaces, buildSetup, checkSetup, kitUserErrorKey, nextPort, riskyPorts, takenPorts, type SetupInput, type SetupMode, type UsedPort } from '../setup';
import { accessActions } from './access';
import { State } from './Row';
import s from './Tunnels.module.css';
import { useLinkWho } from '../../computers/links';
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
  /** Which of the two ways was pressed on the page: that step is answered then. */
  way?: SetupMode | undefined;
  /** The computer's ports its tunnels hold; null while that is not known. */
  used?: readonly UsedPort[] | null;
  /** Read the computer's tunnels again: asked every few seconds while the command waits for its device. */
  onLook?: (() => void) | undefined;
  access?: (() => void) | undefined;
  keys?: (() => void) | undefined;
}

// Written for hoody.com and pointed at the platform the Hub runs on (kit platformText); the sign-in names the platform only
// when it is not the CLI's default (kit cliCommand).
const INSTALL: Readonly<Record<KeyOs, string>> = {
  mac: 'curl -fsSL https://install.hoody.com | sh',
  linux: 'curl -fsSL https://install.hoody.com | sh',
  windows: 'irm https://install.hoody.com/install.ps1 | iex',
};
const SDK_INSTALL = 'npm install hoody-sdk';
const LOOK_MS = 4000;
/** A host name as an example: the same in every language. */
const HOST_EXAMPLE = 'nas.example.com';
const WEB = hostEnv().browserPage === true;

type Step = 'what' | 'laptop' | 'run';

/** What the person chose in the drawer. */
interface SetupDraft {
  step: Step;
  input: SetupInput;
  tool: 'cli' | 'sdk';
  advancedOpen: boolean;
}
// The choices of a Setup still open, by computer, in this tab's memory: its Access settings and Keys buttons leave the
// page, and Back opens Setup again (the drawer is in the address) with the same port and command, never the first ones.
// Another computer chosen under the open drawer has its own. Closing Setup drops them all, and so does another account
// or a sign-out.
const drafts = new Map<string, SetupDraft>();
// What the computer held when Setup opened, kept as long: a device that connects while the person is at Keys still counts.
const heldFirst = new Map<string, readonly UsedPort[]>();
const forget = () => {
  drafts.clear();
  heldFirst.clear();
};
onBump((reason) => {
  if (!keepsChanges(reason)) forget();
});

/** Guided drawer that builds copy-paste CLI or SDK tunnel commands for the selected computer. */
export function Setup({ isOpen, onClose, computerId, computerName, target, loginLikely, way, used = null, onLook, access, keys }: SetupProps) {
  const t = useStrings(strings);
  const { byId } = pageFaq(t);
  const hosts = useMemo(() => currentPlatformHosts(), []);
  const [draft, setDraft] = useState<SetupDraft>(
    () => drafts.get(computerId) ?? { step: way ? 'laptop' : 'what', input: { mode: way ?? 'expose', host: '', port: '3000', computerPort: '', same: true, more: [], takeover: false, kitLogin: loginLikely, kitUser: '' }, tool: 'cli', advancedOpen: loginLikely },
  );
  // The person's own system, found by itself; the other one is a press away.
  const [os, setOs] = useState<KeyOs>(() => guessKeyOs());
  const { step, input, tool, advancedOpen } = draft;
  const goTo = (next: Step) => setDraft((d) => ({ ...d, step: next }));
  const set = (patch: Partial<SetupInput>) => setDraft((d) => ({ ...d, input: { ...d.input, ...patch } }));
  // Kept once something was chosen: an untouched Setup opens as the computer's state says then.
  const opened = useRef(draft);
  useEffect(() => {
    if (draft !== opened.current) drafts.set(computerId, draft);
  }, [draft, computerId]);
  const close = () => {
    forget();
    onClose();
  };
  const check = useMemo(() => checkSetup(input), [input]);
  const built = check.ok ? buildSetup(check.value, computerId, hosts.api) : null;
  const problems = check.ok ? {} : check.problems;
  // Only what was held when Setup opened: the tunnel this very command opens is not in its own way.
  const [heldAt, setHeldAt] = useState(() => heldFirst.get(computerId) ?? used);
  if (heldAt === null && used !== null) setHeldAt(used);
  useEffect(() => {
    if (heldAt) heldFirst.set(computerId, heldAt);
  }, [heldAt, computerId]);
  const taken = check.ok && used ? takenPorts(check.value, used.filter((u) => heldAt?.some((h) => h.port === u.port && h.kind === u.kind))) : { ports: [], canTake: false };
  const typed = input.computerPort.trim() !== '';
  const tooLow = check.ok && !typed && check.value.port < 80;
  const free = () => set({ same: false, computerPort: '', takeover: false });
  const expose = input.mode === 'expose';
  const who = useLinkWho(computerId, null, isOpen && expose);
  const more = input.more ?? [];
  const name = { name: computerName };
  // A field inside Advanced that blocks the command keeps it open, and so does a risky computer port (its warning sits
  // under that field): what has to be fixed or seen is never folded away.
  const advancedBlocks = problems.computerPort !== undefined || problems.kitUser !== undefined || problems.host !== undefined;
  // The command shows the computer's id masked; Copy gives the whole command.
  const shown = (text: string) => text.split(computerId).join(maskId(computerId));

  // The command stands only while every field is right; a field that is wrong is on the step before it.
  // So is a port another tunnel holds: no command is shown that is known to fail.
  const taking = taken.ports.length > 0 && taken.canTake && !!input.takeover;
  const clashing = taken.ports.length > 0 && !taking;
  const at: Step = step === 'run' && (!built || clashing) ? 'laptop' : step;
  // The one press out of it: the next port nobody holds (it then stands in its field, under Advanced), else a free one.
  const next = clashing && check.ok ? nextPort(check.value, used ?? [], taken.ports) : null;
  const useNext = () =>
    setDraft((d) => ({
      ...d,
      step: 'run',
      ...(next === null ? {} : { advancedOpen: true }),
      input: { ...d.input, takeover: false, ...(next === null ? { same: false, computerPort: '' } : { computerPort: String(next) }) },
    }));
  // The tunnels of this very command, once the computer lists them.
  const came = check.ok && used && heldAt ? arrivedPlaces(check.value, used, heldAt) : [];
  const asked = 1 + more.length;
  const connected = came.length >= asked;
  // The line under the command turns by itself: the list is read every few seconds while that line waits.
  const look = useRef(onLook);
  useEffect(() => {
    look.current = onLook;
  }, [onLook]);
  const waits = at === 'run' && !connected;
  useEffect(() => {
    if (!waits) return;
    const id = setInterval(() => {
      if (hostEnv().visible()) look.current?.();
    }, LOOK_MS);
    return () => clearInterval(id);
  }, [waits]);
  // Where the tunnel answers: said beforehand when the port is fixed, else once it is there.
  const place = came[0];
  const webPort = built?.previewPort ?? place?.port ?? null;
  const webUrl = expose && webPort !== null && target ? portAddress(target.project, target.container, webPort) : '';
  const inside = built?.inside ?? (place ? `${place.addr ?? '127.0.0.1'}:${place.port}` : null);
  const shownAt =
    webUrl ? (
      WEB ? (
        <div className={s.address}>
          <AddressText url={webUrl} className={s.url} />
          <span className={s.lineActs}>
            <CopyButton text={webUrl} label={t('action.copy')} />
            <Button size="sm" iconEnd="external" isDisabled={!connected} {...(connected ? {} : { disabledReason: t('open.away') })} onPress={() => openOutside(webUrl)}>{t('open.go')}</Button>
            <QrButton url={webUrl} name={t('web.label', { port: webPort ?? '' })} size="sm" resetKey={computerId} />
          </span>
        </div>
      ) : <AddressField url={webUrl} label={t('web.label', { port: webPort ?? '' })} resetKey={computerId} />
    ) : !expose && inside ? (
      <Facts layout="plain" columns={1} items={[{ label: t('col.address'), value: inside, mono: true, copy: inside }]} />
    ) : null;
  // The risky-port warning sits under the port it is about: the device's, the computer's, or both.
  const riskyAt = check.ok ? riskyPorts(check.value) : { laptop: false, computer: false };
  const risky = { laptop: riskyAt.laptop, computer: riskyAt.computer && typed };
  const privileged = built?.warnings.includes('privileged') ?? false;
  const otherHost = built?.warnings.includes('otherHost') ?? false;

  const hostField = (
    <TextField label={t('setup.host')} description={t('setup.host.hint')} placeholder={HOST_EXAMPLE} value={input.host} onChange={(host) => set({ host })} errorMessage={problems.host === 'v4only' ? t('setup.err.v4only') : problems.host ? t('setup.err.host') : undefined} mono />
  );
  const portField = (
    <NumberTextField label={t('setup.port')} description={t('setup.port.hint')} minValue={1} maxValue={65535} value={input.port} onChange={(port) => set({ port })} errorMessage={problems.port ? t('setup.err.port') : undefined} />
  );
  const computerPortField = (
    <NumberTextField
      label={t('setup.computerPort', name)}
      description={expose ? t('setup.computerPort.hint') : t('setup.computerPort.hint.pull', name)}
      minValue={1}
      maxValue={65535}
      value={input.computerPort}
      onChange={(computerPort) => set({ computerPort })}
      errorMessage={problems.computerPort === 'low' ? t('setup.err.low') : problems.computerPort ? t('setup.err.computerPort') : undefined}
    />
  );

  const takenPortsText = taken.ports.join(', ');
  const choice =typed ? null : tooLow ? <p className={WEB ? s.how : s.none}>{t('setup.place.low', name)}</p> : (
        <>
          <b className={s.placeName}>{t('setup.computerPort', name)}</b>
          <SegmentedControl<'same' | 'free'>
            label={t('setup.computerPort', name)}
            value={input.same ? 'same' : 'free'}
            onChange={(v) => (v === 'free' ? free() : set({ same: true }))}
            items={[
              { id: 'same', label: more.length > 0 || !check.ok ? t('setup.place.sameAll') : t('setup.place.same', { port: check.value.port }) },
              { id: 'free', label: t('setup.place.free') },
            ]}
          />
          <p className={s.how}>{t(input.same ? 'setup.place.same.why' : 'setup.place.free.why')}{privileged ? ` ${t('setup.warn.privileged', name)}` : ''}</p>
        </>
      );
  const clash = taken.ports.length > 0 ? (
        <Band
          tone={taking ? 'neutral' : 'warn'} /* noDetails: a port the list shows as used; nothing was sent */
          actions={taking ? <TextButton onPress={() => set({ takeover: false })}>{t('setup.taking.not')}</TextButton> : (
            <>
              {taken.canTake ? <TextButton onPress={() => set({ takeover: true })}>{t('setup.taken.take')}</TextButton> : null}
              {next === null ? null : <TextButton onPress={free}>{t('setup.place.free')}</TextButton>}
            </>
          )}
        >
          {t(taking ? 'setup.taking' : 'setup.taken', { ...name, ports: takenPortsText })}
        </Band>
      ) : null;
  const cliFoot = t(input.kitLogin ? 'setup.cli.footer.login' : 'setup.cli.footer');
  const blocked = at === 'laptop' && !built;

  return (
    <Drawer
      overlayId="tunnels-setup"
      resizeKey="tunnels-setup"
      isOpen={isOpen}
      onOpenChange={(open) => !open && close()}
      title={t('setup.title', name)}
      subtitle={t(WEB ? (expose ? 'setup.introWeb' : 'setup.introWeb.pull') : expose ? 'setup.intro' : 'setup.intro.pull', name)}
      size="md"
      {...(blocked ? { reason: t('setup.fixFirst') } : {})}
      // The last step's one button closes; before it, Close stands beside the way on.
      cancel={at === 'run' ? false : t('setup.close')}
      secondary={at === 'what' ? undefined : <Button variant="ghost" onPress={() => goTo(at === 'run' ? 'laptop' : 'what')}>{t('setup.back')}</Button>}
      primary={
        at === 'run' ? (
          <Button variant={connected ? 'primary' : 'secondary'} chip={false} onPress={close}>{t(connected ? 'setup.done' : 'setup.close')}</Button>
        ) : (
          <Button variant="primary" isDisabled={blocked} {...(blocked ? { disabledReason: t('setup.fixFirst') } : {})} onPress={at === 'laptop' && clashing ? useNext : () => goTo(at === 'what' ? 'laptop' : 'run')}>
            {at === 'laptop' && clashing ? (next === null ? t('setup.place.free') : t('setup.useNext', { port: next })) : t(at === 'what' ? 'setup.go' : 'setup.goRun')}
          </Button>
        )
      }
    >
      <Track label={t('setup.track')} open={at} onOpen={(id) => goTo(id as Step)}>
        <TrackStep id="what" state={at === 'what' ? 'now' : 'done'} name={t('setup.what')} result={t(expose ? 'setup.expose' : 'setup.pull')}>
          <PickTiles<SetupMode>
            // The step above is its visible heading; the group keeps the same name for assistive tech.
            label={t('setup.what')}
            value={input.mode}
            onChange={(mode) => set({ mode })}
            options={[
              { value: 'expose', sign: 'web', label: t('setup.expose'), description: t('setup.expose.hint') },
              { value: 'pull', sign: 'lock', label: t('setup.pull'), description: t('setup.pull.hint', name) },
            ]}
          />
          <Why question={t('setup.twoWays.more')} faq={{ item: byId.twoWays, label: t('setup.twoWays.link') }}>
            {t('setup.what.why', name)}
          </Why>
        </TrackStep>

        <TrackStep id="laptop" state={at === 'laptop' ? 'now' : at === 'run' ? 'done' : 'later'} name={t('setup.where')} result={t(typed ? 'setup.portAt' : 'row.port', { port: [input.port, ...more].join(', '), at: input.computerPort.trim(), ...name })}>
          <Stack gap={4}>
            <div className={s.endpoint}>
              {/* A warning sits under the field it is about, and the field names it. The band stays mounted with nothing to
                  say while the warning does not apply, so the field never remounts under the person's typing. */}
              <Band tone="warn" /* noDetails: a warning about the person's own choice; nothing was sent */ attach={portField} actions={risky.laptop ? <FaqLink item={byId.riskyPorts}>{t('setup.risky.more')}</FaqLink> : null}>
                {risky.laptop ? t('setup.warn.risky') : null}
              </Band>
              {/* In the browser the two ports stand beside each other, and a clash right under them. */}
              {WEB && choice ? <div className={s.choice}>{choice}</div> : null}
            </div>
            {WEB ? clash : null}
            {more.map((port, n) => (
              <div key={n} className={s.more}>
                <NumberTextField label={t('setup.morePort')} minValue={1} maxValue={65535} value={port} onChange={(v) => set({ more: more.map((x, i) => (i === n ? v : x)) })} errorMessage={problems.more?.[n] === 'twice' ? t('setup.err.twice') : problems.more?.[n] ? t('setup.err.port') : undefined} />
                <IconButton icon="x" label={t('setup.moreRemove', { port: port || String(n + 2) })} onPress={() => set({ more: more.filter((_, i) => i !== n) })} />
              </div>
            ))}
            {more.length < 7 ? <div><Button size="sm" variant="ghost" icon="plus" onPress={() => set({ more: [...more, ''] })}>{t('setup.more')}</Button></div> : null}
            {WEB ? null : <Stack gap={2}>{choice}{clash}</Stack>}
            {/* The label says in a few words what is inside, on one line, so no orphan grey line sits beneath it. */}
            <Disclosure
              title={t('setup.advancedTitle', { title: t('setup.advanced'), hint: t('setup.advanced.hint', name) })}
              isExpanded={advancedOpen || advancedBlocks || risky.computer || otherHost}
              onExpandedChange={(open) => setDraft((d) => ({ ...d, advancedOpen: open }))}
            >
              <Stack gap={4}>
                <Band tone={risky.computer ? 'warn' : 'neutral'} /* noDetails: a warning about the person's own choice; nothing was sent */ attach={computerPortField} actions={risky.computer ? <FaqLink item={byId.riskyPorts}>{t('setup.risky.more')}</FaqLink> : null}>
                  {risky.computer || (privileged && typed) ? [risky.computer ? t('setup.warn.risky') : null, privileged ? t('setup.warn.privileged', name) : null].filter(Boolean).join(' ') : null}
                </Band>
                <Band tone="warn" /* noDetails: a warning about the person's own choice; nothing was sent */ attach={hostField}>
                  {otherHost ? (expose ? t('setup.warn.otherHost') : t('setup.warn.otherHost.pull', name)) : null}
                </Band>
                {expose && (typed || input.same) ? (
                  <Checkbox label={t('setup.takeover')} description={t('setup.takeover.hint')} isSelected={!!input.takeover} onChange={(takeover) => set({ takeover })} />
                ) : null}
                <Checkbox label={t('setup.login', name)} description={t('setup.login.hint', name)} isSelected={input.kitLogin} onChange={(kitLogin) => set({ kitLogin })} />
                {input.kitLogin && (
                  <TextField label={t('setup.user')} value={input.kitUser} onChange={(kitUser) => set({ kitUser })} errorMessage={problems.kitUser ? t(kitUserErrorKey(problems.kitUser)) : undefined} />
                )}
              </Stack>
            </Disclosure>
          </Stack>
        </TrackStep>

        <TrackStep id="run" state={at === 'run' ? 'now' : 'later'} name={t('setup.run')} why={built ? t(tool === 'sdk' ? 'setup.run.why.sdk' : 'setup.run.why') : undefined}>
          {built ? (
            <Stack gap={4}>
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
                {tool === 'sdk' ? (
                  <CodeBlock lang="ts" maxHeight="md" label={t('setup.step.program')} code={shown(built.sdk)} fullText={built.sdk} footer={t('setup.sdk.footer')} />
                ) : built.cliMore.length === 0 ? (
                  <CodeBlock prompt lang="shell" wrap label={t('setup.step.open')} code={shown(built.cli)} fullText={built.cli} footer={cliFoot} />
                ) : (
                  // A block each and no "Copy all": every command keeps its terminal busy, so two pasted into one would open only the first.
                  <Stack gap={2}>
                    <CodeBlock prompt lang="shell" wrap header={t('setup.step.open')} copyLabel={t('setup.copyFor', { port: input.port.trim() })} code={shown(built.cli)} fullText={built.cli} />
                    {built.cliMore.map((m, n) => {
                      const caption = t('setup.step.openMore', { port: m.port });
                      return <CodeBlock key={m.port} prompt lang="shell" wrap header={caption} copyLabel={t('setup.copyFor', { port: m.port })}code={shown(m.cli)} fullText={m.cli} {...(n === built.cliMore.length - 1 ? { footer: cliFoot } : {})} />;
                    })}
                  </Stack>
                )}
              </Stack>
              {/* The outcome, in one line that turns by itself, and where the tunnel answers. */}
              <div className={s.outcome}>
                <span role="status"><State tone={connected ? 'on' : 'wait'} word={connected ? t('setup.connected') : came.length > 0 ? t('setup.connected.some', { count: came.length, total: asked }) : t('setup.waiting')} /></span>
                {shownAt ?? <p className={s.how}>{t(expose ? 'setup.address.later' : 'setup.inside.later')}</p>}
                {expose ? <p className={s.how}>{who}</p> : null}
                {expose && connected && (access || keys) ? <InlineActions label={t('access.who')} actions={accessActions(t, access, keys)} /> : null}
              </div>
              <div>
                <Disclosure title={tool === 'sdk' ? t('setup.first.sdk') : t('setup.first', { os: t(`setup.os.${os}`) })}>
                  {tool === 'sdk' ? (
                    <CodeBlock prompt lang="shell" label={t('setup.step.install')} code={SDK_INSTALL} />
                  ) : (
                    <Stack gap={2}>
                      <CodeBlock
                        prompt
                        lang="shell"
                        lines={[
                          { caption: t('setup.step.install'), code: platformText(INSTALL[os], hosts) },
                          { caption: t('setup.step.signIn'), code: cliCommand('login', hosts) },
                        ]}
                      />
                      <div><TextButton onPress={() => setOs(os === 'windows' ? 'mac' : 'windows')}>{t(os === 'windows' ? 'setup.os.toUnix' : 'setup.os.toWindows')}</TextButton></div>
                    </Stack>
                  )}
                </Disclosure>
                <Why question={t('setup.fails')} faq={{ item: byId.fails, label: t('setup.fails.more') }}>
                  {t('setup.fails.why', name)}
                </Why>
              </div>
            </Stack>
          ) : null}
        </TrackStep>
      </Track>
    </Drawer>
  );
}
