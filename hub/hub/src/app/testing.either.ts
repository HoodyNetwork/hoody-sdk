// Page tests: one search for an element that may have either of two roles.
//
// `findByRole('grid').catch(() => findByRole('table'))` waits the whole time limit for the first role before it asks for the
// second: with a limit of 20 s every such line costs 20 s when the page draws the second one. These ask for both on each look.
import { type ByRoleOptions, screen, waitFor } from '@testing-library/react';

type Wait = { timeout?: number };

/** The first of the roles that is there, in the order given; fails when none comes in time. */
export const findByEitherRole = (roles: readonly [string, string], options?: ByRoleOptions, wait?: Wait): Promise<HTMLElement> =>
  waitFor(() => screen.queryByRole(roles[0], options) ?? screen.getByRole(roles[1], options), wait);

/** A question or a plain dialog, by its title where one is given. */
export const findDialog = (options?: ByRoleOptions, wait?: Wait): Promise<HTMLElement> => findByEitherRole(['alertdialog', 'dialog'], options, wait);

/** A table whose cells take the keyboard (grid) or a plain one. */
export const findTable = (options?: ByRoleOptions, wait?: Wait): Promise<HTMLElement> => findByEitherRole(['grid', 'table'], options, wait);
