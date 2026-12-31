// Shared folders on real core (fixture transport): the computer's two lists, each share's state in the
// Hub's words with links into Files, a list that cannot be read shown as such (never as "nothing shared"), the switch
// to every computer's shares in Files only. The page it stands on: places/places.files-revamp.test.tsx.
import { bootFixtureCore, queryClient, type FixtureRule } from '@core';
import kitStrings from '@kit/strings.en.json';
// eslint-disable-next-line no-restricted-imports -- a test harness for the section, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a router harness: the tables read the URL; not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ATLAS_ID, CEDAR_ID, GRANITE_ID, listAnswer, shareRules, shareStates, shareWire, sharedWithAtlas } from './fixtures';
import { shareRoutes } from './routes';
import { SharesSection } from './SharesSection';
import type { ShareTile } from './ShareTiles';
import { SHARE_SENTENCES } from './state';
import { interpolate } from '@kit';
import words from './strings.en.json';
import { answers, containersRoute, fixtureWorld, reply } from '@core';

let history = createMemoryHistory({ initialEntries: ['/'] });
const routed = (node: ReactElement) => {
  history = createMemoryHistory({ initialEntries: ['/'] });
  return <RouterProvider router={createRouter({ routeTree: createRootRoute({ component: () => node }), history })} />;
};
/** Where the last action went: the computer handle and folder of the Files link, or of the first pane for a press that is
 *  already on the Files page (the first press here leads to it). */
const landed = () => {
  const q = new URLSearchParams(history.location.search);
  return { at: history.location.pathname, computer: q.get('a') ?? q.get('computer'), path: q.get('ap') ?? q.get('path') };
};
const show = (node: ReactElement, rules: FixtureRule[]) => {
  bootFixtureCore({ rules });
  return render(routed(<QueryClientProvider client={queryClient}>{node}</QueryClientProvider>));
};
const toCedar = (w: Record<string, unknown>) => ({ ...w, target_computer_id: CEDAR_ID });
const ATLAS = { id: ATLAS_ID };
const strings = {
  ...words,
  'given.title': interpolate(words['given.title'], { name: 'atlas' }),
  'received.title': interpolate(words['received.title'], { name: 'atlas' }),
};
const list = (name: string) => screen.findByRole('list', { name }, { timeout: 8000 });
const rowOf = async (name: string, text: string) => (await within(await list(name)).findAllByText(text))[0]!.closest('li') as HTMLElement;
async function menuOf(row: HTMLElement): Promise<string[]> {
  await userEvent.click(within(row).getByRole('button', { name: kitStrings['action.more'] }));
  const items = within(await screen.findByRole('menu')).getAllByRole('menuitem').map((m) => m.textContent ?? '');
  await userEvent.keyboard('{Escape}');
  return items;
}

async function pick(row: HTMLElement, label: string): Promise<void> {
  await userEvent.click(within(row).getByRole('button', { name: kitStrings['action.more'] }));
  await userEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: label }));
}
const cedarRow = fixtureWorld.computers.find((c) => c.id === CEDAR_ID)!;
/** Another cedar whose id ends like cedar's: the same handle (cedar.00c3), so Files could not tell them apart. */
const twinCedar = reply(containersRoute, () => ({ status: 200, body: { data: { computers: [{ ...cedarRow, id: 'dddddddd00000000000000c3' }, ...fixtureWorld.computers] } } }));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.history.replaceState({}, '', '/'); });

describe('a share on a phone', () => {
  const phone = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: /width|coarse/.test(q), media: q, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }));
  const buttons = (row: HTMLElement) => within(row).getAllByRole('button').map((b) => b.textContent).filter((x) => x !== '');

  it('opens its folder by a press on the row, and Stop sharing in the menu asks before sending', async () => {
    phone();
    const sent: string[] = [];
    show(<SharesSection computer={ATLAS} canWrite />, shareRules({ shares: [toCedar(shareStates.readWrite)], sent }));
    const row = await rowOf(strings['given.title'], '/srv/data');
    expect(buttons(row)).not.toContain('Browse files');
    expect(buttons(row)).not.toContain(strings['stop.go']);
    expect(await menuOf(row)).toContain(strings['act.stop']);
    await pick(row, strings['act.stop']);
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Stop sharing /srv/data?');
    expect(sent).toEqual([]);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await userEvent.click(within(row).getByRole('button', { name: /^\/srv\/data/ }));
    await waitFor(() => expect(landed()).toMatchObject({ path: '/srv/data' }));
  }, 40000);

  it('that is off or failed shows what makes it work again, once', async () => {
    phone();
    show(<SharesSection computer={ATLAS} canWrite />, shareRules({ shares: [{ ...shareStates.off, source_path: '/srv/off' }, { ...shareStates.failed, source_path: '/srv/failed' }] }));
    for (const [path, act] of [['/srv/off', strings['act.turnOn']], ['/srv/failed', strings['act.tryAgain']]] as const) {
      const row = await rowOf(strings['given.title'], path);
      expect(buttons(row)).toContain(act);
      expect(buttons(row)).not.toContain('Browse files');
      expect(await menuOf(row)).not.toContain(act);
    }
  }, 40000);

  it('from a stopped computer leads to that computer', async () => {
    phone();
    show(<SharesSection computer={ATLAS} canWrite />, shareRules({ shares: [sharedWithAtlas] }));
    const row = await rowOf(strings['received.title'], '/data/photos');
    expect(buttons(row)).toContain('Open on cedar');
    expect(buttons(row)).not.toContain('Browse files');
    expect(await menuOf(row)).toEqual(['Copy where it appears on atlas', strings['act.stop']]);
  }, 40000);
});

describe('SharesSection: this computer', () => {
  it('lists what atlas shares and what is shared with it, each with its own state and words', async () => {
    show(<SharesSection computer={ATLAS} />, shareRules({ shares: [{ ...shareStates.on, target_computer_id: GRANITE_ID }, toCedar(shareStates.readWrite), sharedWithAtlas] }));
    const given = await list(strings['given.title']);
    // cedar is stopped: the share is paused while it is (state.ts targetStopped), said with its name.
    const rw = await rowOf(strings['given.title'], '/srv/data');
    expect(within(rw).getByText(new RegExp(strings['access.readwrite']))).toBeInTheDocument();
    expect(within(rw).getByText(strings['pill.targetStopped'])).toBeInTheDocument();
    expect(within(rw).getByText('cedar is stopped.')).toBeInTheDocument();
    // granite is in another realm: named as not listed, never as stopped, and not claimed to work (the server said active).
    const other = await rowOf(strings['given.title'], '/home/ada/projects');
    expect(within(other).getByText(`with ${strings['computer.unknown']} · ${strings['access.readonly']}`)).toBeInTheDocument();
    expect(within(other).getByText(strings['pill.on'])).toBeInTheDocument();
    expect(within(given).queryByText(strings['pill.targetStopped'], { selector: '*' })).not.toBeNull();
    const received = await list(strings['received.title']);
    expect(within(received).getByText('/data/photos')).toBeInTheDocument();
    expect(within(received).getByText(`from cedar · ${strings['access.readonly']}`)).toBeInTheDocument();
  }, 40000);

  it('says it can take a minute only while it can: not of a share set long ago, still of one that does not say when', async () => {
    const set = (id: string, updated_at: string | undefined) => ({ ...shareStates.on, id, source_path: `/srv/${id}`, target_computer_id: GRANITE_ID, updated_at, ...(updated_at === undefined ? { created_at: undefined } : {}) });
    show(<SharesSection computer={ATLAS} />, shareRules({ shares: [set('now', new Date().toISOString()), set('long', '2026-01-02T03:04:05.000Z'), set('unsaid', undefined)] }));
    const minute = /It can take a minute to appear/;
    expect(within(await rowOf(strings['given.title'], '/srv/now')).getByText(minute)).toBeInTheDocument();
    expect(within(await rowOf(strings['given.title'], '/srv/unsaid')).getByText(minute)).toBeInTheDocument();
    const long = await rowOf(strings['given.title'], '/srv/long');
    expect(within(long).queryByText(minute)).toBeNull();
    expect(within(long).getByText(strings['pill.on'])).toBeInTheDocument();
  }, 40000);

  it('links into Files: the folder, and where it appears only on a listed computer with a path the servers mount', async () => {
    show(<SharesSection computer={ATLAS} />, shareRules({ shares: [toCedar(shareStates.readWrite), toCedar(shareStates.legacy), { ...shareStates.on, target_computer_id: GRANITE_ID }] }));
    // The title opens the original. Only the other actions belong in the menu.
    const rw = await rowOf(strings['given.title'], '/srv/data');
    expect(within(rw).getByRole('button', { name: '/srv/data' })).toBeInTheDocument();
    expect(within(rw).queryByText(strings['stop.go'])).toBeNull();
    expect(await menuOf(rw)).toEqual(['Open on cedar', 'Copy where it appears on cedar']);
    // An older share's stored path is not one the servers mount: no "Open on", the copy keeps what the API said.
    expect(await menuOf(await rowOf(strings['given.title'], '/home/ada/old'))).toEqual(['Copy where it appears on cedar']);
    // A receiver the Hub does not list has no link.
    expect(await menuOf(await rowOf(strings['given.title'], '/home/ada/projects'))).toEqual([`Copy where it appears on ${strings['computer.unknown']}`]);
  }, 40000);

  it('offers Stop sharing once on a received folder and asks before sending', async () => {
    const sent: string[] = [];
    show(<SharesSection computer={ATLAS} canWrite />, shareRules({ shares: [sharedWithAtlas], sent }));
    const row = await rowOf(strings['received.title'], '/data/photos');
    expect(await menuOf(row)).toEqual(['Open the original on cedar', 'Copy where it appears on atlas', strings['act.stop']]);
    expect(within(row).queryByRole('button', { name: strings['stop.go'] })).toBeNull();
    await pick(row, strings['act.stop']);
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Stop sharing /data/photos?');
    expect(sent).toEqual([]);
    await userEvent.click(within(dialog).getByRole('button', { name: strings['stop.go'] }));
    await waitFor(() => expect(sent).toEqual(['DELETE /storage/shares/sh_0101 null']));
  }, 40000);

  // Sharing the folder again is refused while the old share stands (ShareDialog's `exists`, the API's one share of a folder with a computer).
  it('a share an older version made asks to be stopped first, and Stop sharing stands beside those words', async () => {
    const sent: string[] = [];
    show(<SharesSection computer={ATLAS} canWrite />, shareRules({ shares: [toCedar(shareStates.legacy), toCedar(shareStates.readWrite)], sent }));
    const old = await rowOf(strings['given.title'], '/home/ada/old');
    expect(within(old).getByText(/Stop sharing the folder, then share it again\./)).toBeInTheDocument();
    // Once in the row: no second one in the menu, and none on a share that works.
    expect(await menuOf(old)).not.toContain(strings['act.stop']);
    expect(within(await rowOf(strings['given.title'], '/srv/data')).queryByRole('button', { name: strings['stop.go'] })).toBeNull();
    await userEvent.click(within(old).getByRole('button', { name: strings['stop.go'] }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Stop sharing /home/ada/old?');
    expect(sent).toEqual([]);
    await userEvent.click(within(dialog).getByRole('button', { name: strings['stop.go'] }));
    await waitFor(() => expect(sent).toEqual(['DELETE /storage/shares/sh_0007 null']));
  }, 40000);

  it('each action opens the folder on the computer that holds it: source and target never mixed', async () => {
    const rwAt = String(shareStates.readWrite.mount_path);
    show(<SharesSection computer={ATLAS} />, shareRules({ shares: [toCedar(shareStates.readWrite), sharedWithAtlas] }));
    const given = await rowOf(strings['given.title'], '/srv/data');
    await userEvent.click(within(given).getByRole('button', { name: '/srv/data' }));
    await waitFor(() => expect(landed()).toEqual({ at: '/files', computer: 'atlas.00a1', path: '/srv/data' }));
    await pick(await rowOf(strings['given.title'], '/srv/data'), 'Open on cedar');
    await waitFor(() => expect(landed()).toEqual({ at: '/files', computer: 'cedar.00c3', path: rwAt }));
    const received = await rowOf(strings['received.title'], '/data/photos');
    // cedar, which gives it, is stopped: its files are not on atlas now, so the title leads nowhere.
    expect(within(received).queryByRole('button', { name: '/data/photos' })).toBeNull();
    await pick(await rowOf(strings['received.title'], '/data/photos'), 'Open the original on cedar');
    await waitFor(() => expect(landed()).toEqual({ at: '/files', computer: 'cedar.00c3', path: '/data/photos' }));
  }, 40000);

  it('gives no link to a computer whose handle another listed computer shares (Files would open the first)', async () => {
    show(<SharesSection computer={ATLAS} />, [twinCedar, ...shareRules({ shares: [toCedar(shareStates.readWrite), sharedWithAtlas] })]);
    // atlas is unique: its links stay; both cedars read cedar.00c3, so nothing opens on cedar. The copy stays.
    const given = await rowOf(strings['given.title'], '/srv/data');
    expect(within(given).getByRole('button', { name: '/srv/data' })).toBeInTheDocument();
    expect(await menuOf(given)).toEqual(['Copy where it appears on cedar']);
    const received = await rowOf(strings['received.title'], '/data/photos');
    // Its giver is stopped: no way to its files here either.
    expect(within(received).queryByRole('button', { name: '/data/photos' })).toBeNull();
    const more = within(received).queryByRole('button', { name: kitStrings['action.more'] });
    if (more) {
      await userEvent.click(more);
      expect(screen.queryByRole('menuitem', { name: 'Open the original on cedar' })).toBeNull();
      await userEvent.keyboard('{Escape}');
    }
  }, 40000);

  it('says what each stored state means, and that writes may have been lost where the server says so', async () => {
    show(<SharesSection computer={ATLAS} />, shareRules({ shares: [toCedar(shareStates.failed), toCedar(shareStates.off), toCedar(shareStates.waiting), toCedar(shareStates.ownerDown), toCedar(shareStates.legacy)] }));
    const given = await list(strings['given.title']);
    for (const k of ['failed', 'off', 'waiting', 'ownerDown', 'legacy'] as const) {
      expect(within(given).getByText(strings[`pill.${k}`]), k).toBeInTheDocument();
    }
    expect(within(given).getByText(/Recent changes made on cedar may have been lost\./)).toBeInTheDocument();
    // The API's own instruction text never shows.
    expect(within(given).queryByText(/set enabled to true/)).toBeNull();
  }, 40000);

  it('a receiver not connected, a source not answering or being restored, an access not yet taken away: each in its own words', async () => {
    const PROJECT = { target_type: 'project', target_computer_id: null, target_project_id: 'p1' };
    const say = (id: string, path: string, message: string, over: Record<string, unknown> = {}) =>
      ({ ...toCedar(shareWire({ id, source_path: path, status_message: message })), ...over });
    show(<SharesSection computer={ATLAS} />, [
      reply(shareRoutes.list, () => answers.ok(listAnswer(
        say('sh_1', '/a/none', SHARE_SENTENCES.NONE_CONNECTED),
        say('sh_2', '/a/partly', SHARE_SENTENCES.PARTLY_CONNECTED, PROJECT),
        say('sh_3', '/a/busy', SHARE_SENTENCES.SOURCE_NO_ANSWER),
        say('sh_4', '/a/restore', SHARE_SENTENCES.SOURCE_RESTORING),
        say('sh_5', '/a/off', SHARE_SENTENCES.SWITCHED_OFF_DRAINING, { enabled: false }),
      ))),
      reply(shareRoutes.incoming, () => answers.ok(listAnswer(say('sh_6', '/b/here', SHARE_SENTENCES.OWN_NOT_CONNECTED, { source_computer_id: CEDAR_ID, ...PROJECT })))),
    ]);
    const given = strings['given.title'];
    const words = (k: keyof typeof strings) => strings[k].replace('{{to}}', 'cedar').replace('{{from}}', 'atlas');
    const has = async (side: string, path: string, pill: keyof typeof strings, line: keyof typeof strings) => {
      const row = await rowOf(side, path);
      expect(within(row).getByText(strings[pill]), path).toBeInTheDocument();
      expect(within(row).getByText(words(line)), path).toBeInTheDocument();
    };
    await has(given, '/a/none', 'pill.unclear', 'line.unconfirmed');
    await has(given, '/a/partly', 'pill.unclear', 'line.unconfirmedSome');
    await has(given, '/a/busy', 'pill.interrupted', 'line.noAnswer');
    await has(given, '/a/restore', 'pill.waiting', 'line.restoring');
    await has(given, '/a/off', 'pill.off', 'line.stillOpen');
    await has(strings['received.title'], '/b/here', 'pill.unclear', 'line.unconfirmedHere');
    expect(screen.queryByText(words('line.off'))).toBeNull();
  }, 40000);

  it('a share whose answer leaves out where it appears is "not clear", never "on"', async () => {
    const { mount_path: _m, ...noPath } = shareStates.on;
    show(<SharesSection computer={ATLAS} />, shareRules({ shares: [{ ...noPath, target_computer_id: GRANITE_ID }] }));
    const row = await rowOf(strings['given.title'], '/home/ada/projects');
    expect(within(row).getByText(strings['pill.unclear'])).toBeInTheDocument();
    expect(within(row).queryByText(strings['pill.on'])).toBeNull();
    expect(within(row).queryByRole('button', { name: kitStrings['action.more'] })).toBeNull();
    expect(within(row).getByText(strings['line.unclear'])).toBeInTheDocument();
  }, 40000);

  it('a list that cannot be read shows its error with Retry, never "nothing shared"', async () => {
    show(<SharesSection computer={ATLAS} />, shareRules({ listFails: true }));
    expect((await screen.findAllByRole('button', { name: /retry|try again/i }, { timeout: 8000 })).length).toBeGreaterThan(0);
    expect(screen.queryByText(strings['given.empty'])).toBeNull();
    expect(screen.queryByText(strings['received.empty'])).toBeNull();
  }, 40000);

  it('an answer that is not a list is an error too, and rows it could not read are counted', async () => {
    show(<SharesSection computer={ATLAS} />, [
      reply(shareRoutes.list, () => answers.ok({ data: { not: 'a list' } })),
      reply(shareRoutes.incoming, () => answers.ok(listAnswer(sharedWithAtlas, { id: 'broken' }))),
    ]);
    expect((await screen.findAllByRole('button', { name: /retry|try again/i }, { timeout: 8000 })).length).toBeGreaterThan(0);
    expect(screen.queryByText(strings['given.empty'])).toBeNull();
    expect(await screen.findByText('1 shared folder could not be read and is not shown.')).toBeInTheDocument();
  }, 40000);

  it('says so when nothing is shared, from a list read whole', async () => {
    show(<SharesSection computer={ATLAS} />, shareRules({ shares: [] }));
    expect(await screen.findByText(strings['given.empty'], undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(await screen.findByText(interpolate(strings['given.emptyBody'], { name: 'atlas' }))).toBeInTheDocument();
    expect(await screen.findByText(strings['received.empty'])).toBeInTheDocument();
  }, 40000);
});

describe('SharesSection: every computer (Files only)', () => {
  it('has no switch on the computer page', async () => {
    show(<SharesSection computer={ATLAS} />, shareRules());
    await list(strings['given.title']);
    expect(screen.queryByRole('radiogroup', { name: strings['scope.label'] })).toBeNull();
  }, 40000);

  it('quiet.here: this computer\'s shares only, under the title', async () => {
    const elsewhere = shareWire({ id: 'sh_0902', source_computer_id: CEDAR_ID, target_computer_id: GRANITE_ID, source_path: '/var/www' });
    show(<SharesSection computer={ATLAS} quiet={{ none: 'Nothing shared.', here: true }} />, shareRules({ shares: [toCedar(shareStates.readWrite), sharedWithAtlas, elsewhere] }));
    const all = await list(strings['all.title']);
    await waitFor(() => expect(within(all).getAllByRole('listitem').length).toBe(2));
    expect(screen.queryByText('/var/www')).toBeNull();
    expect(screen.getByRole('heading', { name: strings.title })).toBeInTheDocument();
    expect(screen.queryByText('Nothing shared.')).toBeNull();
  }, 40000);

  it('on the Files page: the shares this computer has no part in stand on a card of their own', async () => {
    const elsewhere = shareWire({ id: 'sh_0902', source_computer_id: CEDAR_ID, target_computer_id: GRANITE_ID, source_path: '/var/www' });
    show(<SharesSection computer={ATLAS} quiet={{ none: '' }} />, shareRules({ shares: [toCedar(shareStates.readWrite), sharedWithAtlas, elsewhere] }));
    await waitFor(async () => expect(within(await list(strings['others.title'])).getAllByRole('listitem')).toHaveLength(1));
    expect(within(await list(strings['all.title'])).getAllByRole('listitem')).toHaveLength(2);
    expect(within(await list(strings['others.title'])).getByText('/var/www')).toBeInTheDocument();
  }, 40000);

  it('quiet.draw: the page draws the same shares itself, with every action, and the questions stay here', async () => {
    let got: readonly ShareTile[] = [];
    const draw = (tiles: readonly ShareTile[]) => { got = tiles; return <p>drawn by the page</p>; };
    show(<SharesSection computer={ATLAS} canWrite quiet={{ none: 'Nothing shared.', here: true, draw }} />, shareRules({ shares: [toCedar(shareStates.readWrite), sharedWithAtlas] }));
    expect(await screen.findByText('drawn by the page')).toBeInTheDocument();
    await waitFor(() => expect(got).toHaveLength(2));
    expect(screen.queryByRole('list', { name: strings['all.title'] })).toBeNull();
    const stop = got[0]!.menu.flatMap((e) => (e !== '-' && e.id === 'stop' ? [e] : []));
    expect(stop).toHaveLength(1);
    await act(async () => { stop[0]!.onAction(); });
    expect(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['stop.go'] })).toBeInTheDocument();
  }, 40000);

  it('quiet.here with no share: the one sentence, no button', async () => {
    show(<SharesSection computer={ATLAS} quiet={{ none: 'Nothing shared.', here: true }} />, shareRules({ shares: [] }));
    expect(await screen.findByText('Nothing shared.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: strings.title })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['act.share'] })).toBeNull();
  }, 40000);

  it('shows every share once, with both ends, when switched to all my computers', async () => {
    const elsewhere = shareWire({ id: 'sh_0902', source_computer_id: CEDAR_ID, target_computer_id: GRANITE_ID, source_path: '/var/www' });
    show(<SharesSection computer={ATLAS} scopes canWrite />, shareRules({ shares: [toCedar(shareStates.readWrite), sharedWithAtlas, elsewhere] }));
    await list(strings['given.title']);
    expect(screen.getByRole('radio', { name: 'atlas' })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: strings['scope.all'] }));
    const all = await list(strings['all.title']);
    await waitFor(() => expect(within(all).getAllByRole('listitem').length).toBe(3)); // 3 shares, none twice
    expect(within(all).getByText('/var/www')).toBeInTheDocument();
    // Each can be stopped, from its own menu.
    for (const row of within(all).getAllByRole('listitem')) expect(await menuOf(row)).toContain(strings['act.stop']);
    expect(screen.queryByRole('list', { name: strings['given.title'] })).toBeNull();
  }, 40000);
});
