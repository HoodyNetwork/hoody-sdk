// The Exec folder the page shows: a quiet context line under the subtitle when not on folder 1, and a single
// field and action inside the closed "Advanced" section at the foot of the list. Switching changes `?exec=` and reads
// that folder; only numbered folders (1 to 9999) open, and bad values show directly on the field.
import { Button, Disclosure, FieldRow, Row, RowNote, Stack, TextButton, TextField, useStrings } from '@kit';
import { EXEC_DEFAULT, execOfParam } from '@core';
import { useEffect, useId, useState } from 'react';
import strings from '../strings.en.json';

/** Quiet folder line under the subtitle while the page shows a folder other than 1; nothing for folder 1. */
export function FolderContext({ exec, onBack }: { exec: number; onBack: () => void }) {
  const t = useStrings(strings);
  if (exec === EXEC_DEFAULT) return null;
  return (
    <Row gap={2} align="center" wrap>
      <RowNote>{t('folder.chip', { n: exec })}</RowNote>
      <TextButton onPress={onBack}>{t('folder.back')}</TextButton>
    </Row>
  );
}

export interface FolderAdvancedProps {
  exec: number;
  /** A `?exec=` value the page could not open, or null: the section opens by itself and shows the error on the field. */
  bad: string | null;
  /** The folder's `.exclusive` marker: true = it is there, false/null = not there or not known (nothing said). */
  exclusive: boolean | null;
  onOpen: (exec: number) => void;
}

/** Open a numbered script folder and explain invalid numbers without navigating. */
export function FolderAdvanced({ exec, bad, exclusive, onOpen }: FolderAdvancedProps) {
  const t = useStrings(strings);
  const helpId = useId();
  const [draft, setDraft] = useState(String(exec));
  const [tried, setTried] = useState(false);
  const [edited, setEdited] = useState(false);
  // Opens by itself whenever the address asks for a folder it cannot show (on arrival or later): the person needs to see why.
  const [expanded, setExpanded] = useState(bad !== null);
  useEffect(() => {
    if (bad !== null) {
      setExpanded(true);
      setEdited(false);
    }
  }, [bad]);
  // The field follows the folder shown (Back, a link, the button below).
  useEffect(() => {
    setDraft(String(exec));
    setTried(false);
    setEdited(false);
  }, [exec]);
  const asked = execOfParam(draft.trim());
  const open = () => {
    setTried(true);
    if (asked !== null && asked !== exec) onOpen(asked);
  };
  const fieldError = tried && asked === null
    ? t('folder.invalid')
    : bad !== null && !edited
      ? t('folder.bad', { name: bad })
      : undefined;
  return (
    <Disclosure title={t('folder.advanced')} isExpanded={expanded} onExpandedChange={setExpanded}>
      <Stack gap={1}>
        <FieldRow>
          <TextField
            label={t('folder.label')}
            aria-describedby={helpId}
            mono
            value={draft}
            onChange={(v) => {
              setDraft(v);
              setTried(false);
              setEdited(true);
            }}
            inputMode="numeric"
            maxLength={4}
            width="fill"
            errorMessage={fieldError}
            onKeyDown={(e) => { if (e.key === 'Enter') open(); }}
          />
          <Button variant="secondary" onPress={open} isDisabled={draft.trim() === String(exec) || asked === exec}>
            {t('folder.go')}
          </Button>
        </FieldRow>
        <RowNote><span id={helpId}>{t('folder.help')}</span></RowNote>
        {exclusive ? <RowNote>{t('folder.exclusive')}</RowNote> : null}
      </Stack>
    </Disclosure>
  );
}
