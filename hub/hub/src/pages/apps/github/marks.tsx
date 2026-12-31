// A program's mark in From GitHub: its maker's logo, or the one calm sign of the programs without one, as wide as the kit's
// letter tiles, so the names beside them start on one line. The terminal has a letter instead (marks.term.tsx).
import type { RealmColor } from '@kit';
import { AppLogo } from '../shelf/AppLogo';
export { hasLogo } from '../shelf/things';

export interface ProgramMarkProps {
  name: string;
  size: 'lg' | 'xl';
  /** The category's color, for the terminal's letter. */
  tint?: RealmColor | undefined;
}

export function ProgramMark({ name, size }: ProgramMarkProps) {
  return <AppLogo names={[name]} size={size === 'xl' ? 48 : 36} />;
}
