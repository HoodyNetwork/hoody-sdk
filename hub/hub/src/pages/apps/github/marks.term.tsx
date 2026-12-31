// The terminal's mark of a program: its first letter in its category's color. A terminal draws no logo.
import { Monogram } from '@kit';
import type * as Web from './marks';
export { hasLogo } from '../shelf/things';

export const ProgramMark: typeof Web.ProgramMark = ({ name, size, tint }) => <Monogram name={name} size={size} tint={tint} />;
