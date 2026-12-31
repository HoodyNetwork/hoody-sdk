// The choices of this page: on the web the Hub's one dropdown and its tiles (kit/pick), in a terminal the kit's own fields.
import { hostEnv } from '@core';
import { RadioGroup, Select } from '@kit';
import type { ComponentProps } from 'react';
import { PickField, PickTiles, PlainPick } from '../../../kit/pick';

const WEB = hostEnv().browserPage === true;

interface Choice<V extends string> { value: V; label: string; description?: string; icon?: 'link' | 'schedules' }
interface ChooseProps<V extends string> {
  label: string;
  value: V | undefined;
  onChange: (value: V) => void;
  options: readonly Choice<V>[];
  /** The label is drawn over the field; without it the place around it draws one. */
  drawn?: boolean;
  description?: string | undefined;
  isDisabled?: boolean | undefined;
  'aria-describedby'?: string | undefined;
}

/** One of a few simple values. */
export function ChooseOne<V extends string>({ label, drawn, description, isDisabled, options, value, onChange, 'aria-describedby': by }: ChooseProps<V>) {
  if (!WEB) {
    const field = { value, onChange, options, ...(description ? { description } : {}), ...(isDisabled === undefined ? {} : { isDisabled }), ...(by ? { 'aria-describedby': by } : {}) } as unknown as ComponentProps<typeof Select>;
    return <Select {...field} {...(drawn ? { label } : { 'aria-label': label })} />;
  }
  // The empty value is a choice of its own here (the default): the closed field names it instead of asking for one.
  const usual = value === '' ? options.find((o) => o.value === '')?.label : undefined;
  const rest = { options, value, onChange, isDisabled, ...(usual ? { placeholder: usual } : {}) };
  if (!drawn) return <PlainPick label={label} {...rest} {...(by ? { 'aria-describedby': by } : {})} />;
  return <PickField label={label} description={description}>{(field) => <PlainPick {...field} {...rest} />}</PickField>;
}

/** Two to five choices, all in sight. */
export function ChooseTile<V extends string>({ label, drawn, options, value, onChange, stacked }: ChooseProps<V> & { stacked?: boolean }) {
  if (!WEB) return <RadioGroup variant="cards" {...(stacked ? {} : { columns: 2 as const })} {...(drawn ? { label } : { 'aria-label': label })} value={value} onChange={(v) => onChange(v as V)} options={[...options]} />;
  if (!drawn) return <PickTiles label={label} options={options} value={value} onChange={onChange} stacked={stacked} />;
  return <PickField label={label}>{(field) => <PickTiles {...field} options={options} value={value} onChange={onChange} stacked={stacked} />}</PickField>;
}
