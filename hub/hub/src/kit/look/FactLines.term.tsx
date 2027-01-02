// Facts in the terminal: the kit's own sheet, a line for each fact.
import { Facts } from '../data/Display';
import { Stack } from '../layouts/Stack';
import type * as Web from './FactLines';

export type { FactLine } from './FactLines';

/** Terminal FactGroups — several lists of facts with room between them. */
export const FactGroups: typeof Web.FactGroups = ({ children }) => <Stack gap={5}>{children}</Stack>;

/** Terminal FactLines — list facts, each label with its value. */
export const FactLines: typeof Web.FactLines = ({ items, label }) => (
  <Facts label={label} layout="spec" columns={1} items={items.map(({ label: name, value, id, href }) => ({ label: name, value, ...(id !== undefined ? { id } : {}), ...(href ? { href } : {}) }))} />
);
