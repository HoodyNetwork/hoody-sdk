// The terminal has no tiles: a name stands in its row, cut in the middle by its letters.
import { middleName } from '../kind';
import type * as Web from './TileName';

export const TileName: typeof Web.TileName = ({ name }) => <>{middleName(name)}</>;
