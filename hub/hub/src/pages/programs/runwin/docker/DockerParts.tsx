// What stands in the Docker form's folds: its ports, its data, and the options few images need.
import { IconButton, NumberTextField, RowNote, SegmentedControl, Stack, Switch, TextField, Button, useGo, usePageLink, useStrings, type StringKey } from '@kit';
import { useCurrentComputer, type Target } from '@core';
import { LabelAction } from '@kit/forms/LabelAction';
import { FolderPick, PickField, PlainPick } from '../../../../kit/pick';
import { StartLine, StartLines, StartTwo } from '../../../../kit/start';
import type { RunParts } from '../../../apps/links';
import { chooserAbs, chooserDir, useFileChooserHost } from '../../../files/links';
import { links as computersLinks, useLinkWho } from '../../../computers/links';
import { useComputer } from '../../data';
import type { Policy } from '../../sandbox/addform';
import { PRIVATE_IP, STOP_SECS, freePort, ignoresPorts, isUdp, portRow, type DockerForm, type FolderRow, type Part, type PortRow, type Problem, type Reach } from './docker.pure';
import type { Docker } from './useDocker';
import strings from './strings.en.json';

type Key = StringKey<typeof strings>;

/** What the last press found, in words. Nothing is marked before the first press. */
export function useSay(docker: Docker, computer: string) {
  const t = useStrings(strings);
  const say = (p: Problem): string => t(`err.${p.code}` as Key, { what: p.what ?? '', computer });
  const first = (is: (p: Problem) => boolean): Problem | undefined => (docker.tried ? docker.problems.find(is) : undefined);
  return {
    say,
    row: (part: Part, id: number) => { const p = first((x) => x.part === part && x.row === id); return p && { code: p.code, text: say(p) }; },
    field: (name: keyof DockerForm) => { const p = first((x) => x.field === name); return p && say(p); },
  };
}

interface PartProps { docker: Docker; computer: string }

const nextId = (rows: readonly { id: number }[]): number => Math.max(0, ...rows.map((r) => r.id)) + 1;

export function PortsPart({ docker, computer, parts }: PartProps & { parts: Pick<RunParts, 'RunTiles'> }) {
  const t = useStrings(strings);
  const { row } = useSay(docker, computer);
  const go = useGo();
  const canGo = usePageLink('computers')?.kind === 'hub';
  const { data } = useComputer();
  const open = useLinkWho(useCurrentComputer()?.container.id, null, docker.who === 'open' || docker.who === 'extra' || docker.who === 'host');
  const { whole, change, listening, imagePorts } = docker;
  const { busy } = docker.add;
  const rows = whole.ports;
  const used = rows.map((r) => r.host);
  const edit = (id: number, p: Partial<PortRow>) => change({ ports: rows.map((r) => (r.id === id ? { ...r, ...p } : r)) });
  const left = imagePorts.filter((p) => !rows.some((r) => r.inside === p));
  const ignored = ignoresPorts(whole);
  const here = ignored ? [] : rows.filter((r) => r.reach === 'here' && r.host.trim());
  return (
    <StartLines>
      {ignored && rows.length ? <RowNote>{t('ports.ignored')}</RowNote> : null}
      {rows.map((r, i) => {
        const bad = row('ports', r.id);
        return (
          <StartLine key={r.id} wide end={<IconButton icon="trash" size="sm" variant="ghost" label={t('ports.remove', { n: i + 1 })} isDisabled={busy} onPress={() => change({ ports: rows.filter((x) => x.id !== r.id) })} />}>
            <NumberTextField label={t('ports.host')} minValue={1} maxValue={65535} value={r.host} onChange={(host) => edit(r.id, { host })} isDisabled={busy} errorMessage={bad?.text} />
            <TextField label={t('ports.inside')} mono value={r.inside} onChange={(inside) => edit(r.id, { inside })} isDisabled={busy} isInvalid={bad?.code === 'port'} />
            <PickField label={t('ports.reach')}>
              {(f) => <PlainPick<Reach> {...f} value={r.reach} onChange={(reach) => edit(r.id, { reach })} isDisabled={busy} options={(['here', 'open'] as const).map((v) => ({ value: v, label: t(v === 'open' && isUdp(r) ? 'ports.reach.udp' : `ports.reach.${v}`, { computer: computer || t('computer.this') }) }))} />}
            </PickField>
          </StartLine>
        );
      })}
      {left.length ? (
        <Stack gap={2}>
          <RowNote>{t('ports.uses')}</RowNote>
          <parts.RunTiles label={t('ports.uses')} items={left.map((p) => ({ id: p, name: p, mono: true }))} onPick={(p) => change({ ports: [...rows, portRow(nextId(rows), p, listening, used)] })} isDisabled={busy} />
        </Stack>
      ) : null}
      <div><Button size="sm" icon="plus" isDisabled={busy} onPress={() => change({ ports: [...rows, { id: nextId(rows), host: rows.length ? '' : freePort('8080', 'open', listening), inside: '', reach: 'open' }] })}>{t('ports.add')}</Button></div>
      {here.length ? <RowNote>{t('ports.at', { computer, at: here.map((r) => `${PRIVATE_IP}:${r.host.trim()}`).join(', ') })}</RowNote> : null}
      {docker.who === 'open' || docker.who === 'extra' || docker.who === 'host' ? (
        <Stack gap={1}>
          <RowNote>{open}</RowNote>
          {canGo && data?.handle ? <div><LabelAction onPress={() => go(computersLinks.permissions(data.handle))} isDisabled={busy}>{t('ports.access', { computer })}</LabelAction></div> : null}
        </Stack>
      ) : null}
    </StartLines>
  );
}

export function FoldersPart({ docker, computer, target }: PartProps & { target: Target | null }) {
  const t = useStrings(strings);
  const { row } = useSay(docker, computer);
  const host = useFileChooserHost();
  const { whole, change } = docker;
  const { busy } = docker.add;
  const rows = whole.folders;
  const edit = (id: number, p: Partial<FolderRow>) => change({ folders: rows.map((r) => (r.id === id ? { ...r, ...p } : r)) });
  return (
    <StartLines>
      <RowNote>{docker.old.length ? t('folders.old.d', { volumes: docker.old.join(', ') }) : t(rows.length ? 'folders.same' : 'folders.lost')}</RowNote>
      {rows.map((r, i) => {
        const bad = row('folders', r.id);
        const inside = bad?.code === 'folderInside' || bad?.code === 'folderTwice';
        const from = bad && !inside ? { errorMessage: bad.text } : {};
        return (
          <Stack key={r.id} gap={2}>
            <StartLine end={<IconButton icon="trash" size="sm" variant="ghost" label={t('folders.remove', { n: i + 1 })} isDisabled={busy} onPress={() => change({ folders: rows.filter((x) => x.id !== r.id) })} />}>
              {r.kind === 'volume' ? (
                <TextField label={t('folders.volume')} mono value={r.from} onChange={(v) => edit(r.id, { from: v })} isDisabled={busy} {...from} />
              ) : (
                <PickField label={t('folders.folder', { computer })} {...from}>
                  {(f) => (
                    <FolderPick {...f} reads={host.reads} computer={target?.container.id ?? null} computerName={computer} home="home/user/" value={r.from ? chooserDir(r.from) : undefined}
                      refuse={(path) => (path === '' || path.includes(':') ? t('err.folder') : null)} onChange={(path) => edit(r.id, { from: chooserAbs(path) })} isDisabled={busy || !target} />
                  )}
                </PickField>
              )}
              <TextField label={t('folders.inside')} mono placeholder="/data" value={r.inside} onChange={(v) => edit(r.id, { inside: v })} isDisabled={busy} {...(inside ? { errorMessage: bad.text } : {})} />
            </StartLine>
            <Stack gap={2}>
              <div>
                <LabelAction isDisabled={busy} onPress={() => edit(r.id, r.kind === 'volume' ? { kind: 'folder', from: '' } : { kind: 'volume', from: `${whole.name || 'image'}-data${i ? `-${i + 1}` : ''}` })}>{t(r.kind === 'volume' ? 'folders.toFolder' : 'folders.toVolume')}</LabelAction>
              </div>
              {r.kind === 'folder' ? <Switch label={t('folders.ro')} isSelected={r.readOnly} onChange={(readOnly) => edit(r.id, { readOnly })} isDisabled={busy} /> : null}
            </Stack>
          </Stack>
        );
      })}
      <div><Button size="sm" icon="plus" isDisabled={busy} onPress={() => change({ folders: [...rows, { id: nextId(rows), kind: 'folder', from: '', inside: '', readOnly: false }] })}>{t('folders.add')}</Button></div>
    </StartLines>
  );
}

export function MorePart({ docker, computer }: PartProps) {
  const t = useStrings(strings);
  const { field } = useSay(docker, computer);
  const { add, d, whole, change, how } = docker;
  const { t: np, busy, typed } = add;
  return (
    <Stack gap={4}>
      <StartTwo>
        <TextField label={t('more.name')} mono placeholder={whole.name} value={d.name} onChange={(name) => change({ name })} isDisabled={busy} errorMessage={field('name') ?? add.errOf('name')} />
        <TextField label={t('more.args')} description={t('more.args.d')} mono placeholder="npm start" value={d.args} onChange={(args) => change({ args })} isDisabled={busy} errorMessage={field('args')} />
      </StartTwo>
      {how === 'keep' ? <Switch label={t('more.boot')} description={t('more.boot.d')} isSelected={typed.boot} onChange={add.set('boot')} isDisabled={busy} /> : null}
      <PickField label={t('more.stops')}>
        {() => (
          <SegmentedControl<Policy>
            label={t('more.stops')} fullWidth value={typed.policy} isDisabled={busy}
            onChange={(v) => {
              add.setPolicyTouched(true);
              add.set('policy')(v);
            }}
            items={(['unexpected', 'true', 'false'] as const).map((p) => ({ id: p, label: np(`np.policy.${p}`) }))}
          />
        )}
      </PickField>
      <StartTwo>
        <TextField label={t('more.memory')} mono placeholder={t('more.memory.ph')} value={d.memory} onChange={(memory) => change({ memory })} isDisabled={busy} errorMessage={field('memory')} />
        <TextField label={t('more.cpus')} mono placeholder={t('more.cpus.ph')} value={d.cpus} onChange={(cpus) => change({ cpus })} isDisabled={busy} errorMessage={field('cpus')} />
      </StartTwo>
      <StartTwo>
        <TextField label={t('more.network')} description={t('more.network.d')} mono placeholder={t('more.network.ph')} value={d.network} onChange={(network) => change({ network })} isDisabled={busy} errorMessage={field('network')} />
        {how === 'keep' ? <NumberTextField label={t('more.stop')} description={t('more.stop.d')} minValue={0} placeholder={String(STOP_SECS)} value={d.stop} onChange={(stop) => change({ stop })} isDisabled={busy} errorMessage={field('stop')} /> : null}
      </StartTwo>
      <TextField label={t('more.extra')} mono placeholder={t('more.extra.ph')} value={d.extra} onChange={(extra) => change({ extra })} isDisabled={busy} errorMessage={field('extra')} />
    </Stack>
  );
}
