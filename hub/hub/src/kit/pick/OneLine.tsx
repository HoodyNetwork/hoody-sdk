// The words of a computer, a server or a realm in a list, on one line: its name, how it is, and quiet at the end where it stands.
//   - One that runs has its dot alone: the word is read out and stands in the dot's tip. Every other state is a word too.
//   - Without room the city goes first and its flag stays; then the name is cut.
import type { ReactNode } from 'react';
import { cx } from '../controls/Button';
import { PickFlag } from './PickFlag';
import type { PickBit } from './pick.pure';
import s from './OneLine.module.css';

export function OneLine({ name, tag, bits = [] }: { name: ReactNode; tag?: string | undefined; bits?: readonly PickBit[] | undefined }) {
  const rest = bits.filter((b) => !b.tone), from = rest.findIndex((b) => !b.keep || b.flag);
  // What is kept and comes first stands by itself: a long name gives way to it, and is never under it.
  const kept = from < 0 ? rest : rest.slice(0, from), ends = from < 0 ? [] : rest.slice(from);
  const fact = (b: PickBit, i: number, own?: string) => <span key={i} className={cx(s.fact, b.keep && s.keep, own, !!b.mark && s.marked)}>{b.mark && <span className={s.drawn} aria-hidden="true">{b.mark}</span>}<bdi data-tip={b.text}>{b.text}</bdi>{' '}</span>;
  return (
    <span className={s.line} data-one-line="">
      <span className={s.name}>{typeof name === 'string' ? <bdi data-tip={name}>{name}</bdi> : name}{tag ? <>{' '}<span className={s.tag}>{tag}</span></> : null}</span>{' '}
      {bits.map((b) => (b.tone ? (
        <span key={b.text} className={s.state}>
          <span className={s.lamp} data-tip={b.tip ?? b.text} aria-hidden="true"><span className={s.dot} data-tone={b.tone} /></span>
          <bdi className={b.tone === 'ok' ? s.srOnly : undefined}>{b.text}</bdi>{' '}
        </span>
      ) : null))}
      {kept.map((b, i) => fact(b, i, s.kept))}
      {ends.length ? (
        <span className={s.ends}>
          {ends.map((b, i) => (b.flag
            ? <span key={i} className={s.place}><span className={s.flag} data-tip={b.text} aria-hidden="true"><PickFlag code={b.flag} /></span><bdi>{b.text}</bdi>{' '}</span>
            : fact(b, i)))}
        </span>
      ) : null}
    </span>
  );
}
