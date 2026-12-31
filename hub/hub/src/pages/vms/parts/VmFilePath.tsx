// Image and disk paths on the selected computer: chosen in the Hub's one file chooser (kit/pick/FolderPick) over the whole computer.
// A computer whose folders can't be read leaves a path to type. The terminal's is VmFilePath.term.tsx.
import { useStrings } from '@kit';
import { FolderPick, PickField } from '../../../kit/pick';
import { useTargetFolderReads } from '../../files/links';
import type { Host } from '../data';
import strings from '../strings.en.json';

export interface VmFilePathProps {
  host: Host;
  label: string;
  /** The row it stands in shows the label already. */
  inRow?: boolean;
  /** A full path, or '' while none is chosen. */
  value: string;
  onChange: (value: string) => void;
  help: string;
  errorMessage: string | undefined;
}

export function VmFilePath({ host, label, inRow, value, onChange, help, errorMessage }: VmFilePathProps) {
  const t = useStrings(strings);
  const computer = host.name;
  const target = host.state.kind === 'ready' ? host.target : null;
  const reads = useTargetFolderReads(target);
  return (
    <PickField
      label={label}
      labelHidden={inRow}
      description={reads ? help : `${help} ${computer ? t('create.path.unread', { computer }) : t('create.path.unreadHere')}`}
      errorMessage={errorMessage}
    >
      {(field) => (
        <FolderPick
          {...field}
          mode="file"
          absolute
          value={value || undefined}
          onChange={onChange}
          reads={reads}
          computer={target?.container.id ?? null}
          {...(computer ? { computerName: computer } : {})}
        />
      )}
    </PickField>
  );
}
