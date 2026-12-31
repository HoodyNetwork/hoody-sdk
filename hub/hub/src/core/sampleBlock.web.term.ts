// The terminal sibling of sampleBlock.web.ts: a terminal has no page and so no block. Its sample world always starts with the
// fixed date and each page's own first state.
import type * as Web from './sampleBlock.web';

export const sampleBlock: typeof Web.sampleBlock = () => undefined;
