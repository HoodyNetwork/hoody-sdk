// "Use from your PC" on the web: a drawing of the way the files go, four ways as tiles, and one card for the chosen one. The card
// shows one step at a time, each a command with one copy press; a finished step folds with a tick. The PC's system is found by
// itself, and only what that system needs is said. Everything rarer (other installs, more commands, the address, SSH) is folded
// under the card. The commands are PcPanel's own (pc/lines.ts); the network drive's steps are Mount.tsx's.
import { hostEnv, maskAddress } from '@core';
import { AddressText, Button, CodeBlock, ComputerLink, CopyButton, Disclosure, Facts, Icon, QrButton, RowNote, Stack, cliCommand, currentPlatformHosts, systemOfAgent, useCopy, useStrings, webAddress } from '@kit';
import { useState, type ReactNode } from 'react';
import { Button as AriaButton } from 'react-aria-components';
import { CopyStatus } from '../../../kit/data/Ids';
import { Area } from '../../../kit/look';
import { PickTiles, PlainPick } from '../../../kit/pick';
import type { PixelSignName } from '../../../kit/PixelSign';
import type { FilesComputer } from '../data';
import { Flow } from '../flow/Flow';
import { MountSteps } from '../Mount';
import { CLI_INSTALL, NPX, SDK_IMPORT, SDK_INSTALL, WAYS, mountLinesOf, sdkOf, shareLinesOf, type Way } from './lines';
import guideStrings from './guide.strings.en.json';
import s from './guide.module.css';
import strings from './pc.strings.en.json';

type System = 'mac' | 'windows' | 'linux';
const SYSTEMS: readonly System[] = ['mac', 'windows', 'linux'];
/** A network drive opens on a phone too; the commands of the other ways don't. */
type Device = System | 'phone';
const DEVICES: readonly Device[] = [...SYSTEMS, 'phone'];
const WAY_SIGN: Record<Way, PixelSignName> = { folder: 'folder', drive: 'drive', share: 'laptop', code: 'terminal' };

/** The reader's own device. */
function ownDevice(): Device {
  const env = hostEnv();
  const facts = env.browserPage === true ? env.alertHost?.facts() : undefined;
  return systemOfAgent(facts ? { userAgent: facts.ua, maxTouchPoints: facts.touch } : undefined);
}

interface PcCommand { code: string; copy?: string }
/** `body` stands over the command: what else is needed is read before the command is copied. */
interface Step { id: string; title: string; body?: ReactNode; line?: PcCommand; footer?: string | undefined }

/** A step's command with its one press. `onCopied` runs once the clipboard has it, never after a failed copy. */
function Command({ title, line, footer, onCopied, onRuns }: { title: string; line: PcCommand; footer?: string | undefined; onCopied?: (() => void) | undefined; /** The last step: it runs, says the person. */ onRuns?: (() => void) | undefined }) {
  const t = useStrings(guideStrings);
  const [state, copy] = useCopy();
  return (
    <>
      <CodeBlock lang="shell" label={title} code={line.code} noCopy {...(footer ? { footer } : {})} />
      <div className={s.press}>
        <Button chip={false} icon={state === 'copied' ? 'check' : 'copy'} onPress={() => copy(line.copy ?? line.code, onCopied)}>{t(state === 'failed' ? 'copy.failed' : 'copy')}</Button>
        {onRuns ? <Button variant="ghost" onPress={onRuns}>{t('finish')}</Button> : null}
        <CopyStatus state={state} />
      </div>
    </>
  );
}

/** One step open at a time; the ones before it are done. `at` past the last one: all of them are. */
function Steps({ steps, done, at, setAt }: { steps: readonly Step[]; done: ReactNode; at: number; setAt: (n: number) => void }) {
  const t = useStrings(guideStrings);
  // The step whose copied command opened the one after it.
  const [copied, setCopied] = useState<number | null>(null);
  return (
    <>
      <ol className={s.steps}>
        {steps.map((step, i) => {
          const state = i < at ? 'done' : i === at ? 'now' : 'next';
          return (
            <li key={step.id} className={s.step} data-state={state}>
              <AriaButton className={s.stepHead} aria-expanded={state === 'now'} onPress={() => setAt(i)}>
                <span className={s.mark}>{state === 'done' ? <Icon name="check" size="sm" /> : i + 1}</span>
                <span className={s.stepTitle}>{step.title}</span>
                {state === 'now' ? null : <Icon name="chevron-down" />}
              </AriaButton>
              {state === 'now' ? (
                <div className={s.stepBody}>
                  {copied === i - 1 ? <p className={s.also} role="status">{t('copied')}</p> : null}
                  {step.body}
                  {step.line ? <Command title={step.title} line={step.line} footer={step.footer} onCopied={i + 1 < steps.length ? () => { setCopied(i); setAt(i + 1); } : undefined} onRuns={i + 1 < steps.length ? undefined : () => setAt(i + 1)} />
                    : i + 1 < steps.length ? null : <div><Button onPress={() => setAt(i + 1)}>{t('finish')}</Button></div>}
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      {at >= steps.length ? <div className={s.done} role="status">{done}</div> : null}
    </>
  );
}

const Shell = ({ label, line, footer }: { label: string; line: { code: string; copy?: string }; footer?: string | undefined }) => (
  <CodeBlock lang="shell" label={label} copyLabel={label} code={line.code} {...(line.copy ? { fullText: line.copy } : {})} {...(footer ? { footer } : {})} />
);

/** `step`: how many steps are done, as the address keeps it (a reload goes on where the person was). */
export function PcGuide({ c, path, canChange, address, way, onWay, step, onStep }: { c: FilesComputer; path: string; canChange: boolean; address: string; way: Way; onWay: (w: Way) => void; step: number; onStep: (n: number) => void }) {
  const t = useStrings(guideStrings);
  const tp = useStrings(strings);
  const [device, setDevice] = useState<Device>(ownDevice);
  // A phone has no terminal: beside the drive it reads the commands of a Mac.
  const system: System = device === 'phone' ? 'mac' : device;
  // The CLI gives a computer a folder from macOS and Linux only: on Windows no command of it is offered.
  const notHere = way === 'share' && system === 'windows';
  const name = c.name;
  const mount = mountLinesOf(tp, c, path, canChange, address);
  const share = shareLinesOf(tp, c, canChange);
  const signIn = cliCommand('login --web', currentPlatformHosts());
  const pc = { sign: 'laptop' as const, name: t('yourPc') };
  const computer = { sign: 'computer' as const, name };
  const fuse = way !== 'share';

  const install: Step = {
    id: 'install', title: t('step.install'),
    body: <p className={s.also}>{t(fuse ? `also.${system}` : 'also.share')}</p>,
    line: { code: system === 'windows' ? CLI_INSTALL.windows : CLI_INSTALL.unix },
  };
  const login: Step = { id: 'login', title: t('step.login'), line: { code: signIn } };
  const rules = c.rules === 'open' ? null : <RowNote>{tp(c.rules === 'set' ? 'mount.rules' : 'mount.rulesUnknown', { name })}</RowNote>;
  const steps: readonly Step[] = way === 'folder' ? [
    install, login,
    {
      id: 'mount', title: t('step.mount'),
      body: <>{canChange ? null : <RowNote>{tp('mount.signIn')}</RowNote>}{rules}</>,
      line: mount.first, footer: mount.quoted && system === 'windows' ? tp('shell.quote') : undefined,
    },
  ] : way === 'share' ? [
    install, login,
    {
      id: 'share', title: t('step.share', { name }),
      body: <>{canChange ? null : <RowNote>{tp('share.signIn', { name })}</RowNote>}<p className={s.also}>{t('share.own')} {tp('share.deletes')}</p></>,
      line: share.first,
    },
  ] : [
    { id: 'sdk', title: tp('sdk.install'), body: <p className={s.also}>{t(`also.${system}`)}</p>, line: { code: SDK_INSTALL.npm } },
    {
      id: 'code', title: t('step.code'),
      body: address ? <CodeBlock label={tp('sdk.label')} lang="ts" lines={[{ code: SDK_IMPORT, copyLabel: tp('sdk.copyImport') }, { code: sdkOf(maskAddress(address)), copy: sdkOf(address), copyLabel: tp('sdk.copyCall') }]} /> : <RowNote>{tp('sdk.noAddress', { name })}</RowNote>,
    },
  ];
  const done = way === 'folder' ? (
    <><h3 className={s.doneTitle}>{t('done.folder', { name })}</h3><code className={s.where}>{mount.dir}</code><p className={s.also}>{t(canChange ? 'done.folder.stop' : 'done.folder.read')}</p><Shell label={t('stop')} line={mount.stop} /></>
  ) : way === 'share' ? (
    <><h3 className={s.doneTitle}>{t('done.share', { name })}</h3><code className={s.where}>/hoody/mounts/permanent/site</code><p className={s.also}>{t('done.share.stop')}</p><Shell label={t('stop')} line={share.stop} /></>
  ) : <><h3 className={s.doneTitle}>{t('done.code', { name })}</h3><code className={s.where}>./hoody</code></>;

  const more = way === 'folder' ? [mount.second, ...mount.more] : way === 'share' ? [share.second, share.list] : [{ caption: tp('sdk.m.bun'), code: SDK_INSTALL.bun }];
  const web = webAddress(address);
  // The person's own agent on the PC does it from these lines: one of ours runs on the Hoody computer and can't.
  const cli = [system === 'windows' ? CLI_INSTALL.windows : CLI_INSTALL.unix, t(fuse ? `also.${system}` : 'also.share'), signIn];
  const last = way === 'folder' ? mount.first : share.first;
  const forAgent = [
    `${t('agent.text')} ${t(`tile.${way}`, { name })} (${t(`system.${system}`)})`,
    ...(way === 'code' ? [SDK_INSTALL.npm, t(`also.${system}`), SDK_IMPORT, ...(address ? [sdkOf(address)] : [])] : [...cli, last.copy ?? last.code]),
  ].join('\n');
  return (
    <div className={s.guide}>
      <Flow
        className={s.flow}
        from={way === 'share' ? pc : computer}
        what={{ sign: way === 'drive' ? 'drive' : way === 'code' ? 'terminal' : 'folder', name: t(`what.${way}`) }}
        to={way === 'share' ? computer : pc}
      />
      <PickTiles<Way>
        label={tp('way.title')}
        value={way}
        onChange={onWay}
        options={WAYS.map((w) => ({ value: w, sign: WAY_SIGN[w], label: t(`tile.${w}`, { name }), description: t(`tile.${w}.line`, { name }) }))}
      />
      <Area
        title={notHere ? t('share.notHere') : t(`card.${way}`, { name })}
        tools={(
          <div className={s.tools}>
            {way === 'drive' || notHere ? null : <CopyButton text={forAgent} label={t('agent')} withLabel />}
            <div className={s.system}><PlainPick<Device> label={t('system')} options={(way === 'drive' ? DEVICES : SYSTEMS).map((x) => ({ value: x, label: t(`system.${x}`) }))} value={way === 'drive' ? device : system} onChange={(x) => { setDevice(x); onStep(0); }} /></div>
          </div>
        )}
      >
        {way === 'drive' ? (address ? <MountSteps url={address} system={device} /> : <RowNote>{tp('nocli.noAddress', { name })}</RowNote>)
          : notHere ?<p className={s.also}>{t('share.windows')}</p>
          : <Steps steps={steps} done={done} at={Math.min(step, steps.length)} setAt={onStep} />}
      </Area>
      <div className={s.rare}>
        {way === 'drive' || notHere ? null : (
          <Disclosure title={t('more')}>
            <Stack gap={2}>
              {way === 'code' ? null : (
                <CodeBlock
                  lang="shell"
                  label={t('more.install')}
                  lines={[{ caption: t('more.npm'), code: CLI_INSTALL.npm }, { caption: t('more.npx'), code: signIn.replace(/^hoody /, `${NPX} `) }]}
                  footer={tp('need.m.npx.note')}
                />
              )}
              <CodeBlock lang="shell" label={t('more.commands')} lines={more} {...(way === 'folder' ? { footer: tp('mount.forceNote') } : {})} />
            </Stack>
          </Disclosure>
        )}
        <Disclosure title={t('ssh')}><p className={s.also}>{tp('notOffered')}</p></Disclosure>
        <Disclosure title={t('about', { name })}>
          <Facts
            layout="grid"
            columns={2}
            label={t('about', { name })}
            items={[
              { label: tp('atGlance.computer'), value: <span className={s.pair}><ComputerLink name={name} id={c.id} /><CopyButton text={c.id} label={tp('atGlance.copyId')} /></span> },
              { label: tp('atGlance.rules'), value: tp(c.rules === 'set' ? 'atGlance.rules.set' : c.rules === 'open' ? 'atGlance.rules.open' : 'atGlance.rules.unknown') },
              { label: tp('atGlance.session'), value: tp(canChange ? 'atGlance.session.change' : 'atGlance.session.read') },
              { label: t('kit'), value: tp('need.kit') },
              { label: tp('atGlance.address'), value: address ? (
                <span className={s.pair}><AddressText url={address} open name={tp('atGlance.address')} /><CopyButton text={address} label={tp('atGlance.copyAddress')} /><QrButton url={web || undefined} name={tp('atGlance.address')} size="sm" resetKey={address} /></span>
              ) : tp('atGlance.noAddress') },
            ]}
          />
        </Disclosure>
      </div>
    </div>
  );
}
