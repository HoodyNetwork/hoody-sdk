// A short form in a window: every question at once, a short name over its field, usual answers beside each other, a switch for yes or no.
// Its parts in one column, 20 apart:
//   <ShortForm>
//     <ShortField label={t('site')}><TextField aria-label={t('site')} ... /></ShortField>
//     <ShortField label={t('when')} tip={t('when.tip')}><ShortPick label={t('when')} options={times} value={v} onChange={set} /></ShortField>
//     <ShortSwitch label={t('changed')} isOn={on} onChange={setOn} />
//     <ShortPair><ShortField ... /><ShortField ... /></ShortPair>       two beside each other, below each other on a phone
//   </ShortForm>
// Around it, where a window has two ways to begin: ShortWays, ShortShelf (figures to choose from), ShortAsk (one large question with small
// pickers on its box), ShortTurn (the ways out above a form), ShortBase with ShortMore (the foot) and ShortSight (after the press).
// What it tells instead of asks, and the name over a small choice: told.tsx.
export * from './told';
import { type KeyboardEvent, type ReactNode, useId } from 'react';
import { BareButton } from '../controls/BareButton';
import { cx } from '../controls/Button';
import { Switch } from '../forms/fields';
import { PixelSign } from '../PixelSign';
import { Icon } from '../icons';
import { Term } from '../look/parts';
import { PickTiles, type PickTilesProps } from '../pick';
import s from './shortform.module.css';

export const ShortForm = ({ children }: { children: ReactNode }) => <div className={s.form}>{children}</div>;
export const ShortPair = ({ children }: { children: ReactNode }) => <div className={s.pair}>{children}</div>;

export interface ShortFieldProps {
  /** Short: "Which page?". The field inside says it itself; here it is only drawn. */
  label: string;
  /** What the short name leaves open, on its name. */
  tip?: string | undefined;
  /** The word "optional" in the page's language, for a field that can stay empty. */
  optional?: string | undefined;
  note?: ReactNode;
  /** Only for a field that doesn't draw its own error (a TextField does). */
  error?: string | undefined;
  children: ReactNode;
}

export function ShortField({ label, tip, optional, note, error, children }: ShortFieldProps) {
  return (
    <div className={s.field}>
      <span className={s.label}>{tip ? <Term tip={tip}>{label}</Term> : label}{optional ? <> <span className={s.optional}>{optional}</span></> : null}</span>
      {children}
      {note ? <p className={s.line}>{note}</p> : null}
      {error ? <p className={s.error} role="alert">{error}</p> : null}
    </div>
  );
}

/** The usual answers beside each other, each as wide as its words. */
export const ShortPick = <V extends string>({ className, ...rest }: PickTilesProps<V>) => <PickTiles {...rest} className={cx(s.times, className)} />;

export function ShortSwitch({ label, isOn, onChange }: { label: string; isOn: boolean; onChange: (on: boolean) => void }) {
  const id = useId();
  return (
    <div className={cx(s.label, s.onOff)}>
      <span id={id}>{label}</span>
      <Switch labelledBy={id} isSelected={isOn} onChange={onChange} />
    </div>
  );
}

export interface ShortFact {
  label: string;
  tip?: string | undefined;
  /** Several lines, or one answer. */
  value: ReactNode | readonly string[];
}

export const ShortFacts = ({ facts }: { facts: readonly ShortFact[] }) => (
  <dl className={s.facts}>
    {facts.map((f) => <div key={f.label}><dt>{f.tip ? <Term tip={f.tip}>{f.label}</Term> : f.label}</dt><dd>{Array.isArray(f.value) ? f.value.map((l: string) => <p key={l}>{l}</p>) : f.value as ReactNode}</dd></div>)}
  </dl>
);

export interface ShortWay<V extends string> {
  id: V;
  /** 32 px. */
  picture: ReactNode;
  name: string;
  line: string;
}

/** Two ways to begin. The arrow keys change the choice, as in every group of radios. */
export function ShortWays<V extends string>({ label, ways, value, onChange, isDisabled = false, focus = false }: { label: string; ways: readonly ShortWay<V>[]; value: V; onChange: (way: V) => void; isDisabled?: boolean; /** It came by a press on this choice: the keyboard stays there. */ focus?: boolean }) {
  const name = useId();
  return (
    <div className={s.ways} role="radiogroup" aria-label={label}>
      {ways.map((w) => (
        <label key={w.id} className={s.way} data-on={value === w.id ? '' : undefined}>
          <input type="radio" name={name} value={w.id} checked={value === w.id} disabled={isDisabled} autoFocus={focus && value === w.id} onChange={() => onChange(w.id)} aria-label={w.name} aria-describedby={`${name}-${w.id}`} />
          {w.picture}
          <span className={s.wayWords}><b>{w.name}</b><span id={`${name}-${w.id}`}>{w.line}</span></span>
          <span className={s.ring} aria-hidden="true">{value === w.id ? <Icon name="check" size="sm" /> : null}</span>
        </label>
      ))}
    </div>
  );
}

export interface ShortStand {
  id: string;
  /** 64 px; on a phone it is drawn at 32. */
  picture: ReactNode;
  name: string;
  /** Two or three words. */
  line: string;
  /** The whole sentence, on hover and for a screen reader. */
  tip: string;
}

/** Figures on a shelf, each one press. The arrow keys walk along it. */
export function ShortShelf({ label, items, onPick }: { label: string; items: readonly ShortStand[]; onPick: (id: string) => void }) {
  const id = useId();
  const walk = (e: KeyboardEvent<HTMLDivElement>) => {
    const all = [...e.currentTarget.querySelectorAll('button')];
    const at = all.findIndex((b) => b === e.target);
    const row = all.filter((b) => b.offsetTop === all[0]?.offsetTop).length || 1;
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: row, ArrowUp: -row }[e.key];
    if (at < 0 || step === undefined) return;
    e.preventDefault();
    all[at + step]?.focus();
  };
  return (
    // eslint-disable-next-line jsx-a11y/interactive-supports-focus -- the figures in it take the focus; the arrows only move between them
    <div className={s.shelf} role="group" aria-label={label} onKeyDown={walk}>
      {items.map((x) => (
        <button key={x.id} type="button" className={s.stand} title={x.tip} aria-label={x.name} aria-describedby={`${id}-${x.id}`} onClick={() => onPick(x.id)}>
          {x.picture}<b>{x.name}</b><span>{x.line}</span><span id={`${id}-${x.id}`} hidden>{x.tip}</span>
        </button>
      ))}
    </div>
  );
}

/** The one large question of a form. `edge`: small pickers (size toolbar) on the lower edge of the same box. `error` stands under the
 *  box, with `way` past it beside it. */
export const ShortAsk = ({ label, edge, error, way, children }: { label: string; edge: ReactNode; error?: string | undefined; way?: ReactNode; children: ReactNode }) => (
  <div className={s.field}>
    <p className={s.ask} aria-hidden="true">{label}</p>
    <div className={s.box} data-wrong={error ? '' : undefined}>{children}<div className={s.edge}>{edge}</div></div>
    {error ? <div className={s.turn}><p className={s.error} role="alert">{error}</p>{way}</div> : null}
  </div>
);

/** After the press: who starts work, and under it how far it is. */
export const ShortSight = ({ picture, title, line, still = false, children }: { picture: ReactNode; title: string; line?: string | undefined; /** Nothing goes on any more: the figure stands. */ still?: boolean; children?: ReactNode }) => (
  <div className={s.sight} role="status"><div className={still ? undefined : s.works}>{picture}</div><h3>{title}</h3>{line ? <p>{line}</p> : null}{children ? <div className={s.goes}>{children}</div> : null}</div>
);

/** The ways out above a form, one at each end. `quiet`: without lines, where the form's own first words matter more. */
export const ShortTurn = ({ quiet = false, children }: { quiet?: boolean; children: ReactNode }) => <div className={cx(s.turn, quiet && s.quiet)}>{children}</div>;

/** A window's foot: what is said and the small pickers (`set`), each on a line of its own, then "More" at the start and the button at the end. */
export const ShortBase = ({ said, set, start, children }: { said?: ReactNode; set?: ReactNode; start?: ReactNode; children: ReactNode }) => (
  <div className={s.base}><div className={s.said}>{said}</div>{set ? <div className={s.set}>{set}</div> : null}<div className={s.baseStart}>{start}</div>{children}</div>
);

/** "More" in the foot: it unfolds a part of the form above (`controls`: that part's id). `rights`: beside it, in a few quiet words, what the
 *  new thing may do; a press leads to where that is set or told. */
export const ShortMore = ({ label, isOpen, controls, onPress, rights }: { label: string; isOpen: boolean; controls: string; onPress: () => void; rights?: { text: string; name: string; onPress: () => void } }) => (
  <div className={s.moreAndRights}>
    <BareButton className={s.more} aria-expanded={isOpen} aria-controls={controls} onClick={onPress}>{label}<Icon name="chevron-down" size="sm" /></BareButton>
    {rights ? <BareButton className={cx(s.more, s.rights)} aria-label={rights.name} onClick={rights.onPress}><PixelSign name="shield" size={16} />{rights.text}</BareButton> : null}
  </div>
);

/** What "More" unfolds: the rest of the form under a line. */
export const ShortRest = ({ id, label, children }: { id: string; label: string; children: ReactNode }) => <section id={id} aria-label={label} className={cx(s.form, s.rest)}>{children}</section>;
