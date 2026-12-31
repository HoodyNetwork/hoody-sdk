// Two to five choices of a form, each a tile one presses. The terminal keeps the kit's list of choices (FormTiles.term.tsx).
import type { ChoiceCard } from '@kit';
import type { ReactNode } from 'react';
import { PickField, PickTiles, type PickTile } from '../../../kit/pick';

/** A choice of ChoiceCards; `aside` is its short fact in words, which a tile draws itself in place of `cue`. */
export interface FormTile<V extends string = string> extends ChoiceCard<V> {
  aside?: { text: string; tag?: string } | undefined;
  /** A drawing of 32 px before the words. */
  drawn?: ReactNode;
}

export interface FormTilesProps<V extends string> {
  label: string;
  /** The label is drawn above the tiles, not only spoken. */
  showLabel?: boolean;
  options: readonly FormTile<V>[];
  value: V | undefined;
  onChange: (value: V) => void;
  isDisabled?: boolean;
  /** One under the other: a chosen tile with a wide detail. */
  stacked?: boolean;
}

export function FormTiles<V extends string>({ label, showLabel, options, value, onChange, isDisabled, stacked }: FormTilesProps<V>) {
  const tiles = options.map((o): PickTile<V> => ({
    value: o.value, label: o.name, ...(o.line ? { description: o.line } : {}), ...(o.detail ? { reveal: o.detail } : {}), ...(o.aside ? { aside: o.aside } : {}), ...(o.drawn ? { mark: o.drawn } : {}), ...(o.isDisabled ? { isDisabled: true } : {}),
  }));
  const draw = (field: { label: string }) => <PickTiles<V> {...field} options={tiles} value={value} onChange={onChange} isDisabled={isDisabled} stacked={stacked} />;
  return showLabel ? <PickField label={label}>{draw}</PickField> : draw({ label });
}
