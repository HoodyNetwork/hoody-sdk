// A realm's sign in the terminal: a one-cell swatch of its colour. All realms, or one without a colour: the realm glyph.
import { dataColourAtTier, FieldSwatch } from '../term/prim/FieldSwatch';
import { REALM_HEX } from '../term/prim/realmColour';
import { Icon } from './icons';
import type * as Web from './RealmSign';

export const RealmSign: typeof Web.RealmSign = ({ color }) => {
  const hex = color && REALM_HEX[color];
  return hex && dataColourAtTier(hex) !== undefined ? <FieldSwatch value={hex} cells={1} /> : <Icon name="realm" />;
};
