// The door of AI & Bots: who sees the page about Bots, agents and the plans instead of the overview.
import type { SetupKind } from './data';

/** Its server was there and is gone: the overview says so itself and offers the next one. */
const ENDED: ReadonlySet<SetupKind> = new Set<SetupKind>(['expired', 'reinstalled']);

/** With no server there is nothing to give an overview of, and the claim, the code and the check are on Plans. The tests of the setup
 *  parts, which a terminal draws on this page, close this door (vi.mock): landing.test.tsx walks through it. */
export const withoutServer = (ov: { noServer?: boolean; setup?: SetupKind }): boolean => ov.noServer === true && !(ov.setup && ENDED.has(ov.setup));
