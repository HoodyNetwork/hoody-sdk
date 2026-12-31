// Taking a folder away from a computer restarts it, so the question says so before the change: who restarts, by name, and
// that everything running there stops. Stop sharing, Turn off and Make read only each say it, on real core (fixture
// transport); a receiver that is stopped, or a share that is off, has nothing to restart. A share with an end says it on
// its row.
import { answers, bootFixtureCore, containersRoute, fixtureWorld, queryClient, reply, type FixtureRule } from '@core';
import kitStrings from '@kit/strings.en.json';
// eslint-disable-next-line no-restricted-imports -- a test harness for the section, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a router harness: the tables read the URL; not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { ATLAS_ID, CEDAR_ID, GRANITE_ID, shareRules, shareStates, shareWire, sharedWithAtlas } from './fixtures';
import { mayBeHeld, NAMES_MAX, restartsOf, type ShareReceiver } from './restarts';
import { SharesSection } from './SharesSection';
import { SHARE_SENTENCES } from './state';
import { interpolate } from '@kit';
import strings from './strings.en.json';
import { shareRowOf, type ShareRow } from './wire';

const WAIT = { timeout: 8000 };
const HOME = fixtureWorld.computers.find((c) => c.id === ATLAS_ID)!.project_id;
const toProject = (over: Record<string, unknown> = {}) => shareWire({ target_type: 'project', target_computer_id: null, target_project_id: HOME, ...over });
const row = (over: Record<string, unknown> = {}): ShareRow => shareRowOf(shareWire(over))!;

describe('who restarts', () => {
  const c = (id: string, status: string, project_id = 'p1'): ShareReceiver => ({ id, name: `name-${id}`, status, project_id });
  const at = (r: ShareRow, computers: readonly ShareReceiver[], o: { shown?: string; whole?: boolean; reason?: Parameters<typeof mayBeHeld>[1] } = {}) =>
    restartsOf(r, { reason: o.reason ?? null, shown: o.shown ?? 'other', computers, whole: o.whole ?? true });
  const one = row({ target_computer_id: 'a' });
  const project = row({ target_type: 'project', target_computer_id: null, target_project_id: 'p1' });

  it('the one receiver, unless it is known to be down; a paused one holds the folder and restarts', () => {
    for (const s of ['running', 'paused', 'starting', 'failed', 'a word nobody knows']) expect(at(one, [c('a', s)]), s).toEqual({ who: 'one', name: 'name-a' });
    for (const s of ['stopped', 'deleting', 'host_reinstalled']) expect(at(one, [c('a', s)]), s).toEqual({ who: 'none' });
    expect(at(one, [c('a', 'running')], { shown: 'a' })).toEqual({ who: 'here', name: 'name-a' });
    expect(at(one, [])).toEqual({ who: 'unlisted' });
  });

  it('nobody when the share is off or of the older kind, but still the receiver while its access is being taken away', () => {
    const off = row({ target_computer_id: 'a', enabled: false });
    expect(at(off, [c('a', 'running')])).toEqual({ who: 'none' });
    expect(at(off, [c('a', 'running')], { reason: 'SWITCHED_OFF_DRAINING' })).toEqual({ who: 'one', name: 'name-a' });
    expect(at(row({ target_computer_id: 'a', mount_path: '/home/ada/old' }), [c('a', 'running')])).toEqual({ who: 'none' });
  });

  it('a project: its running computers but the one that shares, named up to three, then counted', () => {
    const source = c(ATLAS_ID, 'running');
    const some = (n: number) => [source, c('elsewhere', 'running', 'p2'), c('down', 'stopped'), ...Array.from({ length: n }, (_, i) => c(`c${i}`, 'running'))];
    expect(at(project, some(0))).toEqual({ who: 'none' });
    expect(at(project, some(1))).toEqual({ who: 'one', name: 'name-c0' });
    expect(at(project, some(1), { shown: 'c0' })).toEqual({ who: 'here', name: 'name-c0' });
    expect(at(project, some(NAMES_MAX))).toEqual({ who: 'named', names: ['name-c0', 'name-c1', 'name-c2'], here: null });
    expect(at(project, some(NAMES_MAX + 1), { shown: 'c1' })).toEqual({ who: 'counted', count: 4, here: 'name-c1' });
  });

  it('a project whose computers are not all known is never counted', () => {
    expect(at(project, [c('a', 'running')], { whole: false })).toEqual({ who: 'project', here: null });
    expect(at(project, [], { whole: false })).toEqual({ who: 'project', here: null });
    expect(at(project, [c('a', 'running')], { whole: false, shown: 'a' })).toEqual({ who: 'project', here: 'name-a' });
  });
});

const show = (node: ReactElement, rules: FixtureRule[], realm?: string) => {
  bootFixtureCore({ rules, ...(realm === undefined ? {} : { realm }) });
  const router = createRouter({ routeTree: createRootRoute({ component: () => node }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  return render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
};
/** Picks `action` on the share of `path` in the list `side`, and gives the open question. */
async function ask(side: string, path: string, action: string): Promise<HTMLElement> {
  const list = await screen.findByRole('list', { name: side }, WAIT);
  const item = (await within(list).findAllByText(path, undefined, WAIT))[0]!.closest('li') as HTMLElement;
  await userEvent.click(within(item).getByRole('button', { name: kitStrings['action.more'] }));
  await userEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: action }));
  return screen.findByRole('alertdialog', undefined, WAIT);
}
const GIVEN = interpolate(strings['given.title'], { name: 'cedar' });
const ATLAS_GIVEN = interpolate(strings['given.title'], { name: 'atlas' });
const RECEIVED = interpolate(strings['received.title'], { name: 'atlas' });
const PHOTOS = '/data/photos';
const CEDAR = { id: CEDAR_ID };
const ATLAS = { id: ATLAS_ID };

afterEach(() => { cleanup(); window.history.replaceState({}, '', '/'); });

describe('the question before the change', () => {
  const ATLAS_STOPS = 'atlas restarts, and everything running on it stops.';
  it.each([
    ['Stop sharing, read only', 'readonly', strings['act.stop'], `${ATLAS_STOPS} It loses the folder; the files stay on cedar.`],
    ['Stop sharing, read and write', 'readwrite', strings['act.stop'], `${ATLAS_STOPS} It loses the folder; the files stay on cedar, with the changes it made.`],
    ['Turn off', 'readonly', strings['act.turnOff'], `${ATLAS_STOPS} It doesn't see ${PHOTOS} until you turn the share on again.`],
    ['Make read only', 'readwrite', strings['act.readOnly'], `${ATLAS_STOPS} It can still read ${PHOTOS} after that, but no longer change it.`],
  ])('%s: the receiver restarts, by name', async (_name, mode, action, text) => {
    show(<SharesSection computer={CEDAR} canWrite />, shareRules({ shares: [{ ...sharedWithAtlas, mode }] }));
    const dialog = await ask(GIVEN, PHOTOS, action);
    expect(dialog).toHaveTextContent(text);
    expect(dialog).toHaveTextContent(interpolate(strings['restart.one'], { to: 'atlas' }));
  }, 40000);

  it('on the receiving computer itself: this computer restarts', async () => {
    show(<SharesSection computer={ATLAS} canWrite />, shareRules({ shares: [sharedWithAtlas] }));
    expect(await ask(RECEIVED, PHOTOS, strings['act.stop'])).toHaveTextContent('atlas restarts, and everything running on it stops. It loses the folder; the files stay on cedar.');
  }, 40000);

  it('a computer the Hub does not list restarts too', async () => {
    show(<SharesSection computer={ATLAS} canWrite />, shareRules({ shares: [shareWire({ target_computer_id: GRANITE_ID })] }));
    expect(await ask(ATLAS_GIVEN, '/home/ada/projects', strings['act.stop'])).toHaveTextContent('The computer it is shared with restarts, and everything running on it stops. It loses the folder; the files stay on atlas.');
  }, 40000);

  it.each([
    ['a stopped receiver', { ...shareStates.readWrite, target_computer_id: CEDAR_ID }, ATLAS, '/srv/data', 'cedar loses the folder. The files stay on atlas, with the changes cedar made.'],
    ['a share that is off', { ...sharedWithAtlas, enabled: false }, CEDAR, PHOTOS, 'atlas loses the folder. The files stay on cedar.'],
  ])('%s: no restart is announced', async (_name, wire, computer, path, text) => {
    show(<SharesSection computer={computer} canWrite />, shareRules({ shares: [wire] }));
    const dialog = await ask(computer.id === ATLAS_ID ? ATLAS_GIVEN : GIVEN, path, strings['act.stop']);
    expect(dialog).toHaveTextContent(text);
    expect(dialog).not.toHaveTextContent(/restart/);
  }, 40000);

  it.each(['SWITCHED_OFF_DRAINING', 'TEARDOWN_INCOMPLETE'] as const)('switched off, but the row says atlas may still have access (%s): Stop sharing says that atlas restarts', async (why) => {
    show(<SharesSection computer={CEDAR} canWrite />, shareRules({ shares: [{ ...sharedWithAtlas, enabled: false, status_message: SHARE_SENTENCES[why] }] }));
    expect(await screen.findByText(strings['line.stillOpen'].replace('{{to}}', 'atlas'), undefined, WAIT)).toBeVisible();
    expect(await ask(GIVEN, PHOTOS, strings['act.stop'])).toHaveTextContent(ATLAS_STOPS);
  }, 40000);

  it('Allow writing restarts nobody', async () => {
    show(<SharesSection computer={CEDAR} canWrite />, shareRules({ shares: [sharedWithAtlas] }));
    expect(await ask(GIVEN, PHOTOS, strings['act.readWrite'])).not.toHaveTextContent(/restart/);
  }, 40000);
});

describe('a share with every computer of a project', () => {
  const FROM_CEDAR = { source_computer_id: CEDAR_ID, source_path: PHOTOS };
  const LOSE = 'Every computer of a project loses the folder. The files stay on cedar.';

  it('names the ones that restart when every computer is listed', async () => {
    show(<SharesSection computer={CEDAR} canWrite />, shareRules({ shares: [toProject(FROM_CEDAR)] }), 'all');
    expect(await ask(GIVEN, PHOTOS, strings['act.stop'])).toHaveTextContent(`atlas and fjord restart, and everything running on them stops. ${LOSE}`);
  }, 40000);

  it('names each once: the computer shown is not said again after the names', async () => {
    show(<SharesSection computer={ATLAS} canWrite />, [
      ...shareRules({ shares: [toProject(FROM_CEDAR)] }).map((r, i) => (i === 1 ? { ...r, answer: () => answers.ok({ data: [toProject(FROM_CEDAR)] }) } : r)),
    ], 'all');
    expect(await ask(RECEIVED, PHOTOS, strings['act.stop'])).toHaveTextContent(`atlas and fjord restart, and everything running on them stops. ${LOSE}`);
  }, 40000);

  it('says how many when there are more', async () => {
    const atlas = fixtureWorld.computers.find((c) => c.id === ATLAS_ID)!;
    const more = Array.from({ length: 3 }, (_, i) => ({ ...atlas, id: `c0a7150000000000000009f${i}`, name: `extra-${i}` }));
    const listed = reply(containersRoute, () => answers.ok({ data: { computers: [...fixtureWorld.computers, ...more] } }));
    show(<SharesSection computer={CEDAR} canWrite />, [listed, ...shareRules({ shares: [toProject(FROM_CEDAR)] })], 'all');
    expect(await ask(GIVEN, PHOTOS, strings['act.stop'])).toHaveTextContent(`Computers that restart: 5. Everything running on them stops. ${LOSE}`);
  }, 40000);

  it('in one realm, where some may be missing from the list, speaks of every other running one and says this computer is among them', async () => {
    show(<SharesSection computer={ATLAS} canWrite />, [
      ...shareRules({ shares: [toProject(FROM_CEDAR)] }).map((r, i) => (i === 1 ? { ...r, answer: () => answers.ok({ data: [toProject(FROM_CEDAR)] }) } : r)),
    ]);
    expect(await ask(RECEIVED, PHOTOS, strings['act.stop'])).toHaveTextContent(`Every other running computer of the project restarts, and everything running on it stops. atlas is one of them. ${LOSE}`);
  }, 40000);
});

describe('a share that has an end', () => {
  const END = { expires_at: 4_102_444_800 };
  const line = async (side: string, path: string) => (await within(await screen.findByRole('list', { name: side }, WAIT)).findAllByText(path, undefined, WAIT))[0]!.closest('li') as HTMLElement;

  it('says on its row that the receiver restarts then', async () => {
    show(<SharesSection computer={CEDAR} />, shareRules({ shares: [{ ...sharedWithAtlas, ...END }] }));
    expect(await line(GIVEN, PHOTOS)).toHaveTextContent('If atlas is running when this share ends, it restarts.');
  }, 40000);

  it('on the receiving computer: this computer', async () => {
    show(<SharesSection computer={ATLAS} />, shareRules({ shares: [{ ...sharedWithAtlas, ...END }] }));
    expect(await line(RECEIVED, PHOTOS)).toHaveTextContent('If atlas is running when this share ends, it restarts.');
  }, 40000);

  it.each([
    ['without an end', {}],
    ['that is off', { ...END, enabled: false }],
    ['whose end has passed', { expires_at: 1_700_000_000 }],
  ])('a share %s says nothing of it', async (_name, over) => {
    show(<SharesSection computer={CEDAR} />, shareRules({ shares: [{ ...sharedWithAtlas, ...over }] }));
    expect(await line(GIVEN, PHOTOS)).not.toHaveTextContent(/restarts/);
  }, 40000);

  it('while the servers are still taking an access away, a share that is off can still restart its receiver', () => {
    expect(mayBeHeld(row({ enabled: false }), 'SWITCHED_OFF_DRAINING')).toBe(true);
    expect(SHARE_SENTENCES.SWITCHED_OFF_DRAINING).toBeTruthy();
  });
});
