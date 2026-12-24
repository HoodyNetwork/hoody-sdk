// A computer of this page as the kit's shared row (ComputerRows): its name opens its own page.
import { computerShownState } from '@core';
import type { ComputerRowItem } from '@kit';
import { links } from '../links';
import { selOf } from '../logic';
import type { Computer } from '../types';

export const computerRowOf = (c: Computer): ComputerRowItem & { href: string } => ({
  id: c.id,
  name: c.name,
  color: c.color,
  state: computerShownState(c),
  href: links.item(selOf(c)),
});
