// Vitest: a VM create another sender holds (another tab or page) shows in "New VM" with whose hold it is and Check
// again (reads only, never sends), and no Stop tracking: only that sender can stop tracking it.
import { act, renderPage, screen, userEvent, within } from '@app/testing';
import { defineMutation, fixtureWorld, heldChanges } from '@core';
import kitStrings from '@kit/strings.en.json';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CREATE_LOCK, type CreateVars } from './create';
import './fixtures'; // first: the state files below are loaded by it (an import cycle the other way round)
import { createLog, resetCreateFixtures } from './fixtures.create';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

vi.setConfig({ testTimeout: 45000 });
const WAIT = { timeout: 15000 };

beforeEach(() => resetCreateFixtures());

describe('New VM: a create held by another sender', () => {
  it('says whose hold it is and offers Check again, which reads and never sends; no Stop tracking', async () => {
    await renderPage(page, { state: 'create-lost-nothing', path: '/vms?new=1' });
    const c = fixtureWorld.current;
    // The same create, sent by another declaration (another tab or page): its answer is lost, so it is held.
    const other = defineMutation<CreateVars, unknown>(routes.vmCreate, {
      input: (v) => ({ target: v.target, body: v.body }),
      lock: CREATE_LOCK,
      lockKey: (v) => v.name,
      identity: (v) => ({ computer: v.target.container.id, name: v.name, before: [...v.before], at: v.at }),
      page: 'scripts',
    });
    const target = { project: { id: c.project_id }, container: { id: c.id, server_name: c.server_name } };
    await act(async () => {
      const r = await other.run({ target, name: 'other-1', body: { name: 'other-1', source: { type: 'blank', gib: 20 }, memory_mib: 2048, vcpus: 2 }, before: [], at: Date.now() });
      expect(r.outcome).toBe('pending');
    });
    expect(heldChanges(CREATE_LOCK)).toHaveLength(1);
    const d = await screen.findByRole('dialog', { name: /^New VM inside / }, WAIT);
    expect(await within(d).findByText(new RegExp(`A VM named other-1 may have been created inside `), undefined, WAIT)).toBeInTheDocument();
    expect(within(d).getByText(strings['create.held.elsewhere'], { exact: false })).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: strings['create.held.stop'] })).toBeNull();
    expect(within(d).queryByRole('button', { name: kitStrings['held.dismiss'] })).toBeNull();
    const sent = createLog.length;
    await userEvent.click(within(d).getByRole('button', { name: strings['create.held.check'] }));
    expect(await within(d).findByText(strings['create.held.notYet'], { exact: false }, WAIT)).toBeInTheDocument();
    expect(createLog).toHaveLength(sent);
    expect(heldChanges(CREATE_LOCK)).toHaveLength(1);
  });
});
