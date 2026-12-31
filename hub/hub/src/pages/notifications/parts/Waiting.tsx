// The server notices that are still open, first of all: what was reported, on which server, since when, and the answer in
// place. The API names no time until which an answer is due, so none is said.
import { Button, PixelSign, When, useDataView, useStrings } from '@kit';
import { ListSearch } from '@kit/data/ListSearch';
import { Area, StateWord } from '@kit/look';
import { useEffect, useState } from 'react';
import type { AbuseNotice } from '../abuseLogic';
import strings from '../strings.en.json';
import { NoticeTalk } from './NoticeDrawer';
import s from './Waiting.module.css';
import { shortWhen } from './when';

const NO_COLUMNS: readonly never[] = [];
/** This many stand open at first; a search is offered only past it. */
const FIRST = 5;

/** `asked`: the search the address came with. It starts here too, and its field is then shown however few there are. */
export function Waiting({ rows, selected, select, asked = '' }: { rows: readonly AbuseNotice[]; selected: string | undefined; select: (id: string | undefined) => void; asked?: string | undefined }) {
  const t = useStrings(strings);
  const [all, setAll] = useState(false);
  const [first] = useState(asked);
  const subject = (n: AbuseNotice) => (n.about === 'mail' ? t('an.mail') : n.serverLabel);
  const view = useDataView<AbuseNotice>({ rows, columns: NO_COLUMNS, getRowId: (n) => n.id, search: (n) => [n.title, subject(n)], param: 'wait' });
  const { setQ } = view;
  useEffect(() => { if (first !== '') setQ(first); }, [first]); // eslint-disable-line react-hooks/exhaustive-deps -- once, with the words the address came with
  const word = view.q.trim();
  const found = new Set(view.matchedRows.map((n) => n.id));
  // The one that is open keeps its place whatever is folded or searched: a text may stand in it.
  const shown = rows.filter((n, i) => n.id === selected || (word ? found.has(n.id) : all || i < FIRST));
  const more = word ? 0 : rows.length - shown.length;
  const canFold = !word && all && rows.length > FIRST;
  return (
    <Area
      title={t('an.wait')}
      sign="bolt"
      count={rows.length}
      foot={more > 0 || canFold ? <Button variant="ghost" onPress={() => setAll(!all)}>{all ? t('needs.fewer') : t('needs.more', { n: more })}</Button> : undefined}
    >
      {(rows.length > FIRST || first !== '') && <div className={s.search}><ListSearch view={view} label={t('an.find')} size="md" /></div>}
      {word !== '' && found.size === 0 && <p className={s.fact}>{t('an.noMatch')}</p>}
      <ul className={s.list} aria-label={t('an.wait')}>
        {shown.map((n, i) => {
          const isOpen = n.id === selected;
          return (
            <li key={n.id} className={s.item}>
              <div className={s.row}>
                <PixelSign name={n.about === 'mail' ? 'mail' : 'server'} size={24} />
                <span>
                  <bdi className={s.title}>{n.title}</bdi>
                  <span className={s.fact}><bdi>{subject(n) ?? t('an.serverUnknown')}</bdi>{n.createdAt && <>{' · '}{t('an.f.opened')} <When at={n.createdAt} text={shortWhen(n.createdAt)} /></>}</span>
                </span>
                {n.restriction === 'active' ? <StateWord tone="bad" label={t(n.about === 'mail' ? 'an.mail.paused' : 'an.suspended')} /> : <span />}
                <Button variant={i === 0 && !selected ? 'primary' : 'secondary'} aria-expanded={isOpen} aria-label={`${t(isOpen ? 'an.close' : 'an.answer')}: ${n.title}`} onPress={() => select(isOpen ? undefined : n.id)}>
                  {t(isOpen ? 'an.close' : 'an.answer')}
                </Button>
              </div>
              {isOpen && <div className={s.talk}><NoticeTalk id={n.id} title={n.title} onClose={() => select(undefined)} inline /></div>}
            </li>
          );
        })}
      </ul>
    </Area>
  );
}
