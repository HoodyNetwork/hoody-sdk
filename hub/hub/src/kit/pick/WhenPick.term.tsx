// WhenPick in the terminal: a day, a time or both are typed, in the kit's own fields; there is no calendar window. As in the web's part the
// label is a name only, drawn by the frame around it (PickField.term), and half a value is never handed on. The ready moments of
// DateTimePick are not here: each can be typed.
import { useState, type ReactNode } from 'react';
import { Box } from '../../term/prim';
import { DateField } from '../forms/DateField';
import { DateTimeField } from '../forms/DateTimeField';
import { dayOf } from '../forms/DateTimeField.pure';
import { TIME } from '../forms/more.pure';
import { TimeField } from '../forms/TimeField';
import type * as Web from './WhenPick';

export type { DatePickProps, DateTimePickProps, TimePickProps } from './WhenPick';

const Named = ({ label, children }: { label: string; children: ReactNode }) => <Box sem={{ role: 'group', name: label }}>{children}</Box>;

/** What stands in the field while it is typed; `hand` gets it once it is whole, and '' where the value may be taken away. */
function useTyped(value: string, hand: (next: string) => void, whole: (text: string) => boolean): [string, (text: string) => void] {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) { setSeen(value); setText(value); }
  return [text, (next) => {
    setText(next);
    if (whole(next) && next !== value) { setSeen(next); hand(next); }
  }];
}

/** Terminal DatePick — a typed day. */
export const DatePick: typeof Web.DatePick = ({ label, value, onChange, minValue, maxValue, canClear, isDisabled }) => {
  const [text, type] = useTyped(value, onChange, (d) => (d === '' ? !!canClear : !!dayOf(d) && (!minValue || d >= minValue) && (!maxValue || d <= maxValue)));
  return <Named label={label}><DateField label="" value={text} onChange={type} isDisabled={!!isDisabled} /></Named>;
};

/** Terminal TimePick — a typed time. */
export const TimePick: typeof Web.TimePick = ({ label, value, onChange, step, canClear, isDisabled }) => {
  const [text, type] = useTyped(value, onChange, (v) => (v === '' ? !!canClear : TIME.test(v)));
  return <Named label={label}><TimeField label="" value={text} onChange={type} isDisabled={!!isDisabled} {...(step ? { step } : {})} /></Named>;
};

/** Terminal DateTimePick — a typed day and time. */
export const DateTimePick: typeof Web.DateTimePick = ({ label, value, onChange, minValue, maxValue, step, canClear, isDisabled }) => {
  const take = (ms: number | null) => {
    if (ms === null ? canClear : (minValue == null || ms >= minValue) && (maxValue == null || ms <= maxValue)) onChange(ms);
  };
  return <Named label={label}><DateTimeField label="" value={value} onChange={take} isDisabled={!!isDisabled} {...(step ? { step } : {})} /></Named>;
};
