// The words of a computer, a server or a realm in a list, on one line: its name, how it is, and quiet at the end where it stands.
//   - One that runs has its dot alone: the word is read out and stands in the dot's tip. Every other state is a word too.
//   - Without room the city goes first and its flag stays; then the name is cut.
import type { ReactNode } from 'react';
import { cx } from '../controls/Button';
import { PickFlag } from './PickFlag';
import type { PickBit } from './pick.pure';
import s from './OneLine.module.css';

export function OneLine({ name, tag, bits = [] }: { name: ReactNode; tag?: string | undefined; bits?: readonly PickBit[] | undefined }) {
  const ends = bits.filter((b) => !b.tone);
  return (
    <span className={s.line} data-one-line="">
      <span className={s.name}>{typeof name === 'string' ? <bdi data-tip={name}>{name}</bdi> : name}{tag ? <>{' '}<span className={s.tag}>{tag}</span></> : null}</span>{' '}
      {bits.map((b) => (b.tone ? (
        <span key={b.text} className={s.state}>
          <span className={s.lamp} data-tip={b.tip ?? b.text} aria-hidden="true"><span className={s.dot} data-tone={b.tone} /></span>
          <bdi className={b.tone === 'ok' ? s.srOnly : undefined}>{b.text}</bdi>{' '}
        </span>
      ) : null))}
      {ends.length ? (
        <span className={s.ends}>
          {ends.map((b, i) => (b.flag
            ? <span key={i} className={s.place}><span className={s.flag} data-tip={b.text} aria-hidden="true"><PickFlag code={b.flag} /></span><bdi>{b.text}</bdi>{' '}</span>
            : <span key={i} className={cx(s.fact, b.keep && s.keep)}><bdi data-tip={b.text}>{b.text}</bdi>{' '}</span>))}
        </span>
      ) : null}
    </span>
  );
}
