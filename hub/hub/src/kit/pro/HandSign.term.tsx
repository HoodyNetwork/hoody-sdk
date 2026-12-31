import type * as Web from './HandSign';
import { Text } from '@term/prim';

/** A terminal draws no picture: the words beside it name the thing, and the sign keeps its cell. */
const CELL = '▪';
export const HandSign: typeof Web.HandSign = () => <Text shrink={0} colour="muted">{CELL}</Text>;

// There are no drawings here, so nothing has one, and a sign takes no room in px.
export const hasSign: typeof Web.hasSign = () => false;
export const hasAction: typeof Web.hasAction = () => false;
export const signInside: typeof Web.signInside = () => undefined;
export const actionInside: typeof Web.actionInside = () => undefined;
export const placeOf: typeof Web.placeOf = () => ({ width: 0, height: 0 });
