// The Exec folder the page shows: a quiet context line under the subtitle when not on folder 1, and the small window that opens
// another one, from the page's "..." menu. Switching changes `?exec=` and reads that folder; only numbered folders (1 to 9999)
// open, and an address with another one brings the window up with the reason.
import { Dialog, NumberTextField, Row, RowNote, TextButton, useStrings } from '@kit';
import { EXEC_DEFAULT, execOfParam } from '@core';
import { useState } from 'react';
import strings from '../strings.en.json';

/** Quiet folder line under the subtitle while the page shows a folder other than 1; nothing for folder 1. `exclusive`: the folder's
 *  `.exclusive` marker is there (false or null: not there or not known, nothing said). */
export function FolderContext({ exec, exclusive, onBack }: { exec: number; exclusive: boolean | null; onBack: () => void }) {
  const t = useStrings(strings);
  if (exec === EXEC_DEFAULT) return null;
  return (
    <Row gap={2} align="center" wrap>
      <RowNote>{t('folder.chip', { n: exec })}</RowNote>
      <TextButton onPress={onBack}>{t('folder.back')}</TextButton>
      {exclusive ? <RowNote>{t('folder.exclusive')}</RowNote> : null}
    </Row>
  );
}

/** Opens a numbered script folder. `bad`: a `?exec=` value the page could not open, said on the field until something is typed. */
export function FolderWindow({ exec, bad, onClose, onOpen }: { exec: number; bad: string | null; onClose: () => void; onOpen: (exec: number) => void }) {
  const t = useStrings(strings);
  const [typed, setTyped] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const asked = execOfParam((typed ?? '').trim());
  const open = () => {
    setTried(true);
    if (asked === null) return;
    if (asked === exec && bad === null) onClose();
    else onOpen(asked);
  };
  return (
    <Dialog
      sign="folder"
      overlayId="scripts-folder"
      isOpen
      onOpenChange={(o) => (o ? undefined : onClose())}
      title={t('folder.other')}
      why={t('folder.help')}
      primaryLabel={t('folder.go')}
      onPrimary={open}
    >
      <NumberTextField
        label={t('folder.number')}
        minValue={1}
        maxValue={9999}
        value={typed ?? ''}
        onChange={(v) => { setTyped(v); setTried(false); }}
        errorMessage={tried && asked === null ? t('folder.invalid') : bad !== null && typed === null ? t('folder.bad', { name: bad }) : undefined}
      />
    </Dialog>
  );
}
