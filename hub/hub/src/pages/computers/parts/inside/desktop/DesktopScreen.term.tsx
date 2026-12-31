// A terminal keeps what it had for the desktop: the plain row of controls and the hand-off (parts/DesktopFrame.term.tsx, which
// the terminal build puts in the place of parts/DesktopFrame.tsx).
import { DesktopFrame as Frame, DesktopPick as Pick } from '../../DesktopFrame';
import type * as Web from './DesktopScreen';

export { DesktopStage, DesktopWindow } from '../../DesktopFrame';

export const DesktopFrame: typeof Web.DesktopFrame = ({ url, allow, title }) => <Frame url={url} allow={allow} title={title} />;

/** The value of the last row, "New desktop": no desktop has it, they are numbers. */
const NEW = 'new';

export const DesktopPick: typeof Web.DesktopPick = ({ add, options, onChange, ...rest }) => (
  <Pick
    {...rest}
    options={add ? [...options, { value: NEW, label: add.label, ...(add.note ? { description: add.note } : {}) }] : options}
    onChange={(v) => (add && v === NEW ? add.onPress() : onChange(v))}
  />
);
