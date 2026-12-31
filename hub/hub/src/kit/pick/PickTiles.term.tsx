// PickTiles in the terminal: the kit's radio group. One stop, the arrows choose; what a choice brings along stands below it.
import { RadioGroup } from '../forms/RadioGroup';
import type * as Web from './PickTiles';

export type { PickTile, PickTilesProps } from './PickTiles';

/** Terminal PickTiles — choose one of a few values that are all in sight. */
export const PickTiles: typeof Web.PickTiles = ({ label, options, value, onChange, stacked, isDisabled }) => {
  // A choice with a sentence takes a line of its own; bare words stand beside each other.
  const words = options.some((o) => o.description || o.disabledReason);
  return (
    <RadioGroup
      aria-label={label}
      value={value}
      onChange={onChange}
      isDisabled={!!isDisabled}
      orientation={stacked || words ? 'vertical' : 'horizontal'}
      options={options.map(({ disabledReason, ...o }) => (disabledReason ? { ...o, description: disabledReason, isDisabled: true } : o))}
    />
  );
};
