// ColorPicker: the one kit colour field, for computers, realms and copies.
// One line: the ready colours as squares (a radio group: Tab reaches it, the arrow keys move the pick), then kit/pick's ColorPick for
// any other colour, where a code can also be typed. The vocabulary is the API's: a valid colour is sent as '#RRGGBB' in capitals; ''
// is no colour.
import { useId } from 'react';
import { Radio, RadioGroup } from 'react-aria-components';
import { cx } from '../controls/Button';
import { useStrings } from '../strings';
import { ColorPick } from '../pick/ColorPick';
import type { FieldChrome } from './fields';
import f from './fields.module.css';
import { useFieldLock } from './lock';
import { PRESET_COLORS } from './ColorPicker.pure';
import { normalizeHexColor } from './hexColor';
import { SR_ONLY } from '../controls/SrOnly';
import strings from './ColorPicker.strings.en.json';
import s from './ColorPicker.module.css';

export { PRESET_COLORS, randomPresetColor } from './ColorPicker.pure';
export { normalizeHexColor } from './hexColor';

export interface ColorPickerProps extends FieldChrome {
  /** Label that identifies this control. */
  label: string;
  /** The label names the swatches but is not drawn: the field sits in a row whose label column already names it. */
  labelHidden?: boolean;
  /** '#RRGGBB', '' for no colour; anything else shows as it is. */
  value: string;
  /** '#RRGGBB', '' when cleared, or a typed text that `accepts` takes. */
  onChange: (value: string) => void;
  /** Swatches offered; the API palette unless given. */
  presets?: readonly string[];
  /** Text that is not a hex colour but the caller takes as one (a CSS colour name, #RRGGBBAA): not flagged. */
  accepts?: (text: string) => boolean;
  /** Prevent interaction while keeping the control visible. */
  isDisabled?: boolean;
}

/** Choose a ready colour or any other. */
export function ColorPicker({ label, labelHidden, value, onChange, description, errorMessage, presets = PRESET_COLORS, accepts, isDisabled: disabledProp, className }: ColorPickerProps) {
  const t = useStrings(strings);
  const id = useId();
  const names: Readonly<Record<string, string>> = strings;
  const isDisabled = useFieldLock(disabledProp);
  const norm = normalizeHexColor(value);
  const selected = norm && presets.some((p) => normalizeHexColor(p) === norm) ? norm : null;
  return (
    <div className={cx(f.field, className)}>
      {/* The label names the swatches (the radio group); the hex control has its own name. */}
      <span id={`${id}-l`} className={labelHidden ? SR_ONLY : f.label}>
        {label}
      </span>
      <div className={s.line}>
        <RadioGroup
          orientation="horizontal"
          value={selected}
          onChange={onChange}
          isDisabled={isDisabled}
          aria-labelledby={`${id}-l`}
          {...(description ? { 'aria-describedby': `${id}-d` } : {})}
          className={s.swatches}
        >
          {presets.map((p) => {
            const c = normalizeHexColor(p) ?? p;
            return (
              <Radio key={c} value={c} aria-label={names[`cp.c.${c.slice(1)}`] ?? c} className={s.swatch}>
                <span className={s.dot} style={{ backgroundColor: c }} aria-hidden="true" />
              </Radio>
            );
          })}
        </RadioGroup>
        <ColorPick label={t('cp.any')} value={value} onChange={onChange} presets={presets} accepts={accepts} size="toolbar" isInvalid={!!errorMessage} aria-describedby={errorMessage ? `${id}-e` : undefined} isDisabled={isDisabled} canClear className={s.hex} />
      </div>
      {description && (
        <p id={`${id}-d`} className={f.description}>
          {description}
        </p>
      )}
      {errorMessage ? <p id={`${id}-e`} className={f.error} role="alert">{errorMessage}</p> : null}
    </div>
  );
}
