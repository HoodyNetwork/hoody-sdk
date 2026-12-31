// "Where" as a choice, for a window that makes or saves something: the computer and the folder, each with the Hub's own chooser (kit/pick).
// What is chosen is placeChoice.ts's. A copy or a move stays on its computer: there only the folder is chosen (ToPick).
import { useStrings } from '@kit';
import { StorageMark } from '../../../kit/data/StorageMark';
import { PlaceFields } from '../../../kit/path/PlaceLine';
import placeStrings from '../../../kit/path/placeLine.strings.en.json';
import { ComputerPick } from '../../../kit/pick/ComputerPick';
import { FolderPick } from '../../../kit/pick/FolderPick';
import { chooserAbs, chooserDir, useFileChooserHost } from '../chooser';
import type { FilesComputer } from '../data';
import { displayName } from '../logic';
import type { DeleteItem } from '../plan';
import { whyNot } from './FolderAsk';
import { signOf } from './FolderPath';
import { useReadOnly, useRootsOn } from './frame';
import frameStrings from './frame.strings.en.json';
import type { PlaceChoice } from './placeChoice';
import strings from './where.strings.en.json';

function FolderField({ c, folder, onFolder, refuse, isDisabled }: { c: FilesComputer; folder: string | undefined; onFolder: (folder: string) => void; refuse?: (path: string) => string | null; isDisabled: boolean }) {
  const t = useStrings(strings);
  const host = useFileChooserHost(c);
  const roots = useRootsOn(c.id);
  return (
    <FolderPick
      key={c.id} label={t('folder')} absolute value={folder} onChange={onFolder} reads={host.reads}
      computer={c.id} computerName={c.name} isDisabled={isDisabled} {...(refuse ? { refuse } : {})}
      places={roots.filter((x) => x.path !== '/').map((x) => ({ id: x.path, label: x.name, dir: chooserDir(x.path), ...(x.service ? { mark: <StorageMark kind={x.service} size={16} /> } : { sign: signOf(x) }) }))}
    />
  );
}

export function WherePick({ at, isDisabled = false }: { at: PlaceChoice; isDisabled?: boolean }) {
  const tp = useStrings(placeStrings);
  const host = useFileChooserHost(at.c);
  const several = (host.computers?.length ?? 0) > 1;
  return (
    <PlaceFields off={at.off}>
      <ComputerPick
        label={tp('computer')} computers={host.computers ?? undefined} value={at.c.id} status={host.computersStatus}
        onChange={(next) => { const c = host.computerOf(next); if (c) at.toComputer(c); }} isDisabled={isDisabled || !several}
      />
      <FolderField c={at.c} folder={at.waiting ? undefined : at.folder} onFolder={at.toFolder} isDisabled={isDisabled} />
    </PlaceFields>
  );
}

export interface ToPickProps {
  readonly c: FilesComputer;
  readonly label: string;
  /** What goes there: a folder none of it can go into is refused in the chooser, with the reason. */
  readonly items: readonly DeleteItem[];
  readonly folder: string;
  readonly onFolder: (folder: string) => void;
  /** The name one item gets there; without it nothing is said under the field. */
  readonly name?: string;
  readonly off: string | null;
  readonly isDisabled?: boolean;
}

/** Where a copy or a move goes: a folder of the same computer. */
export function ToPick({ c, label, items, folder, onFolder, name, off, isDisabled = false }: ToPickProps) {
  const t = useStrings(frameStrings);
  const readOnly = useReadOnly();
  const refuse = (path: string) => { const dest = chooserAbs(path); const no = whyNot(c.id, items, dest, readOnly(c.id, dest)); return no && t(`to.${no}`); };
  return (
    <PlaceFields label={label} off={off} result={name ? { folder: displayName(folder), name: displayName(name) } : null}>
      <FolderField c={c} folder={folder} onFolder={onFolder} refuse={refuse} isDisabled={isDisabled} />
    </PlaceFields>
  );
}
