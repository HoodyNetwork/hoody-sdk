// RadioGroup: 2 to 5 choices worth seeing at once, one picked. An option can reveal its own fields under it while
// it is picked. For more choices, or where the list need not show, use Select.
import { type CSSProperties, type KeyboardEvent, useId, useRef } from 'react';
import { useContainerNarrow } from '../media';
import { Radio, RadioGroup as AriaRadioGroup } from 'react-aria-components';
import { cx } from '../controls/Button';
import { Tag } from '../data/Display';
import { MenuSign } from '../overlays/MenuSign';
import { type FieldChrome } from './fields';
import f from './fields.module.css';
import { useFieldLock } from './lock';
import s from './more.module.css';
import type { Option } from './Select';
import { describedProps } from './described';
import { pageErrorProps } from './pageError';
import { FieldLabel, FieldNotes } from './FieldShell';
import { CardPicture, cardPictures } from './CardPicture';

export interface RadioGroupProps<V extends string> extends FieldChrome {
  /** The group's name when it has no `label` of its own (a SettingRow row names it: pass the row's label id). */
  'aria-label'?: string;
  'aria-labelledby'?: string;
  /** Joined with the group's own description and error. */
  'aria-describedby'?: string;
  /** Available choices in display order. */
  options: readonly Option<V>[];
  /** Current controlled value. */
  value: V | undefined;
  /** Receive the next value after a user edit. */
  onChange: (value: V) => void;
  /** Cards side by side (plan pickers) instead of one under the other. Both have the chosen card's look: no dots. */
  variant?: 'list' | 'cards';
  /** Direction of the option list. */
  orientation?: 'vertical' | 'horizontal';
  /** Two columns, rows aligned, where the group has room for them; one column where it is narrow. For a long list of
   *  short choices. */
  columns?: 2;
  /** A default with explanatory text can occupy both card columns. */
  fullRow?: V;
  /** Paired cards only. Keep the row together before showing the selected option's fields. */
  revealAfterRow?: boolean;
  /** Prevent interaction while keeping the control visible. */
  isDisabled?: boolean;
  /** Mark this field as required. */
  isRequired?: boolean;
  /** Terminal only: the arrow keys move without choosing, Enter and Space choose (ChoiceCards, AccountCards). */
  arrowsMove?: boolean;
  /** Terminal only: an option's description stands beside its label where it fits (ChoiceCards). */
  lineBeside?: boolean;
}

/** React Aria's radio group moves the selection on every arrow key inside it. A revealed field keeps its arrows (caret,
 *  its own list) by stopping them before they reach the group. */
function keepArrowsInReveal(e: KeyboardEvent<HTMLDivElement>) {
  if (e.key.startsWith('Arrow')) e.stopPropagation();
}

/** Choose one enabled option and reveal its related fields. */
export function RadioGroup<V extends string>({ label, description, errorMessage, className, options, value, onChange, variant = 'list', orientation, columns, fullRow, revealAfterRow, ...rest }: RadioGroupProps<V>) {
  const isDisabled = useFieldLock(rest.isDisabled);
  const grid = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const paired = revealAfterRow && variant === 'cards' && columns === 2;
  const narrow = useContainerNarrow(480, grid);
  const selected = options.findIndex((o) => o.value === value);
  const open = options[selected];
  // Large cards show a picture each, or none of them does.
  const pictures = variant === 'cards' ? cardPictures(options) : null;
  // A full-width choice closes the preceding row and starts a fresh pair after it.
  const wide = options.findIndex((o) => o.value === fullRow);
  const first = wide < selected ? wide + 1 : 0;
  const pairStart = paired && !narrow && selected !== wide && (selected - first) % 2 === 0;
  const after = pairStart && options[selected + 1] && selected + 1 !== wide ? selected + 1 : selected;
  return (
    <AriaRadioGroup
      {...rest}
      {...describedProps(description)}
      isDisabled={isDisabled}
      value={value ?? null}
      onChange={(v) => onChange(v as V)}
      orientation={orientation ?? (variant === 'cards' ? 'horizontal' : 'vertical')}
      isInvalid={errorMessage ? true : undefined}
      {...pageErrorProps(errorMessage)}
      className={cx(f.field, variant === 'cards' && columns === 2 && s.panelCards, className)}
    >
      <FieldLabel>{label}</FieldLabel>
      {/* Cards: the option count bounds the columns, so an open reveal (a full row of its own) never adds empty ones. */}
      <div
        ref={paired ? grid : undefined}
        className={cx(s.radios, variant === 'cards' && s.radioCards, columns === 2 && variant !== 'cards' && s.cols2)}
        style={variant === 'cards' ? ({ ['--radio-cards' as string]: options.length } as CSSProperties) : undefined}
      >
        {options.map((o) => (
          <Radio key={o.value} value={o.value} data-wide={o.value === fullRow || undefined} isDisabled={o.isDisabled} className={cx(s.radio, s.radioCard)} data-pictured={pictures ? '' : undefined}>
            <span className={s.radioDot} aria-hidden="true" />
            {pictures?.[options.indexOf(o)] && <CardPicture of={pictures[options.indexOf(o)]!} />}
            <span className={s.optionText}>
              {o.aside ? (
                // Keep both facts inside the label. Cards stack the aside and lists align it to the end.
                <span className={s.optionMain}>
                  <span className={s.optionLabel} id={paired && o.value === value ? titleId : undefined}>
                    {o.icon && !pictures && <MenuSign icon={o.icon} />}
                    {o.label}
                  </span>
                  <span className={s.optionAside} data-option-aside="">
                    <span className={s.optionAsideText}>{o.aside.text}</span>
                    {o.aside.tag ? <Tag tone="ok">{o.aside.tag}</Tag> : null}
                  </span>
                </span>
              ) : (
                <span className={s.optionLabel} id={paired && o.value === value ? titleId : undefined}>
                  {o.icon && !pictures && <MenuSign icon={o.icon} />}
                  {o.label}
                </span>
              )}
              {o.description && <span className={s.optionDesc}>{o.description}</span>}
            </span>
          </Radio>
        )).flatMap((radio, i) => {
          const o = open;
          if (!o?.reveal || i !== after) return [radio];
          return [
            radio,
            // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the handler only keeps arrow keys from the radio group (keepArrowsInReveal); the controls inside take them
            <div key={`${o.value}-reveal`} role="group" aria-labelledby={paired ? titleId : undefined} className={s.radioReveal} onKeyDown={keepArrowsInReveal}>
              {o.reveal}
            </div>,
          ];
        })}
      </div>
      <FieldNotes description={description} errorMessage={errorMessage} />
    </AriaRadioGroup>
  );
}
