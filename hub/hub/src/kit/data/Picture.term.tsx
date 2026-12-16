// Picture in the terminal: no picture is drawn and nothing is fetched; its words stand in its place, muted (the
// caller's `caption`, "Picture: <alt>"), wrapped to the width. The address and size only matter to a drawn picture
// (Picture.scenario.ts).
import type * as Web from './Picture';
import { Text } from '@term/prim';

export type { PictureProps } from './Picture';

/** Terminal Picture — display an illustration with its alternative text. */
export const Picture: typeof Web.Picture = ({ caption }) => <Text colour="muted">{caption}</Text>;
