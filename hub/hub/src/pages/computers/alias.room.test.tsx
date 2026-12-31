// The window that adds an address to a computer says how many such addresses its server has and may have, and that none is left.
import { expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import { aliasRoutes, fixtureWorld, reply } from '@core';
import page from './page';

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const world = (limit: number) => [reply(aliasRoutes.list, { status: 200, body: { data: { count: 0, aliases: [], servers: [{ server_id: atlas.server_id, used: 5, limit }] } } })];
const open = async (max: number) => {
  await renderPage(page, { path: '/computers?sel=atlas&alias=new', realm: 'all', rules: world(max) as never });
  return within(await screen.findByRole('dialog', undefined, { timeout: 15000 }));
};

it('says how many there are of how many', async () => {
  const d = await open(50);
  expect(await d.findByText('5 of 50 used on Swift Otter', undefined, { timeout: 15000 })).toBeInTheDocument();
  expect(d.queryByText(/None left/)).toBeNull();
}, 40000);

it('says that none is left', async () => {
  const d = await open(5);
  expect(await d.findByText(/^Computer address\. None left on Swift Otter/, undefined, { timeout: 15000 })).toBeInTheDocument();
}, 40000);
