// The path of "Another file or folder", relative to the home folder: chosen in the Hub's one folder chooser (kit/pick/FolderPick) below
// the agent's home folder on this computer (GET /sessions/cwds `home`), with the "@" picker's reads and fence (usePathReads). Copied from
// another computer, or while the home folder is not known, nothing can be listed: the path is typed. The path sent is askedPath's.
// The terminal's is CopyPath.term.tsx.
import { PathField, useStrings } from '@kit';
import { FolderPick, PickField } from '@kit/pick';
import { useEffect, useRef } from 'react';
import { useFolders } from '../../new/data';
import { NO_PATH_READS, usePathReads } from '../../parts/mentionFiles';
import { useTargetName } from '../../useTargetName';
import strings from './Transfer.strings.en.json';
import { askedPath, onTheWay, pathOk } from './transfer';
import type { CopyAt } from './transferApi';

export interface CopyPathProps {
  at: CopyAt;
  /** The copy is from this computer, whose files can be listed. */
  here: boolean;
  kind: 'file' | 'dir';
  path: string;
  onChange: (path: string) => void;
  isDisabled: boolean;
}

export function CopyPath({ at, here, kind, path, onChange, isDisabled }: CopyPathProps) {
  const t = useStrings(strings);
  const name = useTargetName(at.target);
  const home = useFolders(here ? at.target : null, at.realm).home;
  const root = here ? home : null;
  const reads = usePathReads(root ? { target: at.target, folder: root } : null);
  const mode = kind === 'file' ? 'file' : 'folder';
  // A file chosen from the list is no folder: "Folder" begins empty. What was typed stays: there a folder may stand without its "/".
  const listed = root !== null && reads !== null;
  const before = useRef(kind);
  useEffect(() => {
    if (before.current === kind) return;
    before.current = kind;
    if (kind === 'dir' && listed && path !== '' && !path.endsWith('/')) onChange('');
  }, [kind, listed, path, onChange]);
  // A folder picked on the way to a file is not called wrong.
  const wrong = (p: string) => p !== '' && !pathOk(askedPath(kind, p)) && !onTheWay(kind, p);
  const bad = wrong(path) ? { errorMessage: t('path.bad') } : {};
  if (!root || !reads) {
    return (
      <PathField label={t('path')} mode={mode} rootLabel={null} read={NO_PATH_READS} value={path} description={here ? t('path.help') : t('path.elsewhere', { name })}
        isRequired {...bad} {...(isDisabled ? { isDisabled } : {})} onChange={(v) => onChange(v)} />
    );
  }
  return (
    <PickField label={t('path')} {...bad}>
      {(field) => (
        // home "": the root is the home folder itself, so "~/" leads there too.
        <FolderPick {...field} mode={mode} rootLabel={root} home="" reads={reads} value={path || undefined} onChange={onChange}
          refuse={(p) => (p === '' ? t('need.path') : wrong(p) ? t('path.bad') : null)} {...(isDisabled ? { isDisabled } : {})} />
      )}
    </PickField>
  );
}
