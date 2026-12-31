// A note into another section. Who can read a note follows from its section, so the window asks Notes beforehand (a dry run) and says
// in one sentence for whom that changes; only then can one press Move.
import { Dialog, byLocale, useStrings } from '@kit';
import { useEffect, useRef, useState } from 'react';
import type { Api } from '../api';
import { checkTitle } from '../logic';
import { moveAnswer, moveNote, standsIn, whoOf, type MoveAnswer, type MoveRefusal, type SectionRefusal } from '../sections';
import strings from '../strings.en.json';
import type { Computer, Me, Section } from '../types';
import { useMakeSection } from './NewSection';
import { NEW, NoteSection } from './NoteSection';
import s from './desk.module.css';

let listFmt: (() => Intl.ListFormat) | undefined;
const listed = (words: readonly string[]): string => (listFmt ??= byLocale((l) => new Intl.ListFormat(l, { type: 'conjunction' })))().format(words);

export interface MoveNoteProps {
  api: Api; computer: Computer; me: Me; note: { id: string; title: string };
  sections: readonly Section[];
  onSection: (section: Section) => void;
  onMoved: (section: Section) => void;
  onClose: () => void;
}

type Asked = { to: string; a: MoveAnswer; names: Readonly<Record<string, string>> };
type Out = { k: 'move'; why: MoveRefusal; into: Section } | { k: 'section'; why: SectionRefusal };

export function MoveNote({ api, computer, me, note, sections, onSection, onMoved, onClose }: MoveNoteProps) {
  const t = useStrings(strings);
  const make = useMakeSection(api, computer);
  const [to, setTo] = useState<string>();
  const [name, setName] = useState('');
  const [nameErr, setNameErr] = useState<string | null>(null);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<Out | null>(null);
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const nb = me.notebookId;

  useEffect(() => {
    if (!to || to === NEW || !api.move) return;
    let on = true;
    setAsked(null);
    void (async () => {
      const a = moveAnswer(await api.move!(computer, nb, note.id, { parentId: to, dryRun: true }));
      const from = a.k === 'ok' ? a.from : '';
      const [gain, lose] = await Promise.all([
        a.k === 'ok' && a.gained.length && api.people ? api.people(computer, nb, to) : {},
        a.k === 'ok' && a.lost.length && api.people ? api.people(computer, nb, from) : {},
      ]);
      if (on) setAsked({ to, a, names: { ...gain, ...lose } });
    })();
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- asks once for each section chosen, and again when told to
  }, [to, round, api, nb, note.id]);

  const people = (list: readonly string[], names: Readonly<Record<string, string>>): string => {
    const { named, more } = whoOf(list, names, me.userId, t('move.you'));
    return listed([...named, ...(more ? [t(named.length ? 'move.more' : 'move.people', { count: more })] : [])]);
  };
  const answer = asked?.to === to ? asked : null;
  const sentence = (() => {
    if (!to || to === NEW) return null;
    if (!answer) return t('move.reading');
    const { a, names } = answer;
    if (a.k !== 'ok') return t(a.k === 'cant' || a.k === 'threads' || a.k === 'gone' ? `move.${a.k}` : 'move.unread');
    if (a.from === to) return t('move.here');
    if (a.gained.length && a.lost.length) return t('move.both', { gain: people(a.gained, names), lose: people(a.lost, names) });
    if (a.gained.length) return t('move.gain', { names: people(a.gained, names) });
    if (a.lost.length) return t('move.lose', { names: people(a.lost, names) });
    return t('move.same');
  })();
  const ready = to === NEW || (answer?.a.k === 'ok' && answer.a.from !== to);

  const go = async () => {
    if (busy || !to || !ready) return;
    let into = sections.find((x) => x.id === to);
    if (to === NEW) {
      const c = checkTitle(name);
      if ('err' in c) return setNameErr(t(c.err === 'empty' ? 'section.nameFirst' : `err.${c.err}`));
      setNameErr(null);
      setBusy(true);
      const r = await make(nb, c.value);
      if (!here.current) return;
      if (r.k !== 'ok') { setBusy(false); setOut({ k: 'section', why: r.k }); return; }
      into = r.section;
      onSection(into);
      setTo(into.id);
    }
    if (!into) return;
    setBusy(true);
    setOut(null);
    const from = answer?.a.k === 'ok' ? answer.a.from : undefined;
    const a = await moveNote(api, computer, nb, note.id, { parentId: into.id, ...(from ? { fromParentId: from } : {}) });
    if (a.k === 'ok') return onMoved(into);
    if (!here.current) return;
    setBusy(false);
    setOut({ k: 'move', why: a.k, into });
    if (a.k === 'again') setRound((n) => n + 1);
  };
  const lost = out?.k === 'move' && out.why === 'unknown' ? out.into : null;
  const check = async (into: Section): Promise<boolean> => {
    if (!(await standsIn(api, computer, nb, note.id, into.id))) return false;
    onMoved(into);
    return true;
  };

  return (
    <Dialog
      overlayId="notes-move"
      sign="book"
      isOpen
      onOpenChange={(o) => { if (!o) onClose(); }}
      title={t('move.title')}
      body={note.title ? t('move.body', { title: note.title, computer: computer.name }) : undefined}
      primaryLabel={t('move.go')}
      onPrimary={() => void go()}
      primaryDisabled={!ready}
      {...(to ? {} : { primaryDisabledReason: t('move.first') })}
      busy={busy}
      {...(busy ? {} : { guardParams: ['win', 'sel'] })}
      dirty={to === NEW && name.trim() !== ''}
      {...(out ? { outcome: { kind: lost ? 'pending' as const : out.why === 'notSent' ? 'not_sent' as const : 'failed' as const, message: t(out.k === 'section' ? `section.${out.why}` : `move.${out.why}`) } } : {})}
      {...(lost ? { onCheck: () => check(lost) } : {})}
    >
      <NoteSection sections={sections} value={to} onChange={(id) => { setTo(id); setOut(null); }} name={name} onName={(v) => { setName(v); setNameErr(null); }} nameError={nameErr} isDisabled={busy || !!lost} />
      <p className={s.who} role="status">{sentence}</p>
    </Dialog>
  );
}
