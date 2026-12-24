// Keep the full action as the radio's name even when the visible verb is shared by the group.
import { useId } from 'react';
import { Radio, RadioGroup } from 'react-aria-components';
import { cx } from '../controls/Button';
import { FieldLabel } from '../forms/FieldShell';
import f from '../forms/fields.module.css';
import { useFieldLock } from '../forms/lock';
import type { Option, RadioGroupProps } from '../forms/more';
import r from '../forms/more.module.css';
import { Icon } from '../icons';
import s from './ModelChooser.module.css';

type Props<V extends string> = Pick<RadioGroupProps<V>, 'label' | 'value' | 'onChange' | 'isDisabled'> & {
  /** The group's id: a caller can bring the person here. */
  id?: string;
  /** One line under the title. */
  help?: string;
  options: readonly (Option<V> & { title: string })[];
};

export function AccountCards<V extends string>({ id: groupId, label, help, options, value, onChange, isDisabled }: Props<V>) {
  const id = useId();
  return (
    <RadioGroup
      id={groupId}
      className={cx(f.field, s.accountGroup)}
      isDisabled={useFieldLock(isDisabled)}
      orientation="horizontal"
      aria-describedby={help ? `${id}-help` : undefined}
      value={value ?? null}
      onChange={(v) => onChange(v as V)}
    >
      <div className={s.accountHead}>
        <FieldLabel>{label}</FieldLabel>
        {/* Describes the group alone: as the field's own description React Aria would read it out again on every card. */}
        {help && <p id={`${id}-help`} className={f.description}>{help}</p>}
      </div>
      <div className={s.accountGrid}>
        {options.map((o) => (
          <Radio
            key={o.value}
            value={o.value}
            isDisabled={o.isDisabled}
            aria-label={o.label}
            aria-describedby={o.description ? `${id}-${o.value}` : undefined}
            className={cx(r.radio, r.radioCard, s.accountCard)}
          >
            <span className={r.radioDot} aria-hidden="true" />
            <span className={r.optionText}>
              <span className={cx(r.optionLabel, s.accountTitle)}>
                {o.icon && <Icon name={o.icon} size="sm" />}
                {o.title}
              </span>
              {o.description && <span className={r.optionDesc} id={`${id}-${o.value}`}>{o.description}</span>}
            </span>
          </Radio>
        ))}
      </div>
    </RadioGroup>
  );
}
