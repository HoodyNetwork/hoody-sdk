// Image and disk paths in the terminal, typed or chosen from the computer's top folder (PathField). The web's is VmFilePath.tsx, with the
// Hub's file chooser, which the terminal cannot draw.
import { PathField, useStrings, type PathReads } from '@kit';
import { useTargetFolderReads } from '../../files/links';
import strings from '../strings.en.json';
import type { VmFilePathProps } from './VmFilePath';

const NO_READS: PathReads = { entries: [], dir: null, failed: true, want: () => {} };

/** A VM file path stays editable when the computer cannot list folders. */
export function VmFilePath({ host, label, inRow, value, onChange, help, errorMessage }: VmFilePathProps) {
  const t = useStrings(strings);
  const computer = host.name;
  const reads = useTargetFolderReads(host.state.kind === 'ready' ? host.target : null);
  return (
    <PathField
      {...(inRow ? { 'aria-label': label } : { label })}
      mode="file"
      rootLabel={null}
      read={NO_READS}
      {...(reads ? { browseComputer: reads } : {})}
      {...(computer ? { computerName: computer } : {})}
      value={value}
      onChange={onChange}
      placeholder={t('create.path.placeholder')}
      description={reads ? help : `${help} ${computer ? t('create.path.unread', { computer }) : t('create.path.unreadHere')}`}
      errorMessage={errorMessage}
    />
  );
}
