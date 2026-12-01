// The terminal's copy of WorkingMark.tsx: the pending mark (◷), the kit's mark for a change not answered yet.
import { Icon } from '@kit';
import type * as Web from './WorkingMark';

export const WorkingMark: typeof Web.WorkingMark = () => <Icon name="clock" size="sm" />;
