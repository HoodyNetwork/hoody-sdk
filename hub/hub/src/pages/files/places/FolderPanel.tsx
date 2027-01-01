// The area beside the only folder shown, while no file is open in it: what this folder can do (an Agent, a terminal or an app in it,
// the Board, another computer, the person's PC), who it is shared with, and the computer it is on with the room left there. Every
// tile is an entry of the folder's own menu, with its own reason when it is off; nothing here reads or sends anything of its own.
import { Icon, useGo, useStrings, type PixelSignName, type RowActionEntry } from '@kit';
import { ComputerLetter } from '@kit/data/ComputerRow';
import { StorageMark } from '@kit/data/StorageMark';
import { Rows, ThingRow } from '@kit/look';
import { ComputerSide } from '@kit/thing';
import { computerHandle, useCore } from '@core';
import type { ReactNode } from 'react';
import { folderLink } from '../../ai/links';
import { stateOf, type FilesComputer } from '../data';
import { links as filesLinks } from '../hrefs';
import { useDisk } from '../storage/data';
import shareStrings from '../shares/strings.en.json';
import { useFolderShares, usePlaceRoot, usePreviewSlot } from './frame';
import { portal } from './portal';
import strings from './desk.strings.en.json';
import s from './desk.module.css';

const TILES: readonly (readonly [id: 'give' | 'pc' | 'ow-here' | 'ow-apphere' | 'board' | 'share', sign: PixelSignName])[] = [['give', 'ai'], ['ow-here', 'terminal'], ['ow-apphere', 'apps'], ['board', 'board'], ['share', 'share'], ['pc', 'laptop']];

/** The folder's own entries that lead to another page: its Agent chats, and the ways to use it from a PC. */
export function useFolderEntries(c: FilesComputer, path: string, pcHref: string): RowActionEntry[] {
  const t = useStrings(strings);
  const go = useGo();
  const shown = useCore().realm;
  const realm = c.realm_ids?.includes(shown) ? shown : c.realm_ids?.[0] ?? shown;
  const agent = folderLink({ computer: computerHandle(c), realm, path });
  return [
    ...(agent ? [{ id: 'give', label: t('do.give'), icon: 'ai' as const, onAction: () => go(agent) }] : []),
    { id: 'pc', label: t('do.pc'), icon: 'devices' as const, onAction: () => go(pcHref) },
  ];
}

/** `onDisk`: the folder is on the computer's own disk. A cloud storage or another computer's folder is not, so the room left there is not said. */
export function FolderPanel({ c, path, items, onDisk }: { c: FilesComputer; path: string; items: readonly RowActionEntry[]; onDisk: boolean }): ReactNode {
  const t = useStrings(strings);
  const th = useStrings(shareStrings);
  const side = usePreviewSlot();
  const shares = useFolderShares();
  const disk = useDisk(c, stateOf(c) === 'running');
  const root = usePlaceRoot(c.id, path);
  if (!side?.slot || side.looking) return null;
  const lent = shares?.rows.filter((r) => r.sourceComputerId === c.id && r.sourcePath === path) ?? [];
  return portal(
    <div className={s.panel}>
      <section>
        <h2 data-card-title="">{t('do.title')}</h2>
        <Rows label={t('do.title')}>
          {TILES.map(([id, sign]) => {
            const x = items.find((y): y is Exclude<RowActionEntry, '-'> => y !== '-' && y.id === id);
            if (!x) return null;
            // One that is off says why in the place of what it does.
            return x.isDisabled
              ? <ThingRow key={id} sign={sign} name={t(`do.${id}`)} line={<span className={s.why}>{x.disabledReason}</span>} />
              : <ThingRow key={id} sign={sign} name={t(`do.${id}`)} line={t(`do.${id}.is`)} end={<span className={s.go}><Icon name="chevron-right" size="sm" /></span>} onPress={() => x.onAction?.()} />;
          })}
        </Rows>
      </section>
      {lent.length > 0 ? (
        <section>
          <h2 data-card-title="in">{t('lent')}</h2>
          <Rows label={t('lent')}>
            {lent.map((r) => {
              const to = shares?.computers.find((x) => x.id === r.targetComputerId);
              return <ThingRow key={r.id} {...(to ? { mark: <ComputerLetter name={to.name} color={to.color} /> } : { sign: 'computer' as const })} name={r.targetType === 'project' ? th('with.project') : to?.name ?? th('computer.unknown')} end={th(`access.${r.mode}`)} />;
            })}
          </Rows>
        </section>
      ) : null}
      <section className={s.on}>
        <h2 data-card-title="in">{t('on')}</h2>
        {/* The files of a cloud storage are with its service; the computer only opens them. */}
        {root?.service ? (
          <Rows label={t('on')}>
            <ThingRow mark={<StorageMark kind={root.service} size={20} />} name={root.name} line={t('on.through', { name: c.name })} {...(root.path === path ? {} : { href: filesLinks.at(computerHandle(c), root.path) })} />
          </Rows>
        ) : null}
        <ComputerSide id={c.id} name={c.name} color={c.color} state={stateOf(c)} here="files" {...(onDisk ? { disk } : { noDisk: true })} />
      </section>
    </div>, side.slot,
  );
}
