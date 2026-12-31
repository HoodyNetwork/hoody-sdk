// The terminal has no CSS to tell: a row there shows its focus itself.
import type * as Web from './keyWithin';

export const followKeys: typeof Web.followKeys = () => undefined;
export const keyWithin: Partial<typeof Web.keyWithin> = {};
