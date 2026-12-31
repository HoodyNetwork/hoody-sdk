// Sample answers for the pages that say who can open a link: a computer without access rules, and one that is private.
import { answers, computerRuntimeRoute, fixtureWorld, reply, type FixtureRule } from '@core';
import { routes } from '../routes';

const doc = (allow: boolean): FixtureRule => reply(routes.accessRules, answers.ok({ data: { groups: {}, permissions: {}, default: allow ? 'allow' : 'deny', enable_proxy: true, file_version: 1 } }));

/** The plain read of a computer, whole as other pages need it: its project adds no rules of its own. Without this answer the
 *  sentence can't tell. */
export const noProjectRules = reply(computerRuntimeRoute, (r) => {
  const computer = fixtureWorld.computers.find((c) => r.path.endsWith(`/${c.id}`));
  return computer ? answers.ok({ data: { ...computer, proxy_permissions_scope: 'computer' } }) : answers.refused(404, 'NOT_FOUND');
}, { when: (r) => r.query.runtime === undefined });
export const openToAll: readonly FixtureRule[] = [doc(true), noProjectRules];
export const privateRules: readonly FixtureRule[] = [doc(false), noProjectRules];
