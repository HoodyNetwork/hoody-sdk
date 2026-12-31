// How many of the person's computers are on a server. The number stands beside a button that restarts the whole machine, so
// it is the account's, from a list read to its end, or it is not stated: a page still out, a page that failed. From a list of
// several pages the question says "at least": pages read one after the other can lack a computer, and a number too small
// reads as safe. The list itself stays the picked realm's.
import { accountContainersRoute, answers, containersRoute, fixtureWorld, reply, type FixtureRule } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
import { interpolate } from '@kit';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computers } from './fixtures';
import page from './page';
import sd from './parts/ServerDetail.strings.en.json';
import wall from './parts/inside/all/strings.en.json';
import strings from './strings.en.json';
import type { Computer } from './types';

const T = { timeout: 15000 };
const SERVER = fixtureWorld.servers[0]!; // a whole machine the person rents, so its panel offers Force reboot
const REALM = fixtureWorld.realms[0]!.id;
const base = computers.find((c) => c.server_id === SERVER.id)!;
const many = (from: number, n: number, realm_ids: string[]): Computer[] =>
  Array.from({ length: n }, (_, i) => ({ ...base, id: (from + i).toString(16).padStart(24, 'c'), name: `bulk-${from + i}`, realm_ids }));

/** held: the second page waits for it. */
const world = { here: [] as Computer[], all: [] as Computer[], fail: 0, held: undefined as Promise<void> | undefined };
beforeEach(() => { world.here = []; world.all = many(1, 156, []); world.fail = 0; world.held = undefined; });
const pageOf = async (rows: Computer[], n: number) => {
  if (n === 2) await world.held;
  if (n === 2 && world.fail > 0) { world.fail--; return answers.refused(500, 'SERVER_ERROR'); }
  return answers.ok({ data: { computers: rows.slice((n - 1) * 100, n * 100), pagination: { totalPages: Math.max(1, Math.ceil(rows.length / 100)), total: rows.length } } });
};
const rules: FixtureRule[] = [
  reply(containersRoute, (r) => pageOf(world.here, Number(r.query.page ?? 1)), { when: (r) => r.query.include_expired !== 'true' }),
  reply(accountContainersRoute, (r) => pageOf(world.all, Number(r.query.page ?? 1))),
];
const open = (realm: string) => renderPage(page, { path: `/computers/servers?server=${SERVER.name}`, realm, rules });
const panel = () => screen.findByRole('dialog', { name: SERVER.display_name }, T);
/** The server beside its computers, on the page behind the window. */
const plate = () => screen.getByRole('region', { name: SERVER.display_name, hidden: true });
const question = async () => {
  // Server control is a fold of the window.
  const fold = await within(await panel()).findByRole('button', { name: new RegExp(`^${sd['sd.control']}`) }, T);
  if (fold.getAttribute('aria-expanded') !== 'true') await userEvent.click(fold);
  await userEvent.click(await within(await panel()).findByRole('button', { name: sd['sd.cmd.reboot.forced.run'] }, T));
  return screen.findByRole('alertdialog', undefined, T);
};
const count = (n: number) => interpolate(sd['sd.cmd.confirm.on_other'], { count: n });
const atLeast = (n: number) => interpolate(sd['sd.cmd.confirm.atLeast_other'], { count: n });

describe('computers: how many are on a server', () => {
  it('a realm picked, none of its computers there: card, panel and question name the account\'s 156, over two pages', async () => {
    await open(REALM);
    const p = await panel();
    expect(await within(p).findByText(interpolate(sd['sd.computersRealmElse_other'], { count: 156 }), undefined, T)).toBeInTheDocument();
    expect(within(p).queryByText(sd['sd.computersNone'])).toBeNull();
    expect(within(await question()).getByText(atLeast(156))).toBeInTheDocument();
    expect(plate()).toHaveTextContent(interpolate(wall['free.elsewhere_other'], { count: 156 }));
  }, 40000);

  it('a realm picked with some there: its own are listed, and the number is the whole one', async () => {
    world.here = many(1, 2, [REALM]);
    await open(REALM);
    const p = await panel();
    expect(await within(p).findByText(interpolate(sd['sd.computersRealmPart_other'], { count: 156 }), undefined, T)).toBeInTheDocument();
    expect(within(p).getByText('bulk-1')).toBeInTheDocument();
    expect(within(p).queryByText('bulk-3')).toBeNull();
    expect(within(await question()).getByText(atLeast(156))).toBeInTheDocument();
  }, 40000);

  it('a realm picked, the account\'s list fits one page: the number as it is', async () => {
    world.all = many(1, 20, []);
    await open(REALM);
    const d = await question();
    await waitFor(() => expect(within(d).getByText(count(20))).toBeInTheDocument(), T);
  }, 40000);

  it('a realm picked, a later page of the account fails: no number anywhere, never "none of yours"', async () => {
    world.fail = 99;
    await open(REALM);
    const p = await panel();
    expect(await within(p).findByText(sd['sd.computersRealmNone'], undefined, T)).toBeInTheDocument();
    expect(within(p).queryByText(sd['sd.computersNone'])).toBeNull();
    expect(within(await question()).getByText(sd['sd.cmd.confirm.unknown'])).toBeInTheDocument();
    expect(plate()).not.toHaveTextContent(/not listed here/);
    expect(document.body).not.toHaveTextContent('100 of your computers');
  }, 40000);

  it('all realms, the second page out: the cards still count, no number yet; once it is in, at least that many', async () => {
    world.here = world.all;
    let land: () => void = () => undefined;
    world.held = new Promise((ok) => { land = ok; });
    await open('all');
    const d = await question();
    expect(within(d).getByText(sd['sd.cmd.confirm.unknown'])).toBeInTheDocument();
    expect(document.body.textContent?.match(/.{0,40}(\b0 computers|\b100 computers|and \d+ more).{0,40}/)?.[0]).toBeUndefined();
    land();
    await waitFor(() => expect(within(d).getByText(atLeast(156))).toBeInTheDocument(), T);
  }, 40000);

  it('all realms, a page that fails: no number, and the panel says that there may be more', async () => {
    world.here = world.all;
    world.fail = 99;
    await open('all');
    const p = await panel();
    expect(await within(p).findByText(sd['sd.computersPartial'], undefined, T)).toBeInTheDocument();
    expect(within(await question()).getByText(sd['sd.cmd.confirm.unknown'])).toBeInTheDocument();
  }, 40000);

  it('the server list of Get a computer: the whole number, and none while a page is missing', async () => {
    world.here = world.all;
    world.fail = 99;
    const create = async () => {
      await renderPage(page, { path: '/computers?get=1', realm: 'all', rules });
      const d = await screen.findByRole('dialog', { name: strings['create.title'] }, T);
      // The dropdown opens over the form: the list, and beside it what is known of the server under the pointer.
      await userEvent.click(await within(d).findByRole('button', { name: /Swift Otter|Vivid Hawk|Bright Lynx/ }, T));
      await userEvent.hover(await screen.findByRole('option', { name: new RegExp(SERVER.display_name) }, T));
    };
    await create();
    expect(document.body).not.toHaveTextContent(/Computers\s*(100|156)/);
    cleanup();
    world.fail = 0;
    await create();
    await waitFor(() => expect(document.body).toHaveTextContent(/Computers\s*156/), T);
  }, 60000);

  it('why a project can\'t be deleted: the whole number, and none while a page is missing', async () => {
    // Not the first project: that one can never be deleted, for another reason.
    const acme = fixtureWorld.projects[1]!;
    world.here = world.all = world.all.map((c) => ({ ...c, project_id: acme.id }));
    world.fail = 99;
    const why = async () => {
      await renderPage(page, { path: '/computers/projects', realm: 'all', rules });
      const row = await screen.findByRole('region', { name: acme.name }, T);
      await userEvent.click(within(row).getByRole('button', { name: interpolate(wall['project.menu'], { name: acme.name }) }));
      return within(await screen.findByRole('menu')).getByRole('menuitem', { name: new RegExp(strings['proj.delete']) });
    };
    const partial = await why();
    expect(partial).toHaveAttribute('aria-disabled', 'true');
    expect(partial).not.toHaveTextContent('100');
    expect(partial).toHaveTextContent(strings['proj.deleteHasSome']);
    cleanup();
    world.fail = 0;
    expect(await why()).toHaveTextContent(interpolate(strings['proj.deleteHas_other'], { count: 156 }));
  }, 60000);

  it('all realms, one whole page: as ever', async () => {
    world.here = world.all = many(1, 3, [REALM]);
    await open('all');
    expect(within(await question()).getByText(count(3))).toBeInTheDocument();
    world.here = world.all = [];
  }, 40000);
});
