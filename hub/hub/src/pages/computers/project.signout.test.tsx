// Who a computer's project is shared with is shown only after a sign-in with the account. For a sign-in with a key that begins
// with the shell's Sign out, right behind those words.
import { expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent } from '@app/testing';
import { fixtureSession, type FixtureRule } from '@core';
import { computers, projects } from './fixtures';
import page from './page';
import accessStrings from './parts/AccessDrawer.strings.en.json';
import { PermissionsProject } from './parts/PermissionsProject';
import projectStrings from './parts/PermissionsProject.strings.en.json';

const SLOW = { timeout: 15_000 };
const ATLAS = computers.find((c) => c.name === 'atlas')!;
const show = async (rules: FixtureRule[]) => {
  const signOut = vi.fn();
  const One = () => <PermissionsProject c={ATLAS} projects={projects as never} />;
  await renderPage({ ...page, load: async () => ({ default: One }) } as typeof page, { path: '/computers', rules, shell: { realms: [], realmId: 'all', computers: [], signOut } });
  return signOut;
};

it('a sign-in with a key: Sign out stands behind the words', async () => {
  const signOut = await show([fixtureSession({ kind: 'token', caps: ['computers.read', 'projects.read'] })]);
  expect(await screen.findByText(accessStrings['perm.project.people.key'], undefined, SLOW)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: projectStrings.signOut }));
  expect(signOut).toHaveBeenCalledTimes(1);
}, 40_000);

it('a sign-in with the account has no such button', async () => {
  await show([]);
  expect(await screen.findByText(accessStrings['perm.project.people'], undefined, SLOW)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: projectStrings.signOut })).toBeNull();
}, 40_000);
