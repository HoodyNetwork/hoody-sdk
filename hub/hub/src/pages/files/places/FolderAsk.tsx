// Copy to / Move to where no other side is shown: a window with the list of the Hub's folder chooser (kit/pick, FolderBrowse) on this one computer, opened one folder above the
// items' own (which can't be the answer), with this computer's places beside it. It only asks: what was chosen goes to the same dialogs the other side leads to
// (Transfer.tsx, Several.tsx), which show From and To in full, look at the names that are there already, and send.
import { Dialog, useStrings } from '@kit';
import { useState } from 'react';
import { StorageMark } from '../../../kit/data/StorageMark';
import { FolderBrowse, type FolderBrowseState } from '../../../kit/pick/FolderPick';
import { chooserAbs, chooserDir, useFileChooserHost } from '../chooser';
import type { FilesComputer } from '../data';
import { middleName } from '../kind';
import { displayName, parentOf } from '../logic';
import { transferBlock, type DeleteItem } from '../plan';
import type { TransferKind } from '../Transfer.pure';
import { signOf } from './FolderPath';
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
  const [now, setNow] = useState<FolderBrowseState | null>(null);
  const refuse = (path: string) => { const dest = chooserAbs(path); const no = whyNot(c.id, items, dest, readOnly(c.id, dest)); return no && t(`to.${no}`); };
  // A drive or a shared folder is called what its place is called, not by the folder it is kept in. Where nothing may be changed, no folder is made either.
  const place = now?.path == null ? undefined : roots.find((x) => x.path !== '/' && x.path === chooserAbs(now.path!));
  const { makeFolder, ...listing } = host.reads;
  const reads = !makeFolder || (now?.path != null && readOnly(c.id, chooserAbs(now.path))) ? listing : host.reads;
  const name = now?.path == null ? null : place ? place.name : now.path === '' ? '/' : middleName(displayName(now.path.replace(/\/$/u, '').split('/').at(-1)!));
  return (
    <Dialog
      overlayId="files-folder-ask"
      isOpen
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={items.length === 1 ? t(how === 'copy' ? 'to.copyTitle' : 'to.moveTitle', { name: middleName(displayName(items[0]!.path.split('/').at(-1)!)) }) : t(how === 'copy' ? 'to.copyMany' : 'to.moveMany', { count: items.length })}
      size="xl"
      primaryLabel={name === null ? t('to.chooseNone') : t('to.choose', { name })}
      primaryDisabled={!now?.ready}
      {...(now?.why ? { primaryDisabledReason: now.why } : {})}
      onPrimary={() => now?.choose()}
    >
      <FolderBrowse
        label={t(how === 'copy' ? 'to.copy' : 'to.move')} start={chooserDir(parentOf(folder))} reads={reads} computer={c.id} computerName={c.name}
        places={roots.filter((x) => x.path !== '/').map((x) => ({ id: x.path, label: x.name, dir: chooserDir(x.path), ...(x.service ? { mark: <StorageMark kind={x.service} size={16} /> } : { sign: signOf(x) }) }))}
        refuse={refuse} onState={setNow} onChoose={(path) => onPick(chooserAbs(path))}
      />
    </Dialog>
  );
}
