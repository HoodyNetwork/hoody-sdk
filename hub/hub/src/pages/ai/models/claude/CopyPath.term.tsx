// The path of "Another file or folder" in the terminal, relative to the home folder: typed, picked from the list or browsed (PathField).
// The web's is CopyPath.tsx, with the Hub's folder chooser, which the terminal cannot draw.
import { PathField, useStrings } from '@kit';
import { useFolders } from '../../new/data';
import { NO_PATH_READS, usePathReads } from '../../parts/mentionFiles';
import type { CopyPathProps } from './CopyPath';
import { useTargetName } from '../../useTargetName';
import strings from './Transfer.strings.en.json';
import { askedPath, onTheWay, pathOk } from './transfer';

export function CopyPath({ at, here, kind, path, onChange, isDisabled }: CopyPathProps) {
  const t = useStrings(strings);
  const name = useTargetName(at.target);
  const home = useFolders(here ? at.target : null, at.realm).home;
  const root = here ? home : null;
  const reads = usePathReads(root ? { target: at.target, folder: root } : null) ?? NO_PATH_READS;
  const bad = path !== '' && !pathOk(askedPath(kind, path)) && !onTheWay(kind, path);
  return (
    <PathField label={t('path')} mode={kind === 'file' ? 'file' : 'folder'} rootLabel={root} read={reads} value={path}
      description={!here ? t('path.elsewhere', { name }) : root ? t('path.helpHome') : t('path.help')}
      isRequired {...(bad ? { errorMessage: t('path.bad') } : {})} {...(isDisabled ? { isDisabled } : {})} onChange={(v) => onChange(v)} />
  );
}
