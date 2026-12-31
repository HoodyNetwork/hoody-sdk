// The Files page's shared folders, each drawn as what it is: a folder of one computer that another one uses. At the left whose
// folder it is, in the middle the folder (a press opens it), at the right who uses it, then what that computer may do and the
// menu. How it stands is said only while something is wrong or on its way. SharesSection.tsx decides all of it.
import { ActionMenu, Button, CountryFlag, StatusPill, TextButton, useStrings, type ActionSpec, type MenuEntry, type RowActionEntry, type Tone } from '@kit';
import { Button as AriaButton } from 'react-aria-components';
import { ComputerSquare } from '../../../kit/data/ComputerSquare';
import { Illustration } from '../../../kit/illus/Illustration';
import { Area } from '../../../kit/look';
import { PlainPick } from '../../../kit/pick';
import { PixelSign } from '../../../kit/PixelSign';
import type { FilesComputer } from '../data';
import { Flow, Trail } from '../flow/Flow';
import strings from './strings.en.json';
import type { ShareMode } from './wire';
import s from './shareTiles.module.css';

export interface ShareTile {
  id: string;
  path: string;
  mode: ShareMode;
  from: FilesComputer | undefined;
  fromName: string;
  to: FilesComputer | undefined;
  toName: string;
  /** Shared with every computer of a project. */
  whole: boolean;
  onOpen: (() => void) | null;
  /** Where it appears on the other computer. */
  tip: string | undefined;
  /** Only when it does not simply work. */
  state: { tone: Tone; label: string } | null;
  /** The folder doesn't get through now (paused, off, failed…). */
  still: boolean;
  /** What to know about it now, in one or two sentences. */
  reason: string;
  /** When it ends by itself. */
  ends: string | undefined;
  buttons: readonly ActionSpec[];
  menu: readonly MenuEntry[];
}

const CHANGE: Record<ShareMode, string> = { readonly: 'readOnly', readwrite: 'readWrite' };
const isAction = (e: MenuEntry): e is Exclude<RowActionEntry & MenuEntry, '-'> => e !== '-';

function End({ c, name, whole, says }: { c: FilesComputer | undefined; name: string; whole?: boolean; says: string }) {
  return (
    <span className={s.end}>
      {whole ? <PixelSign name="projects" size={24} /> : <ComputerSquare name={name} color={c?.color} />}
      <span className={s.endWords}>
        <span className={s.computer}><bdi>{name}</bdi></span>
        <span className={s.says}>{c?.city ? <CountryFlag code={c.country}>{c.city}</CountryFlag> : says}</span>
      </span>
    </span>
  );
}

function Row({ tile }: { tile: ShareTile }) {
  const t = useStrings(strings);
  const parts = tile.path.split('/').filter(Boolean);
  const name = parts.at(-1) ?? tile.path;
  // The other access is chosen in the row; the menu keeps the rest, and a change that is off with its reason.
  const other: ShareMode = tile.mode === 'readonly' ? 'readwrite' : 'readonly';
  const change = tile.menu.filter(isAction).find((a) => a.id === CHANGE[other]);
  const menu = tile.menu.filter((e, i, all) => (e === '-' ? i > 0 && i < all.length - 1 : change?.isDisabled || e.id !== change?.id));
  return (
    <li className={s.row}>
      <End c={tile.from} name={tile.fromName} says={t('tile.gives')} />
      <Trail still={tile.still} />
      <span className={s.folder}>
        <Illustration name="files" px={40} />
        <span className={s.folderWords}>
          {tile.onOpen
            ? <AriaButton className={s.open} onPress={tile.onOpen} aria-label={t('tile.open', { name })}><bdi>{name}</bdi></AriaButton>
            : <span className={s.open}><bdi>{name}</bdi></span>}
          <span className={s.path} title={tile.tip}><bdi>{tile.path}</bdi></span>
        </span>
      </span>
      <Trail arrives still={tile.still} />
      <End c={tile.to} name={tile.toName} whole={tile.whole} says={t('tile.uses')} />
      <span className={s.access}>
        {change && !change.isDisabled ? (
          <PlainPick<ShareMode>
            label={t('tile.access', { to: tile.toName, name })}
            options={[{ value: 'readonly', label: t('access.readonly') }, { value: 'readwrite', label: t('access.readwrite') }]}
            value={tile.mode}
            onChange={(m) => { if (m !== tile.mode) change.onAction(); }}
          />
        ) : <span className={s.may}>{t(`access.${tile.mode}`)}</span>}
      </span>
      <span className={s.menu}>{menu.length > 0 ? <ActionMenu label={t('tile.more', { name })} about={{ sign: 'folder', name, fact: t('tile.pair', { from: tile.fromName, to: tile.toName }) }} items={menu} /> : null}</span>
      {tile.state || tile.ends || tile.reason || tile.buttons.length > 0 ? (
        <div className={s.standing}>
          {tile.state ? <StatusPill tone={tile.state.tone} dot>{tile.state.label}</StatusPill> : null}
          <span className={s.reason}>{[tile.ends, tile.reason].filter(Boolean).join('. ')}</span>
          {tile.buttons.map((b) => (b.dismiss
            ? <TextButton key={b.id} onPress={b.onPress}>{b.label}</TextButton>
            : <Button key={b.id} size="sm" busy={b.busy ?? false} onPress={b.onPress}>{b.label}</Button>))}
        </div>
      ) : null}
    </li>
  );
}

/** `title`: in place of the count. */
export function ShareTiles({ tiles, label, title }: { tiles: readonly ShareTile[]; label: string; title?: string | undefined }) {
  const t = useStrings(strings);
  return (
    <Area title={title ?? t('tile.title', { count: tiles.length })}>
      <ul className={s.rows} aria-label={label}>{tiles.map((x) => <Row key={x.id} tile={x} />)}</ul>
    </Area>
  );
}

/** Nothing shared yet: what it is good for, as a picture of it. */
export function NoShares({ onShare }: { onShare: (() => void) | undefined }) {
  const t = useStrings(strings);
  return (
    <div className={s.none}>
      <Flow from={{ sign: 'computer', name: t('none.from') }} what={{ sign: 'folder', name: t('none.what') }} to={{ sign: 'computer', name: t('none.to') }} />
      <h2 className={s.noneTitle}>{t('none.title')}</h2>
      <p className={s.noneWhy}>{t('none.why')}</p>
      {onShare ? <Button icon="plus" onPress={onShare}>{t('act.share')}</Button> : null}
    </div>
  );
}
