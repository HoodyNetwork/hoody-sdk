// Image and disk paths on the selected computer, typed or chosen from its top folder.
import { PathField, useStrings, type PathReads } from '@kit';
import { useTargetFolderReads } from '../../files/links';
import type { Host } from '../data';
import strings from '../strings.en.json';

const NO_READS: PathReads = { entries: [], dir: null, failed: true, want: () => {} };

/** A VM file path stays editable when the computer cannot list folders. */
export function VmFilePath({ host, label, inRow, value, onChange, help, errorMessage }: {
  host: Host;
  label: string;
  inRow?: boolean;
  value: string;
  onChange: (value: string) => void;
  help: string;
  errorMessage: string | undefined;
}) {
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
