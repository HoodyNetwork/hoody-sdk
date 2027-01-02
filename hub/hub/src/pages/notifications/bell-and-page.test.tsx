// drawn: the bell's window and the page are two drawings of the same groups, and only both frames beside each other show that they agree.
// Vitest: the bell's window and the page's list tell the same things in the same order (kit/newsOrder.ts): what needs the person, then
// what the Bots wrote, the newest first and three of them until the rest is asked for, then the notices.
import { beforeEach, expect, it } from 'vitest';
import { bootFixtureCore, type UnseenReport } from '@core';
import type { PageManifest } from '@kit/page';
import { render, renderPage, screen, waitFor, within } from '@app/testing';
/* eslint-disable no-restricted-imports -- test harness: the bell beside the page */
import { NewFromBots } from '@shell/bar/now/NewFromBots';
import { NowBody } from '@shell/bar/now/NowBody';
import { ShellDataProvider, type ShellData } from '@shell/context';
import { PagesProvider } from '@shell/pageLinks';
/* eslint-enable no-restricted-imports */
import { resetFixtureServer } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const bots = { id: 'bots', path: '/bots' } as unknown as PageManifest;
const FROM_BOTS = 'New from your Bots';
const said = (name: string, minutes: number, over: Partial<UnseenReport['report']> = {}): UnseenReport => ({
  key: `c1~global~${name.toLowerCase()}`, name, report: { seq: 1, at: Date.now() - minutes * 60_000, title: '', firstLine: `Words of ${name}.`, failed: false, ...over },
});
const shell = {
  realms: [], realmId: 'all', computers: [],
  botsNeedingYou: [{ id: 'chief', name: 'Chief', computerId: 'c1', realm: 'global', computerName: 'atlas' }],
  // As the shell hands them on: the failed run first, and what the Bots wrote in a list of its own.
  reports: { rows: [said('Scout', 40, { failed: true }), said('Digest', 20)], wrote: [said('Ada', 10, { message: true }), said('Notes', 30, { message: true })], atLeast: false },
} as unknown as ShellData;

const named = (link: Element, all: readonly string[]) => all.find((n) => link.textContent?.includes(n));
const BOTS = ['Ada', 'Digest', 'Notes', 'Scout'];

beforeEach(() => { bootFixtureCore(); resetFixtureServer(); });

it('one order in both, of the groups and of the Bots', async () => {
  const bell = render(
    <PagesProvider pages={[bots]}><ShellDataProvider value={shell}>
      <NowBody bots={{ rows: 4, body: <NewFromBots close={() => {}} /> }} needs={[{ kind: 'bot', key: 'b', name: 'Chief', href: '/bots' } as never]} close={() => {}}><h3>New</h3></NowBody>
    </ShellDataProvider></PagesProvider>,
  );
  await screen.findByText('Needs you');
  const inBell = screen.getAllByRole('heading').map((h) => h.textContent?.replace(/\d+$/, ''));
  const group = screen.getByRole('heading', { name: new RegExp(`^${FROM_BOTS}`) });
  expect(group.textContent).toBe(`${FROM_BOTS}4`);
  const botsInBell = within(group.parentElement!).getAllByRole('link').map((a) => named(a, BOTS));
  bell.unmount();

  await renderPage(page, { state: 'feed', path: '/notifications', shell });
  const list = await screen.findByRole('list', { name: FROM_BOTS }, { timeout: 8000 });
  const heads = () => [...screen.getByRole('table').querySelectorAll('tr[data-group-row] button[aria-expanded]')].map((b) => b.textContent ?? '');
  await waitFor(() => expect(heads().length).toBeGreaterThan(2), { timeout: 8000 });
  expect(heads()[0]).toMatch(new RegExp(`^${strings['period.needs']}`));
  expect(heads()[1]).toBe(`${FROM_BOTS}4`);
  expect(heads().slice(0, 2).map((h) => h.replace(/\d+$/, ''))).toEqual(inBell.slice(0, 2));
  expect(inBell[2]).toBe('New');
  expect(botsInBell).toEqual(['Ada', 'Digest', 'Notes']);
  expect(within(list).getAllByRole('link').map((a) => named(a, BOTS))).toEqual(botsInBell);
}, 30000);
