// A thing as a spec sheet, for a narrow column beside what belongs to it: its picture and name as the head, what is wrong with it
// (each with the one step out of it), then one line for each fact, the words at the left and the figures on one edge at the right.
// What can fill up has its bar in the line under it.
import type { CSSProperties, ReactNode } from 'react';
import { Lamp } from '../chat/Lamp';
import { Button, LinkButton } from '../controls/Button';
import { SrOnly } from '../data/Display';
import s from './SpecSheet.module.css';

export interface SpecProblem {
  id: string;
  tone: 'warn' | 'danger';
  title: string;
  line?: string | undefined;
  /** Its one step: a place to go, or something to press. */
  step?: { label: string; href?: string; onPress?: () => void } | undefined;
}
export interface SpecFact {
  id: string;
  label: string;
  value: string;
  /** Said quietly before the value (a price before its date). */
  before?: string | undefined;
  /** How full it is, 0 to 100, where it can fill up and that is known. */
  full?: number | undefined;
  /** What the bar shows, for a screen reader, where the value does not say it. */
  spoken?: string | undefined;
  /** A line of its own where two stand side by side (on a phone). */
  own?: boolean;
}

export function SpecSheet({ picture, title, about, problems = [], facts, notes = [], small = false }: {
  picture?: ReactNode;
  /** Its name, as the heading the page gives it. */
  title: ReactNode;
  /** Where it stands and what it is, under its name. */
  about?: ReactNode;
  problems?: readonly SpecProblem[];
  facts: readonly SpecFact[];
  notes?: readonly string[];
  /** The picture small, for a place where little stands beside the sheet. */
  small?: boolean;
}) {
  return (
    <div className={s.sheet} data-small={small || undefined}>
      <div className={s.head}>
        {picture ? <span className={s.picture} aria-hidden="true">{picture}</span> : null}
        <div className={s.name}>{title}{about ? <span className={s.about}>{about}</span> : null}</div>
      </div>
      {problems.map((p) => (
        <div key={p.id} className={s.problem} data-tone={p.tone}>
          <Lamp state={p.tone === 'danger' ? 'failed' : 'needs'} />
          <div className={s.words}><strong>{p.title}</strong>{p.line ? <span>{p.line}</span> : null}</div>
          {p.step ? <span className={s.step}>{p.step.href ? <LinkButton literal size="sm" variant="secondary" chip={false} href={p.step.href}>{p.step.label}</LinkButton>
            : <Button literal size="sm" variant="secondary" chip={false} onPress={p.step.onPress}>{p.step.label}</Button>}</span> : null}
        </div>
      ))}
      {facts.length ? (
        <dl className={s.facts}>
          {facts.map((f) => (
            <div key={f.id} style={f.full === undefined ? undefined : { '--full': `${f.full}%` } as CSSProperties} data-level={f.full === undefined ? undefined : f.full >= 90 ? 'high' : 'ok'} data-own={f.own || undefined}>
              <dt>{f.label}</dt><dd>{f.before ? <><span>{f.before}</span>{' '}</> : null}{f.value}{f.spoken ? <SrOnly> {f.spoken}</SrOnly> : null}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {notes.length ? <p className={s.notes}>{notes.map((n) => <span key={n}>{n}</span>)}</p> : null}
    </div>
  );
}
