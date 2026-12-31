// A find in another notebook than its computer's usual one. Notes in a browser opens one notebook alone and has no address for the others:
// a link there ends on the usual one's first page. So the Hub reads the text and shows it.
import { Button, DetailBody, DetailHeader, IconButton, MarkdownViewer, RowNote, SignText, Stack, formatRelative, useContainerNarrow, useStrings } from '@kit';
import { useEffect, useRef, useState } from 'react';
import type { Api, NoteText } from '../api';
import type { Hit } from '../find';
import { fileName } from '../logic';
import strings from '../strings.en.json';
import type { Computer } from '../types';
import s from './desk.module.css';

export function NoteRead({ hit, computer, api, onAll, add }: { hit: Hit; computer: Computer; api: Api; onAll?: () => void; /** "New note" in the head; `off`: why not now. */ add?: { onPress: () => void; off: string | undefined } | undefined }) {
  const t = useStrings(strings);
  // One pane alone (a phone): the kit's own way back stands in the head already.
  const narrow = useContainerNarrow(600);
  const [turn, setTurn] = useState(0);
  const asked = `${hit.id} ${turn}`;
  const [said, setSaid] = useState<{ asked: string; note: NoteText } | null>(null);
  const at = useRef(computer);
  at.current = computer;
  useEffect(() => {
    let here = true;
    // An answer that was dropped (another account or realm) leaves the page as it is: it goes away by itself.
    void api.text?.(at.current, hit.notebookId, hit.nodeId).then((note) => { if (here && note) setSaid({ asked, note }); });
    return () => { here = false; };
  }, [api, hit.notebookId, hit.nodeId, asked]);
  const note = said?.asked === asked ? said.note : null;
  const title = hit.title || t('note.title');
  const empty = note?.ok === true && note.text.trim() === '';
  return (
    <>
      <DetailHeader
        title={title}
        leading={onAll && !narrow ? <IconButton icon="notes" label={t('list.all')} onPress={onAll} /> : undefined}
        meta={<SignText sign={{ icon: 'computer' }}><bdi>{[hit.computer, hit.notebook, hit.place].filter(Boolean).join(' / ')}</bdi>{hit.at !== null ? ` · ${t('note.changed', { when: formatRelative(hit.at) })}` : ''}</SignText>}
        actions={add ? <Button size="sm" variant="primary" icon="plus" onPress={add.onPress} isDisabled={!!add.off} disabledReason={add.off}>{t('action.new')}</Button> : undefined}
      />
      <DetailBody><div className={s.read}><Stack gap={3}>
        <RowNote>{t('read.why')}{hit.entry ? ` ${t('read.entry')}` : ''}</RowNote>
        {empty
          ? <RowNote>{t('read.empty')}</RowNote>
          : <MarkdownViewer framed height="lg" label={title} fileName={fileName(hit.title)} loading={!note} {...(note?.ok ? { source: note.text } : note ? { error: note.err } : {})} onRetry={() => setTurn((n) => n + 1)} />}
      </Stack></div></DetailBody>
    </>
  );
}
