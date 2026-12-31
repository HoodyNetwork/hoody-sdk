// Copy to / Move to where no other side is shown: the kit's folder chooser on this one computer, opened one folder above the
// items' own (which can't be the answer), with this computer's places beside it. It only asks: what was chosen goes to the same dialogs the other side leads to
// (Transfer.tsx, Several.tsx), which show From and To in full, look at the names that are there already, and send.
import { FileChooser, useStrings, type ChooserPlace, type ChooserPlaceLink, type ChooserResult } from '@kit';
import { useCallback, useMemo, useState } from 'react';
import { chooserAbs, chooserDir, useFileChooserHost } from '../chooser';
import type { FilesComputer } from '../data';
import { middleName } from '../kind';
import { displayName, parentOf } from '../logic';
import { transferBlock, type DeleteItem } from '../plan';
import type { TransferKind } from '../Transfer.pure';
import { useReadOnly, useRootsOn } from './frame';
import strings from './frame.strings.en.json';

type Why = 'here' | 'inside' | 'deep' | 'readOnly';

/** Why these items can't go into `dest`, or null. A folder that takes only some of them is no reason: the dialog names the others. */
export function whyNot(computer: string, items: readonly DeleteItem[], dest: string, readOnly: boolean): Why | null {
  if (readOnly) return 'readOnly';
  const to = { computer, running: true, path: dest, listed: true };
  const all = items.map((x) => transferBlock({ computer, path: x.path, dir: x.dir }, to));
  if (all.length === 0 || all.some((x) => x === null)) return null;
  return all.includes('sameFolder') ? 'here' : all.includes('intoItself') ? 'inside' : 'deep';
}

export function FolderAsk({ how, c, folder, items, onPick, onClose }: { how: TransferKind; c: FilesComputer; folder: string; items: readonly DeleteItem[]; onPick: (dest: string) => void; onClose: () => void }) {
  const t = useStrings(strings);
  const host = useFileChooserHost(c);
  const readOnly = useReadOnly();
  const roots = useRootsOn(c.id);
  const [why, setWhy] = useState<Why | null>(null);
  // The reason is about the folder it was said in: it goes as soon as another one is opened.
  const { want } = host.reads;
  const wanted = useCallback((place: ChooserPlace | null) => { setWhy(null); want(place); }, [want]);
  // Copying between computers can't be done yet, so this computer is the only one to choose from.
  const own = useMemo(() => host.computers?.filter((x) => x.id === c.id) ?? null, [host.computers, c.id]);
  const links = useMemo((): readonly ChooserPlaceLink[] => roots.filter((r) => r.path !== '/').map((r) => ({ id: r.path, label: r.name, dir: chooserDir(r.path), icon: 'files' as const })), [roots]);
  const places = useCallback(() => links, [links]);
  const choose = (picked: readonly ChooserResult[]): void | false => {
    const one = picked[0];
    if (!one) return false;
    const dest = chooserAbs(one.path);
    const no = whyNot(c.id, items, dest, readOnly(c.id, dest));
    setWhy(no);
    if (no) return false;
    onPick(dest);
  };
  return (
    <FileChooser
      overlayId="files-folder-ask"
      isOpen
      onClose={onClose}
      mode="folder"
      title={items.length === 1 ? t(how === 'copy' ? 'to.copyTitle' : 'to.moveTitle', { name: middleName(displayName(items[0]!.path.split('/').at(-1)!)) }) : t(how === 'copy' ? 'to.copyMany' : 'to.moveMany', { count: items.length })}
      reads={{ ...host.reads, want: wanted }}
      computers={own}
      {...(host.computersStatus ? { computersStatus: host.computersStatus } : {})}
      current={c.id}
      rootLabel="/"
      start={chooserDir(parentOf(folder))}
      places={places}
      onChoose={choose}
      {...(why ? { problem: t(`to.${why}`) } : {})}
    />
  );
}
