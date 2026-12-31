// The draft beside the questions of a new Feed, and beside its Start: a sheet on which every tap writes its words. What is not
// answered yet stands there faint. The first question waits for words or a moving mouse before showing what the
// questions lead to. Whoever asks stands with its mark at the line that comes, as a writer's cursor does.
// The page writes all of it, no model does, and it says that it is an example.
import { SignText, Icon, InfoTip, SrOnly, Tag, useStrings } from '@kit';
import { useRoom } from '../room';
import strings from './First.strings.en.json';
import s from './First.module.css';

/** Who asks where there is no Bot yet: the product itself, by its name. */
export const NOBODY = 'Hoody';

export function Asker() {
  return <span className={s.hoody}><Icon name="hoody" /></span>;
}

export interface FirstDraftProps {
  /** At Start only the phone keeps the next questions behind the example label. */
  atStart?: boolean;
  /** A Bot will do the work itself: then no draft comes, and the sheet only says what was answered. */
  works?: boolean;
  /** What is written: the title, then the lines below it. */
  lines: readonly string[];
  /** What the next answers could write below that. */
  ahead?: readonly string[];
  /** What comes up next in a draft of this kind. */
  places: readonly string[];
  /** The Bot that asks; '' without one. */
  who: string;
  /** On a phone, where the sheet stands above the question: everything the answers can write (story.ts waysOf). It stands there
   *  once unseen, so the sheet is as high as the longest of it and no tap moves the question or its answers. */
  ways?: readonly (readonly (readonly string[])[])[];
}

export function FirstDraft({ atStart, works = false, lines, ahead = [], places, who, ways = [] }: FirstDraftProps) {
  const t = useStrings(strings);
  const { wide } = useRoom();
  const title = t(works ? 'sheetWorks' : 'sheet');
  const empty = lines.length === 0 && ahead.length === 0;
  const folded = atStart && !wide;
  // The kind of the draft is known with its second line: until then what comes next is as faint as the line itself.
  const next = who ? t('next', { name: who }) : t('nextNobody');
  const isKnown = lines.length > 1 || ahead.length === 0;
  return (
    <div className={s.sheet} role="region" aria-label={title} data-feed-sheet="">
      <div className={s.top}>
        <span className={s.kind}><SignText sign={{ icon: 'file' }}>{title}</SignText>{ahead.length > 0 && <span className={s.writes}>{t('sheetWrites')}</span>}</span>
        {empty ? null : folded && places.length > 0
          ? <span className={s.kind}><InfoTip subject={title} title={next} text={places.join(' · ')}>{t('example')}</InfoTip></span>
          : atStart ? <span className={s.kind}>{t('example')}</span>
          : <Tag><span className={s.example}>{t('example')}</span></Tag>}
      </div>
      <div className={s.hold}>
        <div className={s.words}>
          {empty && <span className={s.empty}>{t('empty')}</span>}
          {lines.map((line, i) => (
            <p key={`${i}-${line}`} className={i === 0 ? s.title : s.line}>
              <span className={s.written} data-fresh={ahead.length > 0 && i === lines.length - 1 ? '' : undefined} data-literal="">{line}</span>
            </p>
          ))}
          {ahead.map((line, i) => (
            <p key={`ahead-${lines.length + i}`} className={lines.length + i === 0 ? s.title : s.line} aria-hidden="true">
              <span className={s.ahead}>
                {i === 0 && !who && <Asker />}
                <SignText sign={i === 0 && who ? { bot: who } : undefined}><span data-literal="">{line}</span></SignText>
              </span>
            </p>
          ))}
          <SrOnly>{ahead.length > 0 ? t('sheetWrites') : ''}</SrOnly>
        </div>
        {ways.map((way, n) => (
          <div key={`${n}-${way[0]?.join() ?? ''}`}className={`${s.words} ${s.unseen}`} aria-hidden="true" inert>
            {way.map((texts, i) => <div key={texts.join()} className={s.either}>{texts.map((x) => <p key={x} className={i === 0 ? s.title : s.line} data-literal="">{x}</p>)}</div>)}
          </div>
        ))}
      </div>
      {!folded && places.length > 0 && (
        <div className={s.next} data-faint={isKnown ? undefined : ''} aria-hidden={isKnown ? undefined : true}>
          <span className={s.nextTitle}>{next}</span>
          <ul className={s.places}>
            {places.map((p) => <li key={p} className={s.place}>{p}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}
