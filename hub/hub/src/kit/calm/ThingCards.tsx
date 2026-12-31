// A few things side by side, a stepped card each: its mark, its name, one state, a quiet line, and one button at the foot. The last
// card may run over the whole width (add one more). For many things take a table, for a choice take Doors.
import { useId, type ReactNode } from 'react';
import look from '../look/look.module.css';
import s from './ThingCards.module.css';

/** The head of such a place: the title, one quiet line, and what is for all of them at the end. */
export function PlaceHead({ id, title, help, line, end }: { id: string; title: string; /** A HelpPop, right beside the title. */ help?: ReactNode; line: string; end?: ReactNode }) {
  return (
    <header className={s.head}>
      <div className={s.headWords}><div className={s.titleRow}><h2 id={id}>{title}</h2>{help}</div><p>{line}</p></div>
      <div className={s.headEnd}>{end}</div>
    </header>
  );
}

/** The place itself: its head, notices if there are any, then the cards. */
export function CardPlace({ id, labelledBy, notices, head, children }: { id: string; labelledBy: string; notices?: ReactNode; head: ReactNode; children: ReactNode }) {
  return <section id={id} className={s.place} aria-labelledby={labelledBy}>{head}{notices && <div className={s.notices}>{notices}</div>}{children}</section>;
}

export function ThingCards({ label, children }: { label: string; children: ReactNode }) {
  return <ul className={s.cards} aria-label={label}>{children}</ul>;
}

export interface ThingCardProps {
  mark: ReactNode;
  /** Its other actions, a menu at the top. */
  menu?: ReactNode;
  name: string;
  /** Who it is where it lives (an @name, a workspace): name and this then stand beside the mark. */
  who?: ReactNode;
  state?: ReactNode;
  /** A quiet line: who uses it, what it takes. */
  line?: ReactNode;
  /** What it waits for, when that doesn't stop it. */
  wait?: ReactNode;
  /** The last quiet line: that there is more in the menu. */
  more?: string | undefined;
  action: ReactNode;
  /** Names the card for tests: data-app-card, data-free-app. */
  data?: Record<`data-${string}`, string>;
}

export function ThingCard({ mark, menu, name, who, state, line, wait, more, action, data }: ThingCardProps) {
  return (
    <li className={`${look.surface} ${s.card}`} {...data}>
      <div className={s.top}>{mark}{who !== undefined && <div className={s.who}><h3 className={s.name}>{name}</h3><p>{who}</p></div>}{menu}</div>
      {who === undefined && <h3 className={s.name}>{name}</h3>}
      {state && <p className={s.state}>{state}</p>}
      {line && <p className={s.uses}>{line}</p>}
      {wait && <p className={s.wait}>{wait}</p>}
      {more && <p className={s.uses}>{more}</p>}
      <div className={s.go}>{action}</div>
    </li>
  );
}

/** Right under the cards: what one asks before pressing, each with its answer in a few words. */
export function CardFacts({ facts }: { facts: readonly { id: string; name: string; say: string }[] }) {
  return <dl className={s.facts}>{facts.map((f) => <div key={f.id}><dt>{f.name}</dt><dd>{f.say}</dd></div>)}</dl>;
}

export interface PicturePart { id: string; /** A Drawing at its usual size. */ picture: ReactNode; name: string; line: string }

/** Under the cards of a place that is still empty: what it is good for, in a few parts with a picture each. Nothing to press, and no
 *  edge of its own, so the cards stay the first thing to press; its columns are theirs. With an `example` (a drawing of it at work)
 *  that takes the first column, and the parts stand beside it, one under the other. */
export function PictureParts({ title, items, example }: { title: string; items: readonly PicturePart[]; example?: ReactNode }) {
  const id = useId();
  return (
    <div className={s.parts} data-picture-parts="" data-example={example ? '' : undefined}>
      <h3 id={id} className={s.name}>{title}</h3>
      {example && <div className={s.example}>{example}</div>}
      <ul className={s.partList} aria-labelledby={id}>
        {items.map((x) => (
          <li key={x.id} className={s.part}>
            <span className={s.partPicture}>{x.picture}</span>
            <div className={s.partWords}><h4>{x.name}</h4><p className={s.uses}>{x.line}</p></div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface WideCardItem<K extends string> { id: K; mark: ReactNode; name: string; label: string }

/** The last card, over the whole width: what it is for, then a button each. */
export function WideCard<K extends string>({ title, line, items, onPick, more }: { title: string; line: string; items: readonly WideCardItem<K>[]; onPick: (id: K) => void; more?: ReactNode }) {
  return (
    <li className={`${look.surface} ${s.card} ${s.wide}`}>
      <div className={s.wideWords}><h3 className={s.name}>{title}</h3><p className={s.uses}>{line}</p></div>
      <ul className={s.kinds}>
        {items.map((x) => (
          <li key={x.id} data-free-app={x.id}>
            <button type="button" className={s.kind} aria-label={x.label} onClick={() => onPick(x.id)}>{x.mark}<span>{x.name}</span></button>
          </li>
        ))}
        {more && <li>{more}</li>}
      </ul>
    </li>
  );
}
