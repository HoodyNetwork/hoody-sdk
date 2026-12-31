// What one reads about the open note: when it changed, the notes linked with it and the computer it lives on. It opens over the
// page's right edge (NoteDetail) and is closed at first sight; what one does with the note stands under it (NoteAsk).
import { When, useStrings } from '@kit';
import { Rows, ThingRow } from '@kit/look';
import { ComputerSide } from '@kit/thing';
import { useEffect, useState } from 'react';
import type { Api, LinkedNote, NoteHand } from '../api';
import strings from '../strings.en.json';
import type { Computer, Row } from '../types';
import { HandsList } from './NoteHands';
import { sampleColour } from './sampleColour';
import s from './desk.module.css';

export interface NoteSideProps {
  row: Row;
  computer: Computer;
  /** The notebook the note is in; undefined while its Notes has not answered. */
  nb: string | undefined;
  api: Api;
  onOpenNote: (nodeId: string) => void;
  /** Who wrote and who read, asked by the head line (NoteHands.tsx). */
  hands: readonly NoteHand[];
}

/** The notes at the other end of this note's links, both directions, asked once per open note. An older Notes has no such list: nothing is drawn. */
function Linked({ api, computer, nb, id, onOpenNote }: { api: Api; computer: Computer; nb: string; id: string; onOpenNote: (nodeId: string) => void }) {
  const t = useStrings(strings);
  const [found, setFound] = useState<{ key: string; list: readonly LinkedNote[] } | null>(null);
  const key = `${computer.id}|${nb}|${id}`;
  useEffect(() => {
    let on = true;
    void api.linked?.(computer, nb, id).then((list) => { if (on && list) setFound({ key, list }); });
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the computer, the notebook and the note
  }, [api, key]);
  const list = found?.key === key ? found.list : [];
  if (!list.length) return null;
  return (
    <section className={s.part}>
      <h3 className={s.partName}>{t('side.linked')}<span className={s.partCount}>{list.length}</span></h3>
      <Rows label={t('side.linked')}>
        {list.slice(0, 5).map((n) => (
          <ThingRow key={`${n.way}${n.id}`} sign="book" name={n.title || t('note.title')} line={t(n.way === 'in' ? 'side.linksHere' : 'side.linkedFrom')} onPress={() => onOpenNote(n.id)} />
        ))}
      </Rows>
    </section>
  );
}

export function NoteSide({ row, computer, nb, api, onOpenNote, hands }: NoteSideProps) {
  const t = useStrings(strings);
  return (
    <div className={s.side}>
      {(row.at !== null || row.section || hands.length > 0) && (
        <dl className={s.facts}>
          {row.at !== null && <div><dt>{t('col.changed')}</dt><dd><When at={row.at} /></dd></div>}
          {row.section && <div><dt>{t('col.section')}</dt><dd>{row.section}</dd></div>}
          <HandsList computer={computer} hands={hands} />
        </dl>
      )}
      {nb !== undefined && <Linked api={api} computer={computer} nb={nb} id={row.note.id} onOpenNote={onOpenNote} />}
      <section className={`${s.part} ${s.lives}`}>
        <h3 className={s.partName}>{t('side.lives')}</h3>
        <ComputerSide id={computer.id} name={computer.name} color={computer.color ?? sampleColour(computer.name)} state={computer.state} />
      </section>
    </div>
  );
}
