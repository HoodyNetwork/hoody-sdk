// An opened chat's shelf: the computer it runs on, one press away (Terminal, Desktop, Files), and its folder's page. In a wide
// chat the words stand in the header; in a narrow one the same doors are one menu.
import { computerSel } from '@core';
import { ActionMenu, PixelSign, useContainerNarrow, useGo, usePageLink, useStrings, type PixelSignName } from '@kit';
import { programViewPath } from '../../board/links';
import { links as computerLinks } from '../../computers/links';
import { links as filesLinks } from '../../files/hrefs';
import newStrings from '../new/NewChat.strings.en.json';
import { folderLink } from '../links';
import strings from './crew.strings.en.json';
import s from './crew.module.css';

export interface Door { id: string; sign: PixelSignName; label: string; href: string }

/** The doors of one computer, and of one folder on it. Only what this load serves. */
export function useDoors(at: { id: string; name: string; handle: string; realm: string; folder: string } | null): readonly Door[] {
  const t = useStrings(strings);
  const n = useStrings(newStrings);
  const board = usePageLink('board');
  const computers = usePageLink('computers');
  const files = usePageLink('files');
  if (!at || !at.handle || !at.name) return [];
  const folder = at.folder ? folderLink({ computer: at.handle, realm: at.realm, path: at.folder }) : '';
  return [
    ...(board ? [{ id: 'terminal', sign: 'terminal' as const, label: n('computer.terminal'), href: programViewPath({ handle: at.handle, program: 'terminal', session: 1 }) }] : []),
    ...(computers ? [{ id: 'desktop', sign: 'screen' as const, label: n('computer.desktop'), href: computerLinks.desktop(computerSel({ id: at.id, name: at.name })) }] : []),
    ...(files ? [{ id: 'files', sign: 'folder' as const, label: t('shelf.files'), href: filesLinks.at(at.handle, at.folder || undefined) }] : []),
    ...(folder ? [{ id: 'folder', sign: 'list' as const, label: t('shelf.folder'), href: folder }] : []),
  ];
}

export function Shelf({ doors, computer, label }: { doors: readonly Door[]; computer: string; label?: string }) {
  const t = useStrings(strings);
  const go = useGo();
  const narrow = useContainerNarrow(1240);
  if (doors.length === 0) return null;
  if (narrow) {
    return <ActionMenu label={label ?? t('shelf.label', { computer })} icon="computer" items={doors.map((d) => ({ id: d.id, label: d.label, onAction: () => go(d.href) }))} />;
  }
  return (
    <span className={s.shelf} role="group" aria-label={label ?? t('shelf.label', { computer })}>
      {doors.map((d) => (
        <button key={d.id} type="button" className={s.shelfDoor} onClick={() => go(d.href)}><PixelSign name={d.sign} size={18} />{d.label}</button>
      ))}
    </span>
  );
}
