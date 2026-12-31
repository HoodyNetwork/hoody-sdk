// A new section on one computer: its name, and who can read it.
import { Dialog, TextButton, TextField, openOutside, useStrings } from '@kit';
import { useRef, useState } from 'react';
import type { Api } from '../api';
import { checkTitle } from '../logic';
import { makeSection, newSectionId, type SectionRefusal } from '../sections';
import strings from '../strings.en.json';
import type { Computer, Section } from '../types';
import { notesUrl } from './NewNote.pure';

/** Makes the section typed here. The same name keeps its id, so a second press after a lost answer never makes a second one. */
export function useMakeSection(api: Api, computer: Computer) {
  const held = useRef<{ name: string; id: string } | null>(null);
  return (nb: string, name: string) => {
    if (held.current?.name !== name) held.current = { name, id: newSectionId() };
    return makeSection(api, computer, nb, name, held.current.id);
  };
}

export function NewSection({ api, computer, nb, onMade, onClose }: { api: Api; computer: Computer; nb: string; onMade: (section: Section) => void; onClose: () => void }) {
  const t = useStrings(strings);
  const make = useMakeSection(api, computer);
  const [name, setName] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState<SectionRefusal | null>(null);
  const go = async () => {
    if (busy) return;
    const c = checkTitle(name);
    if ('err' in c) return setErr(t(c.err === 'empty' ? 'section.nameFirst' : `err.${c.err}`));
    setErr(null);
    setBusy(true);
    const r = await make(nb, c.value);
    setBusy(false);
    if (r.k === 'ok') onMade(r.section);
    else setWhy(r.k);
  };
  // Notes that ask for a sign-in of their own: they open from the sentence that says so.
  const own = why === 'protected' ? notesUrl(computer) : null;
  return (
    <Dialog overlayId="notes-new-section" sign="book"
      {...(own ? { outcomeDetail: <>{t('section.protected')} <TextButton look="sentence" icon="external" onPress={() => openOutside(own)}>{t('action.openNotes')}</TextButton></> } : {})} isOpen onOpenChange={(o) => { if (!o) onClose(); }} title={t('section.title', { computer: computer.name })} primaryLabel={t('new.create')} onPrimary={() => void go()}
      busy={busy} dirty={name.trim() !== ''} {...(busy ? {} : { guardParams: ['win'] })} {...(why ? { outcome: { kind: why === 'notSent' ? 'not_sent' as const : 'failed' as const, message: t(`section.${why}`) } } : {})}>
      <TextField label={t('section.name')} value={name} onChange={(v) => { setName(v); setErr(null); setWhy(null); }} autoFocus focusOnError isDisabled={busy} description={t('section.onlyYou')} {...(err ? { errorMessage: err } : {})} />
    </Dialog>
  );
}
