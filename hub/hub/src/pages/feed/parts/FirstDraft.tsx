// The draft beside the questions of a new Feed, and beside its Start: a sheet on which every tap writes its words. What is not
// answered yet stands there faint, as the answer under the mouse would write it (else the first one), so one sees at once what the
// questions lead to. Whoever asks stands with its mark at the line that comes, as a writer's cursor does.
// The page writes all of it, no model does, and it says that it is an example.
import { Button, Icon, SrOnly, Tag, useStrings } from '@kit';
import pageStrings from '../strings.en.json';
import strings from './First.strings.en.json';
import s from './First.module.css';
import { Mark } from './Mark';

/** Who asks where there is no Bot yet: the product itself, by its name. */
export const NOBODY = 'Hoody';

/** Who asks: a Bot by its mark, and Hoody itself where there is no Bot yet. */
export function Asker({ bot }: { bot: string }) {
  return bot ? <Mark name={bot} /> : <span className={s.hoody}><Icon name="logo" /></span>;
}

export interface FirstDraftProps {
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

export function FirstDraft({ lines, ahead = [], places, who, ways = [] }: FirstDraftProps) {
  const t = useStrings(strings);
  const tt = useStrings(pageStrings);
  // The kind of the draft is known with its second line: until then what comes next is as faint as the line itself.
  const isKnown = lines.length > 1 || ahead.length === 0;
  return (
    <div className={s.sheet} role="region" aria-label={t('sheet')} data-feed-sheet="">
      <div className={s.top}>
        <span className={s.kind}><Icon name="file" />{t('sheet')}{ahead.length > 0 && <span className={s.writes}>{t('sheetWrites')}</span>}</span>
        <Tag><span className={s.example}>{t('example')}</span></Tag>
      </div>
      <div className={s.hold}>
        <div className={s.words}>
          {lines.map((line, i) => (
            <p key={`${i}-${line}`} className={i === 0 ? s.title : s.line}>
              <span className={s.written} data-fresh={ahead.length > 0 && i === lines.length - 1 ? '' : undefined} data-literal="">{line}</span>
            </p>
          ))}
          {ahead.map((line, i) => (
            <p key={`ahead-${lines.length + i}`} className={lines.length + i === 0 ? s.title : s.line} aria-hidden="true">
              <span className={s.ahead}>{i === 0 && <Asker bot={who} />}<span data-literal="">{line}</span></span>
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
      {places.length > 0 && (
        <div className={s.next} data-faint={isKnown ? undefined : ''} aria-hidden={isKnown ? undefined : true}>
          <span className={s.nextTitle}>{who ? t('next', { name: who }) : t('nextNobody')}</span>
          <ul className={s.places}>
            {places.map((p) => <li key={p} className={s.place}>{p}</li>)}
          </ul>
        </div>
      )}
      {/* Where a draft goes in the end, and by whose press. The button is the finished draft's, only drawn here: it cannot be pressed. */}
      {places.length > 0 && (
        <div className={s.put} data-feed-put="">
          <span>{t('into')}</span>
          <SrOnly>{tt('made.put')}</SrOnly>
          <span className={s.putIn} aria-hidden="true" inert><Button size="sm" chip={false}>{tt('made.put')}</Button></span>
        </div>
      )}
    </div>
  );
}
