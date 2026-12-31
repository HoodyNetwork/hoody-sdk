// A group that stands out, in the terminal: the kit's card frame with its title and number. Its rows say in words what waits and what runs.
import type * as Web from './Lit';
import { Area } from './parts.term';

export type { LitProps, Tone } from './Lit';

/** Terminal Lit — frame a group under its title and number. */
export const Lit: typeof Web.Lit = ({ title, count, end, children }) => <Area title={title} {...(count === undefined ? {} : { count })} action={end}>{children}</Area>;
