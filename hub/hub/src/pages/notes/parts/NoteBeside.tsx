// One note in a place of another page (beside a chat): the Notes program's own page for it in the same frame as on the Notes page. Notes is
// asked first whether the note is there and may be read, so a deleted one says so in a sentence instead of an empty frame.
import { useOwnProject } from '@core';
import { AnatomySection, useStrings } from '@kit';
import { useEffect, useRef, useState } from 'react';
import { notesApi } from '../data';
import { noteUrl } from '../logic';
import { computerAt, type NotePlace } from '../noteName';
import { presentOf } from '../remove';
import strings from '../strings.en.json';
import { NoteFrame } from './NoteFrame';
import { notesUrl } from './NewNote.pure';
import s from './parts.module.css';

export interface NoteBesideProps {
  computer: NotePlace;
  /** Absent: the notebook this person has there. */
  notebook?: string | undefined;
  id: string;
  name: string;
}
type Said = { k: 'reading' } | { k: 'there'; user: string } | { k: 'gone' } | { k: 'failed'; error: unknown };

export function NoteBeside({ computer, notebook, id, name }: NoteBesideProps) {
  const t = useStrings(strings);
  const [said, setSaid] = useState<Said>({ k: 'reading' });
  const [round, setRound] = useState(0);
  const at = useRef(computer);
  at.current = computer;
  const own = useOwnProject(computer.project);
  useEffect(() => {
    let on = true;
    setSaid({ k: 'reading' });
    void (async (): Promise<Said> => {
      const c = computerAt(at.current), api = notesApi();
      const here = await api.load(c);
      const me = here?.state === 'ok' ? here.me : null;
      if (!me) return { k: 'failed', error: here && 'readError' in here ? here.readError : undefined };
      const r = await api.present(c, notebook ?? me.notebookId, id);
      const is = presentOf(r, id);
      if (is === 'there') return { k: 'there', user: me.userId };
      // A note this person may not read is answered like one that is not there.
      return is === 'gone' || is === 'noNotebook' || (!r.ok && r.err.status === 403) ? { k: 'gone' } : { k: 'failed', error: r.ok ? undefined : r.err };
    })().catch((error: unknown): Said => ({ k: 'failed', error })).then((x) => { if (on) setSaid(x); });
    return () => { on = false; };
  }, [computer.id, computer.project, computer.server, notebook, id, round]);
  const base = notesUrl(computerAt(computer));
  const user = said.k === 'there' ? said.user : '';
  const src = user ? noteUrl(base, user, id, true) : null, tab = user ? noteUrl(base, user, id) : null;
  if (src && tab) return <NoteFrame src={src} title={name} tabUrl={tab} own={own} nodeId={id} />;
  return (
    <div className={s.besideSay}>
      {said.k === 'reading' ? <AnatomySection id="note-beside" title={t('note.title')} headless state={{ kind: 'loading', rows: 7 }} />
        : said.k === 'failed' ? <AnatomySection id="note-beside" title={t('note.title')} headless state={{ kind: 'failed', error: said.error, onRetry: () => setRound(round + 1) }} />
          : said.k === 'gone' ? <AnatomySection id="note-beside" title={t('note.title')} headless state={{ kind: 'notHere', icon: 'notes', title: t('note.goneTitle'), body: t('note.goneBody'), quiet: true }} />
            : <AnatomySection id="note-beside" title={t('note.title')} headless state={{ kind: 'notHere', icon: 'notes', title: t('note.noAddressTitle'), body: t('note.noAddressBody'), quiet: true }} />}
    </div>
  );
}
