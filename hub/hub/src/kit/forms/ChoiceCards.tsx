// A radio label picks the card. Fields inside its detail keep their own focus and arrow keys.
import { useId, type ReactNode } from 'react';
import { Icon, type IconName } from '../icons';
import type { PixelSignName } from '../PixelSign';
import { CardPicture } from './CardPicture';
import { useFieldLock } from './lock';
import s from './ChoiceCards.module.css';

/** A selectable card with optional supporting text and a revealed form. */
export interface ChoiceCard<V extends string = string> {
  /** Stable id returned to the parent. */
  value: V;
  /** The same choice under another `value` later (what it stands for was only read then): with the same `row` it stays the same element,
   *  so a press or the focus that is on it is not lost. Unique in the list; default: `value`. In a browser only. */
  row?: string;
  /** Choice name, followed by an optional current-state flag. */
  name: string;
  flag?: ReactNode;
  icon?: IconName;
  /** A picture in the icon's place, for a few large cards; two names stand one before the other. Give it to all cards of a list or to none. */
  picture?: PixelSignName | readonly [PixelSignName, PixelSignName];
  /** One sentence explaining the effect of this option. */
  line?: string;
  /** Short, non-interactive hint at the end of the label. */
  cue?: ReactNode;
  /** Mounted outside the radio label only while selected. */
  detail?: ReactNode;
  /** Use the full width for a table or other wide detail. */
  detailWide?: boolean;
  isDisabled?: boolean;
}

/** The parent owns the chosen value. The form lock also disables selection. */
export interface ChoiceCardsProps<V extends string> {
  /** Accessible group name. */
  label: string;
  /** Available choices in display order. */
  options: readonly ChoiceCard<V>[];
  /** Selected option, or undefined before the first choice. */
  value: V | undefined;
  /** Receive the next value after a user edit. */
  onChange: (value: V) => void;
  /** Lock the choice. Detail controls retain their own disabled states. */
  isDisabled?: boolean;
  /** One list in place of a stack of cards: a single frame, a hairline between the rows, and the chosen row's detail in it with
   *  no line of its own (a list of models). Look only. */
  joined?: boolean;
  /** Terminal only: the arrow keys move between the rows without choosing, for a list where a choice starts something (a sign-in);
   *  Enter and Space choose. In a browser the list around it does this itself (ModelRows). */
  arrowsMove?: boolean;
  /** Terminal, on a short screen (80x24): a card's line stands beside its name where it fits, so that every choice of a list is seen
   *  at once (ModelRows). */
  lineBeside?: boolean;
  /** Why the choice cannot stand (nothing chosen, or a choice that no longer works). Shows under the cards and describes them. */
  errorMessage?: string;
}

/** Show mutually exclusive choices with the selected fields inside their card. */
export function ChoiceCards<V extends string>({ label, value, onChange, isDisabled, options, joined = false, errorMessage }: ChoiceCardsProps<V>) {
  const id = useId();
  const locked = useFieldLock(isDisabled);
  return (
    <>
      <div role="radiogroup" aria-label={label} aria-describedby={errorMessage ? id + '-error' : undefined} aria-invalid={errorMessage ? true : undefined} aria-disabled={locked || undefined} className={s.choices} data-joined={joined || undefined}>
        {options.map((o, index) => {
          const base = id + index;
          const description = [o.flag != null && base + '-flag', o.line && base + '-line', o.cue != null && base + '-cue'].filter(Boolean).join(' ');
          const selected = o.value === value;
          const disabled = locked || o.isDisabled;
          return (
            <div key={o.row ?? o.value} className={s.choice} data-choice={o.value} data-selected={selected ? '' : undefined} data-disabled={disabled ? '' : undefined}>
              <label className={s.head}>
                <input type="radio" aria-label={o.name} aria-describedby={description || undefined} name={id} value={o.value} checked={selected} disabled={disabled} onChange={() => onChange(o.value)} />
                {o.picture ? <span className={s.mark} data-picture="" aria-hidden="true"><CardPicture of={o.picture} /></span>
                  : o.icon && <span className={s.mark} aria-hidden="true"><Icon name={o.icon} /></span>}
                <span className={s.text}>
                  <span className={s.name}>{o.name}{o.flag != null && <span id={base + '-flag'}>{o.flag}</span>}</span>
                  {o.line && <span id={base + '-line'} className={s.line}>{o.line}</span>}
                </span>
                {o.cue != null && <span id={base + '-cue'} className={s.cue}>{o.cue}</span>}
              </label>
              {selected && o.detail != null && (
                <div role="group" aria-label={o.name} className={s.detail} data-wide={o.detailWide || !o.icon || undefined}>
                  {o.detail}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {errorMessage ? <p id={id + '-error'} className={s.error} role="alert">{errorMessage}</p> : null}
    </>
  );
}
