// New folder: the name (changes.tsx NameDialog) and where, which can be another folder or computer than the one shown.
import { NameDialog } from '../changes';
import type { FilesComputer } from '../data';
import { usePlaceChoice } from './placeChoice';
import { WherePick } from './WherePick';

/** `taken`: the names the shown folder holds now; another place's are read here. */
export function NewFolder({ c, parent, taken, onClose }: { c: FilesComputer; parent: string; taken: readonly string[]; onClose: () => void }) {
  const at = usePlaceChoice(c, parent);
  return (
    <NameDialog
      c={at.c} parent={at.folder} taken={at.moved ? at.names ?? [] : taken} onClose={onClose}
      isOff={at.off !== null || at.waiting || (at.moved && at.names === undefined)}
      where={(locked) => <WherePick at={at} isDisabled={locked} />}
      onDone={(name) => at.said(name, 'made')}
    />
  );
}
