// "Run a program", Docker image: which image, on which computer, for how long, the one variable an image cannot start without,
// and the folds that say their present answer: ports, data, variables, more. Everything else a `docker run` line can have
// stands in one free field, and the last fold shows the line that will run. State and send: useDocker.ts.
import { Band, Button, CodeBlock, ExtLink, RowNote, SecretInput, Stack, TextField, WindowColumn, WindowColumns, askOn, hubLocale, useAskDock, useShellData, useStrings, type StringKey } from '@kit';
import type { Target } from '@core';
import { LabelAction } from '@kit/forms/LabelAction';
import { useState, type ReactNode } from 'react';
import { PickTiles } from '../../../../kit/pick';
import { StartField, StartFold, StartFolds, StartForm, StartLabel, StartTwo } from '../../../../kit/start';
import type { RunParts } from '../../../apps/links';
import { EnvFields, HeldAdd } from '../../sandbox/AddFields';
import { commandOf, isRunLine, isUdp, neededVar, stopSecs, type Part } from './docker.pure';
import { FoldersPart, MorePart, PortsPart, useSay } from './DockerParts';
import type { Docker, How } from './useDocker';
import strings from './strings.en.json';

type Key = StringKey<typeof strings>;
const FIRST = ['postgres', 'redis', 'nginx', 'mysql'];
const DOCS_DOCKER = 'https://docs.hoody.com/reference/computers/images/#docker';
/** So many characters at once are a paste, not typing. */
const PASTED = 8;
/** Less room than this is said before a download. */
const LITTLE = 2e9;

/** A password nobody has seen before: 24 letters and digits. */
function madeUp(): string {
  const from = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const fair = 256 - (256 % from.length);
  let out = '';
  while (out.length < 24) for (const n of crypto.getRandomValues(new Uint8Array(32))) if (n < fair && out.length < 24) out += from[n % from.length];
  return out;
}

export interface DockerFormProps {
  docker: Docker;
  target: Target | null;
  /** Closes the window; what is typed stays for when it opens again. */
  leave: () => void;
  parts: Pick<RunParts, 'RunNote' | 'RunTiles'>;
  /** null: a program that is there already is edited: its computer and how long it runs are not asked. */
  computerField: ReactNode;
  computer: string;
  /** Images already on the computer that fit what is typed, from the launcher's search. */
  found: (image: string, onPick: (image: string) => void) => ReactNode;
  /** The rest of the form for an image opened in a terminal: the launcher's. */
  terminal: (image: string) => ReactNode;
}

export function DockerForm({ docker, target, leave, parts, computerField, computer, found, terminal }: DockerFormProps) {
  const t = useStrings(strings);
  const { add, d, whole, how, change, problems, tried, read, off, open, lost, old, who, stored } = docker;
  const { say, field } = useSay(docker, computer);
  const { RunNote, RunTiles } = parts;
  const ask = useAskDock();
  const { setComputer } = useShellData();
  // The words land in the agent's box on that computer; the person sends them.
  const install = () => {
    leave();
    ask.open({ text: t(`noDocker.${off ?? 'none'}.ask`), source: t('noDocker.from'), ...(target ? { computer: target.container.id } : {}) });
  };
  const { busy } = add;
  const [unread, setUnread] = useState(false);
  const image = d.image.trim();
  const line = isRunLine(d.image);
  const need = neededVar(image, docker.vars, d.extra);
  const row = need ? docker.vars.find((v) => v.name === need.name) : undefined;
  // One that stands in for it is set (POSTGRES_HOST_AUTH_METHOD): the password is not asked for.
  const asks = need && read.state !== 'missing' && (!need.set || row) ? need : null;
  const typedValue = add.env.find((r) => r.key === need?.name)?.value ?? '';
  const has = !!need && !!stored?.includes(need.name);
  // Its data exists already: the image reads the password only the first time, when it makes them.
  const aboutNeed = has ? t(typedValue && whole.folders.length ? 'need.first' : 'need.kept')
    : old[0] ? t('need.old', { volume: old[0] }) : t('need.d', { image, computer });

  const type = (v: string) => {
    setUnread(false);
    // A line is taken as it is pasted; one typed by hand waits for its button.
    if (isRunLine(v) && v.length > d.image.length + PASTED && docker.paste(v)) return;
    change({ image: v });
  };
  const about = line || !image ? null
    : read.state === 'reading' ? t('read.reading', { image })
    : read.state === 'found' ? t(read.here ? 'read.here' : 'read.hub', { computer })
    : read.state === 'closed' || read.state === 'unread' ? t(`read.${read.state}`, { image, computer }) : null;
  // Said, never a reason not to start: nobody knows an image's size before it is there.
  const free = docker.here?.free ?? null;
  const little = image && !line && free !== null && free < LITTLE && (read.state === 'found' ? !read.here : read.state === 'closed' || read.state === 'unread')
    ? new Intl.NumberFormat(hubLocale(), { style: 'unit', unit: 'gigabyte', maximumFractionDigits: 1 }).format(free / 1e9) : null;
  const wrong = unread ? t('paste.bad') : line ? undefined : field('image') ?? (read.state === 'missing' ? t('read.missing', { image }) : undefined);
  const fold = (part: Part | 'line') => ({ isOpen: !!open[part], onOpenChange: (o: boolean) => docker.setOpen((was) => ({ ...was, [part]: o })) });

  const ports = whole.ports.filter((p) => p.host.trim());
  const [port] = ports;
  const waits = read.state === 'reading';
  const portsSay = who === 'host' ? t('ports.own') : who === 'own' || (who === 'none' && ports.length) ? t('ports.none')
    : waits && !d.ports ? undefined
    : who === 'extra' && !ports.length ? t('ports.extra')
    : ports.length > 1 ? t('ports.some', { n: ports.length })
    : port ? t(port.reach === 'here' ? 'ports.here' : isUdp(port) ? 'ports.udp' : 'ports.open', { port: port.host.trim(), computer })
    : docker.imagePorts.length > 1 && !d.ports ? t('ports.many', { n: docker.imagePorts.length }) : t('ports.none');
  const folders = whole.folders.filter((v) => v.inside.trim());
  const foldersSay = waits && !d.folders ? undefined : folders.some((v) => !v.from.trim()) ? t('folders.choose')
    : old.length ? t('folders.old')
    : folders.length > 1 ? t('folders.some', { n: folders.length })
    : folders[0] ? t('folders.kept', { inside: folders[0].inside.trim() }) : t(lost.length ? 'folders.gone' : image ? 'folders.none' : 'vars.none');
  const moreSay = [d.args.trim(), d.memory.trim(), d.cpus.trim() && `${d.cpus.trim()} CPU`, d.network.trim(), d.extra.trim()].filter(Boolean).join(' · ') || whole.name || undefined;
  const envOwn = tried ? problems.filter((p) => p.code === 'envOwn') : [];

  const first = (
      <>
        <StartField>
          <TextField label={t('which')} mono placeholder={t('which.ph')} value={d.image} onChange={type} isDisabled={busy} errorMessage={wrong} />
          {line ? <div><Button size="sm" onPress={() => setUnread(!docker.paste(d.image))} isDisabled={busy}>{t('paste.go')}</Button></div> : null}
          {image ? null : <RunTiles label={t('which.tiles')} items={FIRST.map((x) => ({ id: x, name: x, mono: true }))} onPick={type} isDisabled={busy} />}
          {about ? <RunNote>{about}</RunNote> : null}
          {little ? <RunNote>{t('read.little', { size: little, computer })}</RunNote> : null}
          {image && !line && !off ? found(d.image, type) : null}
        </StartField>
        {docker.notes.length ? (
          <Band tone="neutral" onDismiss={docker.dropNotes} /* noDetails: what the Hub read in the pasted line; nothing was sent */>
            <Stack gap={1}>
              <b>{t('paste.done')}</b>
              {docker.notes.map((n) => <span key={`${n.code} ${n.what}`}>{t(`paste.${n.code}` as Key, { what: n.what })}</span>)}
            </Stack>
          </Band>
        ) : null}
        {stored ? null : <StartTwo>{computerField}</StartTwo>}
        {stored ? null : <StartField>
          <StartLabel>{t('how')}</StartLabel>
          <PickTiles<How>
            label={t('how')} value={how} onChange={docker.setHow} isDisabled={busy}
            options={[
              { value: 'keep', label: t('how.keep'), description: t(add.typed.boot ? 'how.keep.d' : 'how.keep.saved') },
              { value: 'once', label: t('how.once'), description: t('how.once.d') },
              { value: 'terminal', label: t('how.terminal'), description: t('how.terminal.d') },
            ]}
          />
        </StartField>}
      </>
  );
  const rest = how === 'terminal' ? terminal(d.image) : (
          <>
            {asks ? (
              <SecretInput
                label={t('need', { name: asks.name })} value={typedValue}onChange={(v) => docker.setVar(asks.name, v)} isDisabled={busy}
                labelAction={<LabelAction onPress={() => docker.setVar(asks.name, madeUp())} isDisabled={busy}>{t('need.make')}</LabelAction>}
                {...(tried && !asks.set ? { errorMessage: t('need.missing', { image }) } : { description: aboutNeed })}
              />
            ) : null}
            {docker.exposed.length ? (
              <Band tone="warn" actions={<Button size="sm" wrap onPress={docker.closeExposed}>{t('ports.close', { computer: computer || t('computer.this') })}</Button>} /* noDetails: read from the form's own ports; nothing was sent */>
                {t('ports.risky', { count: docker.exposed.length, ports: docker.exposed.map((p) => p.host.trim()).join(', ') })}
              </Band>
            ) : null}
            {lost.length ? (
              <Band tone="warn" actions={<Button size="sm" onPress={docker.keepData}>{t('folders.keep')}</Button>} /* noDetails: from the image's own settings; nothing was sent */>
                {t('folders.lost')}
              </Band>
            ) : null}
            <StartFolds>
              <StartFold sign="plug" title={t('ports')} answer={portsSay} {...fold('ports')}><PortsPart docker={docker} computer={computer} parts={parts} /></StartFold>
              <StartFold sign="disk" title={t('folders')} answer={foldersSay} {...fold('folders')}><FoldersPart docker={docker} computer={computer} target={target} /></StartFold>
              <StartFold sign="key" title={t('vars')} answer={asks && !asks.set ? t('vars.missing', { name: asks.name }) : add.env.length ? t('vars.set', { count: add.env.length }) : t('vars.none')} {...fold('vars')}>
                {stored?.length ? <RowNote>{t('vars.kept')}</RowNote> : null}
                <EnvFields add={add} labelHidden />
                {envOwn.length ? (
                  <Band tone="danger" /* noDetails: the Hub's own checks of the rows; nothing was sent */>
                    <Stack gap={1}>{envOwn.map((p) => <span key={p.what}>{say(p)}</span>)}</Stack>
                  </Band>
                ) : null}
              </StartFold>
              <StartFold sign="list" title={t('more')} answer={moreSay} {...fold('more')}><MorePart docker={docker} computer={computer} /></StartFold>
              {image && !line ? (
                <StartFold sign="terminal" title={t('line')} {...fold('line')}>
                  <CodeBlock code={commandOf(whole, add.env.map((r) => r.key))} lang="bash" wrap label={t('line')} />
                  <RowNote>{t('line.stop', { name: whole.name, secs: stopSecs(how === 'keep' ? d.stop : '') })}</RowNote>
                  {add.env.length ? <RowNote>{t('line.d')}</RowNote> : null}
                </StartFold>
              ) : null}
            </StartFolds>
          </>
  );
  return (
    <div ref={add.formRef} data-np-form>
      <StartForm>
        {stored ? null : <HeldAdd add={add} overlayId="run-image-dismiss" />}
        {off ? (
          <Band
            tone="warn"
            actions={(
              <>
                {askOn() ? <Button size="sm" onPress={install}>{t(`noDocker.${off}.agent`)}</Button> : null}
                <Button size="sm" variant="ghost" onPress={docker.again}>{t('noDocker.again')}</Button>
              </>
            )} /* noDetails: the computer's own answer to whether its docker program is there and answers */
          >
            <Stack gap={1}>
              <b>{t(`noDocker.${off}`, { computer })}</b>
              <span>{t(`noDocker.${off}.d`)}{off === 'none' ? <> <ExtLink url={DOCS_DOCKER}>{t('noDocker.how')}</ExtLink></> : null}</span>
            </Stack>
          </Band>
        ) : null}
        {off && !stored && setComputer && docker.others.length ? (
          <StartField>
            <StartLabel>{t('noDocker.others')}</StartLabel>
            <RunTiles label={t('noDocker.others')} items={docker.others.map((c) => ({ id: c.id, name: c.name }))} onPick={(id) => setComputer(id)} isDisabled={busy} />
          </StartField>
        ) : null}
        {/* The settings of a program that is there already are few enough for one column. */}
        {stored ? <>{first}{rest}</> : <WindowColumns><WindowColumn>{first}</WindowColumn><WindowColumn>{rest}</WindowColumn></WindowColumns>}
      </StartForm>
    </div>
  );
}
