// A radio label picks the card. Fields inside its detail keep their own focus and arrow keys.
import { useId, type ReactNode } from 'react';
import { Icon, type IconName } from '../icons';
import { useFieldLock } from './lock';
import s from './ChoiceCards.module.css';

/** A selectable card with optional supporting text and a revealed form. */
export interface ChoiceCard<V extends string = string> {
  /** Stable id returned to the parent. */
  value: V;
  /** Choice name, followed by an optional current-state flag. */
  name: string;
  flag?: ReactNode;
  icon?: IconName;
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
}

/** Show mutually exclusive choices with the selected fields inside their card. */
export function ChoiceCards<V extends string>({ label, value, onChange, isDisabled, options }: ChoiceCardsProps<V>) {
  const id = useId();
  const locked = useFieldLock(isDisabled);
  return (
    <div role="radiogroup" aria-label={label} aria-disabled={locked || undefined} className={s.choices}>
      {options.map((o, index) => {
        const base = id + index;
        const description = [o.flag != null && base + '-flag', o.line && base + '-line', o.cue != null && base + '-cue'].filter(Boolean).join(' ');
        const selected = o.value === value;
        const disabled = locked || o.isDisabled;
        return (
          <div key={o.value} className={s.choice} data-choice={o.value} data-selected={selected ? '' : undefined} data-disabled={disabled ? '' : undefined}>
            <label className={s.head}>
              <input type="radio" aria-label={o.name} aria-describedby={description || undefined} name={id} value={o.value} checked={selected} disabled={disabled} onChange={() => onChange(o.value)} />
              {o.icon && <span className={s.mark} aria-hidden="true"><Icon name={o.icon} /></span>}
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
  );
}
