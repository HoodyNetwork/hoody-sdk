// In a terminal the Support banner already uses the three-line kit outcome. Keep its compact limits too.
import type * as Web from './RequestStatus';
import { AttemptBanner } from './Attempt';
import { Limits } from './Limits';

export const RequestAttempt: typeof Web.RequestAttempt = AttemptBanner;
export const RequestLimits: typeof Web.RequestLimits = Limits;
