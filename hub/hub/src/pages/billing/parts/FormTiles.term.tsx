import { ChoiceCards } from '@kit';
import type * as Web from './FormTiles';

export type { FormTile } from './FormTiles';

export const FormTiles: typeof Web.FormTiles = ({ showLabel: _showLabel, stacked: _stacked, options, ...rest }) => (
  <ChoiceCards {...rest} options={options.map(({ aside: _aside, drawn: _drawn, ...o }) => o)} />
);
