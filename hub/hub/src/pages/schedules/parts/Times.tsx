// A time, and a day with its time, as the Hub's own lists with their name above. The terminal has its own (Times.term.tsx).
import { DateTimePick, PickField, TimePick } from '@kit/pick';

export interface AtTimeProps {
  label: string;
  /** 'HH:MM', or '' for none. */
  value: string;
  onChange: (time: string) => void;
  isDisabled?: boolean;
  errorMessage?: string | undefined;
}

export function AtTime({ label, value, onChange, isDisabled = false, errorMessage }: AtTimeProps) {
  return <PickField label={label} errorMessage={errorMessage}>{(field) => <TimePick {...field} value={value} onChange={onChange} isDisabled={isDisabled} />}</PickField>;
}

export interface AtDateProps {
  label: string;
  /** Epoch ms, or null for none. */
  value: number | null;
  onChange: (at: number | null) => void;
  minValue: number;
}

export function AtDate({ label, value, onChange, minValue }: AtDateProps) {
  return <PickField label={label}>{(field) => <DateTimePick {...field} value={value} onChange={onChange} minValue={minValue} />}</PickField>;
}
