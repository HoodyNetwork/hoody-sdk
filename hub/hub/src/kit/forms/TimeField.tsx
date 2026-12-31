// TimeField: a 24-hour time with the words around it. The field and its clock, where a time can also be typed or stepped, are
// kit/pick's TimePick.
import type { ReactNode } from 'react';
import { PickField } from '../pick/PickField';
import { TimePick } from '../pick/WhenPick';
import { cx } from '../controls/Button';
import s from './more.module.css';

export interface TimeFieldProps {
  /** Label that identifies this control. */
  label: string;
  /** 'HH:MM' (24 h); '' while empty. */
  value: string;
  /** Receive the next value after a user edit. */
  onChange: (value: string) => void;
  /** Supporting text for the label. */
  description?: ReactNode;
  /** A refusal from the page. */
  errorMessage?: string;
  /** Minutes per ↑/↓ press (default 15). */
  step?: number;
  /** Prevent interaction while keeping the control visible. */
  isDisabled?: boolean;
  /** The time can't be cleared. That one is chosen is the page's own check (`errorMessage`). */
  isRequired?: boolean;
  /** Extra class for the component root. */
  className?: string;
}

// The pure rules live in more.pure.ts (shared with the terminal); their names stay importable from here.
export { normalizeTime, stepClock } from './more.pure';

/** Choose a time of day. */
export function TimeField({ label, value, onChange, description, errorMessage, step = 15, isDisabled, isRequired, className }: TimeFieldProps) {
  return (
    <PickField label={label} description={description} errorMessage={errorMessage} className={cx(s.time, className)}>
      {(field) => <TimePick {...field} value={value} onChange={onChange} step={step} isDisabled={isDisabled} canClear={!isRequired} />}
    </PickField>
  );
}
