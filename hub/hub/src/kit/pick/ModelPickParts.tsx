// What ModelPick draws beside the list itself: the four providers on top, the filters, the choices of one row, the foot. ModelPick decides what they
// say and do; the terminal has its own drawing of the same parts (ModelPickParts.term.tsx).
import { useEffect, useRef } from 'react';
import { BareButton } from '../controls/BareButton';
import { cx } from '../controls/Button';
import { Icon } from '../icons';
import { ProviderMark } from '../pickers/ProviderMark';
import s from './Pick.module.css';

export interface MakerButton { id: string; mark: string; name: string; says: string; /** It says "Sign in", and a press goes there. */ connect: boolean; on: boolean; onPress: () => void }
/** A few values of which one holds: the thinking level, the version. */
export interface PartChoice { key: string; label: string; on: boolean; onPress: () => void }
export interface PartChoices { label: string; options: PartChoice[]; line?: string | undefined }

export function Makers({ label, makers, said }: { label: string; makers: readonly MakerButton[]; said?: string | undefined }) {
  return (
    <>
      <div className={s.makers} role="group" aria-label={label}>
        {makers.map((m) => (
          <button key={m.id} type="button" className={s.maker} aria-pressed={m.on} onClick={m.onPress}>
            <ProviderMark id={m.mark} name={m.name} size="md" />
            <span className={s.makerWords}><b>{m.name}</b>{m.says ? <>{' '}<span className={cx(m.connect && s.connect)}>{m.says}</span></> : null}</span>
          </button>
        ))}
      </div>
      {said ? <p className={s.said} role="status">{said}</p> : null}
    </>
  );
}

export interface ModelFiltersProps {
  /** "Filters". */
  label: string;
  /** How many are on. */
  count: number;
  isOpen: boolean;
  onOpen: (open: boolean) => void;
  groups: readonly PartChoices[];
  /** "12 of 340 models", while a filter is on. */
  said?: string | undefined;
  clear: { label: string; onPress: () => void };
}

/** The filters of the full list: one quiet line. The choices take the list's place (ModelFilterChoices), a window has no room for both. */
export function ModelFilters({ label, count, isOpen, onOpen, said, clear }: ModelFiltersProps) {
  const button = useRef<HTMLButtonElement>(null);
  return (
    <div className={s.filterLine}>
      <BareButton ref={button} className={s.quiet} aria-expanded={isOpen} onClick={() => onOpen(!isOpen)}>
        <Icon name="filter" size="sm" /><span>{count ? `${label} (${count})` : label}</span>
      </BareButton>
      <span className={s.filterSaid} role="status">{said ?? ''}</span>
      {/* The button goes away with its press: the keyboard goes on at the one that stays. */}
      {count ? <BareButton className={s.quiet} onClick={() => { button.current?.focus(); clear.onPress(); }}>{clear.label}</BareButton> : null}
    </div>
  );
}

/** What can be chosen, in the place of the list. "Done" in the foot leads back to it. */
export function ModelFilterChoices({ label, groups }: { label: string; groups: readonly PartChoices[] }) {
  return <div className={s.filters} role="group" aria-label={label}>{groups.map((g) => <Group key={g.label} of={g} />)}</div>;
}

export interface RowChoicesProps {
  levels: PartChoices | null;
  /** Instead of the levels: the model has none. */
  none?: string | undefined;
  version: PartChoices | null;
  star: { on: boolean; name: string; label: string; onPress: () => void };
}

const Group = ({ of, wide = false }: { of: PartChoices; wide?: boolean }) => (
  <fieldset className={cx(s.levels, wide && s.versions)}>
    <legend>{of.label}</legend>
    {of.options.map((o) => <button key={o.key} type="button" className={s.level} aria-pressed={o.on} onClick={o.onPress}>{o.label}</button>)}
    {of.line ? <span className={s.levelLine}>{of.line}</span> : null}
  </fieldset>
);

/** What one model can be set to, in its own row. */
export function RowChoices({ levels, none, version, star }: RowChoicesProps) {
  return (
    <div className={s.choices}>
      {levels ? <Group of={levels} /> : none ? <p className={s.levelLine}>{none}</p> : null}
      {version ? <Group of={version} wide /> : null}
      <button type="button" className={s.star} aria-pressed={star.on} aria-label={star.name} onClick={star.onPress}>
        <Icon name={star.on ? 'star-filled' : 'star'} size="sm" /><span>{star.label}</span>
      </button>
    </div>
  );
}

export interface ModelFootProps {
  /** A model of another place is marked: why, and the one press that goes on with it. */
  onward: { key: string; why: string; label: string; onPress: () => void } | null;
  connect: { label: string; onPress: () => void } | null;
  /** The filters stand in the list's place: the press that shows the list. */
  done?: { label: string; onPress: () => void } | null | undefined;
  /** The other list ("All models", or back): Pick draws it on the web. */
  turn: { label: string; note?: string; onPress: () => void };
  /** The held model's own choices, for a list whose rows have no side. */
  chosen: RowChoicesProps | null;
}

export function ModelFoot({ onward, connect, done }: ModelFootProps) {
  if (done) return <button type="button" className={s.done} onClick={done.onPress}>{done.label}</button>;
  if (onward) return <Onward key={onward.key} why={onward.why} label={onward.label} onPress={onward.onPress} />;
  return connect ? <BareButton className={s.quiet} onClick={connect.onPress}>{connect.label}</BareButton> : null;
}

/** The one press that goes on with a model of another place. The keyboard is on it as soon as the model is marked. */
function Onward({ why, label, onPress }: { why: string; label: string; onPress: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return <span className={s.onward} role="group"><span role="status">{why}</span><button ref={ref} type="button" className={s.done} onClick={onPress}>{label}</button></span>;
}
