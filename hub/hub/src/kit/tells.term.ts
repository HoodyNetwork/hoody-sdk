// The terminal has no CSS to tell.
import type * as Web from './tells';

const none = () => undefined;
export const tells: typeof Web.tells = () => none;
export const tellsPageScrolls: typeof Web.tellsPageScrolls = none;
export const holds: typeof Web.holds = () => none;
export const lacks: typeof Web.lacks = () => none;
