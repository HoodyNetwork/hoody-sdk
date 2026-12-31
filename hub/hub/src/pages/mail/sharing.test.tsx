// A mailbox's sharing section: the owner shares the mailbox with one of their projects or stops sharing. Before Share
// confirms, the dialog lists the project's people at their project levels; afterwards the people show read only, with a
// link to where the project's people are managed. The mail page never adds, changes or removes a person. A member sees
// the same list without controls; a key pinned to one realm sees the section off and never asks for projects or people.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { fixtureWorld, reply } from '@core';
import type * as Core from '@core';
import { mailTable } from './data';
import { MB_SHARED, MEMBER_NAMES, PD_TWO } from './fixtures';
import { routes } from './routes';
import page from './page';
import strings from './strings.en.json';

const h = vi.hoisted(() => ({ pinned: null as string | null }));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return { ...core, useRealms: () => (h.pinned ? { selected: h.pinned, pinned: h.pinned, rows: null } : core.useRealms()) };
});

const PATH = `/mail/addresses/${MB_SHARED}?section=sharing`;
const [GAZELLE, RAVEN, KOALA] = MEMBER_NAMES as [string, string, string];
const PROJECT = fixtureWorld.projects[1]!.name;
/** Its row in the list of projects: its name, then what stands beside it. */
const PICK = new RegExp(`^${PROJECT}`);
const WAIT = { timeout: 15000 };

/** The people's list. On the mailbox's screen its part is named by the same words (its heading): the list is the dl. */
const list = async (root: HTMLElement | typeof screen = screen) => {
  const named = root === screen ? await screen.findAllByLabelText(strings['share.members'], undefined, WAIT) : await within(root as HTMLElement).findAllByLabelText(strings['share.members'], undefined, WAIT);
  return named.find((x) => x.tagName === 'DL') ?? named[0]!;
};
const rowOf = async (name: string, root?: HTMLElement) => {
  const l = await list(root ?? screen);
  // One row a person: the name (the row's term) and the level (its value) share a row of the list.
  const row = within(l).getByText(name).closest('dt')?.parentElement;
  if (!row) throw new Error(`no row ${name}`);
  return row as HTMLElement;
};

/** Stop sharing is in the Sharing section's menu (never a button beside Manage people): open it and give back the item. */
const stopItem = async () => {
  const section = await screen.findByRole('region', { name: strings['share.title'] }, WAIT);
  await userEvent.click(await within(section).findByRole('button', { name: /More actions/ }, WAIT));
  return screen.findByRole('menuitem', { name: new RegExp(strings['share.stop']) }, WAIT);
};

/** True when the Sharing section has no menu: Stop sharing is its only item, so no menu means it is not offered. */
const noMenu = () => within(screen.getByRole('region', { name: strings['share.title'] })).queryByRole('button', { name: /More actions/ }) === null;

afterEach(() => {
  h.pinned = null;
  cleanup();
});

describe('mail: sharing a mailbox', () => {
  it('lists who has access at their project level, read only, with the project it is shared with', async () => {
    await renderPage(page, { state: 'shared', path: PATH });
    const l = await list();
    for (const n of [GAZELLE, RAVEN, KOALA]) expect(within(l).getByText(n)).toBeInTheDocument();
    expect(within(await rowOf(GAZELLE)).getByText(strings['share.level.delete'])).toBeInTheDocument();
    expect(within(await rowOf(RAVEN)).getByText(strings['share.level.edit'])).toBeInTheDocument();
    expect(within(await rowOf(KOALA)).getByText(strings['share.level.read'])).toBeInTheDocument();
    // All three levels render as uniform dot+word StatusPills with distinct tones (neutral, info, ok).
    const mark = async (n: string, level: 'read' | 'edit' | 'delete') => {
      const el = within(await rowOf(n)).getByText(strings[`share.level.${level}`]);
      const pill = el.closest('[class*="pill"]');
      return pill ? 'pill' : el.tagName === 'DD' ? 'words' : el.closest('[data-hx-tag]') ? 'tag' : 'other';
    };
    expect([await mark(KOALA, 'read'), await mark(RAVEN, 'edit'), await mark(GAZELLE, 'delete')]).toEqual(['pill', 'pill', 'pill']);
    const tones = await Promise.all([
      [KOALA, 'read'],
      [RAVEN, 'edit'],
      [GAZELLE, 'delete'],
    ].map(async ([n, level]) => within(await rowOf(n!)).getByText(strings[`share.level.${level as 'read' | 'edit' | 'delete'}`]).closest('[class*="pill"]')?.className ?? ''));
    expect(new Set(tones).size).toBe(3);
    // Each level ends its row, on the edges of the "Shared with" row above: the people and the project are the same
    // kind of list (name at the row's start, value at its end), never names with a pill wherever the name ends.
    expect(screen.getByText(PROJECT)).toBeInTheDocument();
    const projectList = screen.getByText(strings['share.project']).closest('dl')!;
    expect(l.tagName).toBe('DL');
    expect(l.parentElement!.className).toBe(projectList.parentElement!.className);
    for (const n of [GAZELLE, RAVEN, KOALA]) expect((await rowOf(n)).lastElementChild!.tagName).toBe('DD');
    // A person's name is who the row is about: the kit draws it as a name (ink, strong), never as the muted label of a
    // property, which "Shared with" stays.
    for (const n of [GAZELLE, RAVEN, KOALA]) expect(within(l).getByText(n).className, n).toMatch(/factName/);
    expect(screen.getByText(strings['share.project']).className).not.toMatch(/factName/);
    // The people are a part of their own, under their own heading, not one run with the project's row.
    expect(screen.getByRole('heading', { name: strings['share.members'] })).toBeInTheDocument();
    expect(l).not.toBe(projectList);
    // People are managed with the project, never here.
    expect(within(l).queryByRole('button', { name: /More actions/ })).toBeNull();
    // The way to manage them is a quiet action for the owner (never the section's marked one): it leaves this page.
    expect(screen.getByRole('button', { name: strings['share.people'] })).toHaveAttribute('data-variant', 'secondary');
    // No full id on screen.
    expect(document.body.textContent).not.toMatch(/[0-9a-f]{24}/);
  });

  it('uses the same level names as the Computers page', async () => {
    // Read as data: the mail page imports nothing from the Computers page but its public links.
    const computers = JSON.parse(readFileSync(join(import.meta.dirname, '../computers/strings.en.json'), 'utf8')) as Record<string, string>;
    expect(strings['share.level.read']).toBe(computers['pp.lvl.read']);
    expect(strings['share.level.edit']).toBe(computers['pp.lvl.edit']);
    expect(strings['share.level.delete']).toBe(computers['pp.lvl.delete']);
  });

  it('stops sharing after a confirm, then offers the projects to share with again', async () => {
    await renderPage(page, { state: 'shared', path: PATH });
    await list();
    await userEvent.click(await stopItem());
    const d = await screen.findByRole('alertdialog', undefined, WAIT);
    expect(within(d).getByText(strings['share.stopBody'])).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: strings['share.stop'] }));
    expect(await screen.findByText(strings['share.otp'], undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByLabelText(strings['share.members'])).toBeNull();
    // Share is off until a project is picked.
    expect(screen.getByRole('button', { name: strings['share.go'] })).toHaveAttribute('aria-disabled', 'true');
  });

  it('lists the picked project\'s people before Share confirms, then shares', async () => {
    await renderPage(page, { path: PATH });
    expect(await screen.findByText(strings['share.otp'], undefined, WAIT)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: new RegExp(strings['share.pick']) }));
    await userEvent.click(await screen.findByRole('option', { name: PICK }, WAIT));
    await userEvent.click(screen.getByRole('button', { name: strings['share.go'] }));
    const d = await screen.findByRole('alertdialog', { name: strings['share.confirmTitle'].replace('{{project}}', PROJECT) }, WAIT);
    expect(within(d).getByText(strings['share.confirmBody'].replace('{{project}}', PROJECT))).toBeInTheDocument();
    // Everybody it will be shared with, by name.
    for (const n of [GAZELLE, RAVEN, KOALA]) expect(within(await list(d)).getByText(n)).toBeInTheDocument();
    expect(within(await rowOf(RAVEN, d)).getByText(strings['share.level.edit'])).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: strings['share.go'] }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), WAIT);
    expect(await stopItem()).toBeInTheDocument();
    expect(within(await list()).getByText(GAZELLE)).toBeInTheDocument();
  });

  it('cancelling the confirm shares nothing', async () => {
    // Every change of the mailbox the page sends is counted: a cancelled confirm sends none.
    let sent = 0;
    const counted = reply(routes.mailboxSet, () => { sent += 1; return { status: 500, body: { statusCode: 500, message: 'SERVER_ERROR' } }; });
    await renderPage(page, { path: PATH, rules: [counted] });
    await screen.findByText(strings['share.otp'], undefined, WAIT);
    await userEvent.click(screen.getByRole('button', { name: new RegExp(strings['share.pick']) }));
    await userEvent.click(await screen.findByRole('option', { name: PICK }, WAIT));
    await userEvent.click(screen.getByRole('button', { name: strings['share.go'] }));
    const d = await screen.findByRole('alertdialog', undefined, WAIT);
    await userEvent.click(within(d).getByRole('button', { name: /Cancel/ }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), WAIT);
    await new Promise((r) => setTimeout(r, 300));
    expect(sent).toBe(0);
    // Still not shared: Share is still offered, and the section has no menu (the menu exists only to stop sharing).
    expect(screen.getByRole('button', { name: strings['share.go'] })).toBeInTheDocument();
    expect(noMenu()).toBe(true);
  });

  describe('an account with more projects than one page of the list holds', () => {
    const wire = (i: number) => ({ id: String(i).padStart(24, '0'), user_id: fixtureWorld.account.id, alias: `Filler ${i}`, color: '#3B82F6', is_default: false, realm_ids: [] });
    /** 130 others, then the project of these tests: on the second page. */
    const rows = [...Array.from({ length: 130 }, (_, i) => wire(i)), { ...wire(999), id: fixtureWorld.projects[1]!.id, alias: PROJECT }];
    const paged = reply(routes.projects, (req) => {
      const n = Number(req.query.page ?? 1);
      return { status: 200, body: { statusCode: 200, message: 'OK', data: { projects: rows.slice((n - 1) * 100, n * 100), pagination: { total: rows.length, page: n, limit: 100, totalPages: 2 } } } };
    });

    it('a project of a later page is found by its name and can be shared with', async () => {
      await renderPage(page, { path: PATH, rules: [paged] });
      await screen.findByText(strings['share.otp'], undefined, WAIT);
      await userEvent.click(screen.getByRole('button', { name: new RegExp(strings['share.pick']) }));
      await userEvent.type(await screen.findByRole('combobox', { name: new RegExp(strings['share.pick']) }, WAIT), PROJECT);
      await userEvent.click(await screen.findByRole('option', { name: PICK }, WAIT));
      await userEvent.click(screen.getByRole('button', { name: strings['share.go'] }));
      expect(await screen.findByRole('alertdialog', { name: strings['share.confirmTitle'].replace('{{project}}', PROJECT) }, WAIT)).toBeInTheDocument();
    });

    it('a mailbox shared with a project of a later page names it', async () => {
      await renderPage(page, { state: 'shared', path: PATH, rules: [paged] });
      await list();
      expect(await screen.findByText(PROJECT, undefined, WAIT)).toBeInTheDocument();
    });
  });

  it('a member sees who has access, read only', async () => {
    await renderPage(page, { state: 'memberRead', path: PATH });
    const l = await list();
    for (const n of [GAZELLE, RAVEN, KOALA]) expect(within(l).getByText(n)).toBeInTheDocument();
    expect(within(l).queryByRole('button', { name: /More actions/ })).toBeNull();
    // A member is never offered Stop sharing: it lives in the section's menu, so the section has no menu at all.
    expect(noMenu()).toBe(true);
    // Nor the way to manage the project's people: a member cannot manage them.
    expect(screen.queryByRole('button', { name: strings['share.people'] })).toBeNull();
  });

  it('a member whose read leaves the project out is told only the owner changes sharing', async () => {
    // The API sends the project, realms and retention to the owner only: a member's read leaves them out.
    const read = { id: MB_SHARED, address: `orders@${PD_TWO.name}`, display_name: 'Orders', signature_text: null, state: 'active', role: 'read', unread: { inbox: 0, held: 0, spam: 0 },
      storage: { used_bytes: 1_000, max_bytes: 1024 * 1024 * 1024, as_of: null }, plus_addressing: true, created_at: 1_700_000_000, revision: 1 };
    await renderPage(page, { state: 'memberRead', path: PATH, rules: [reply(routes.mailbox, () => ({ status: 200, body: { statusCode: 200, message: 'OK', data: read } }))] });
    const sharing = (await screen.findByRole('heading', { name: strings['share.title'] }, WAIT)).closest('section') as HTMLElement;
    expect(await within(sharing).findByText(strings['role.owner'], undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByText(strings['share.unknown'])).toBeNull();
    expect(screen.queryByText(strings['tok.realm'])).toBeNull();
    expect(screen.queryByLabelText(strings['share.members'])).toBeNull();
    expect(screen.queryByRole('button', { name: strings['share.go'] })).toBeNull();
  });

  it('a frozen account says so above the mail list', async () => {
    await renderPage(page, { state: 'accountFrozen', path: '/mail' });
    expect((await screen.findAllByText(strings['account.stopped.frozen'], undefined, WAIT)).length).toBeGreaterThan(0);
  });

  it('a frozen account cannot share', async () => {
    await renderPage(page, { state: 'accountFrozen', path: PATH });
    await screen.findByText(strings['share.otp'], undefined, WAIT);
    expect(screen.getByRole('button', { name: strings['share.go'] })).toHaveAttribute('aria-disabled', 'true');
  });

  it('a key pinned to one realm sees the section off with its reason', async () => {
    h.pinned = fixtureWorld.realms[0]!.id;
    await renderPage(page, { state: 'shared', path: PATH });
    // The sharing section's own reason (the webhooks and forwarding rules section says the same for its own reads).
    const section = await screen.findByRole('region', { name: strings['share.title'] }, WAIT);
    expect(await within(section).findByText(strings['tok.realm'], undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByLabelText(strings['share.members'])).toBeNull();
    expect(screen.queryByText(GAZELLE)).toBeNull();
    expect(screen.queryByRole('button', { name: strings['share.people'] })).toBeNull();
  });

  it('a mailbox read that leaves its project out proves no share and no stop', () => {
    type Change = { identity?: (v: unknown) => unknown; proves?: (identity: unknown, answers: readonly (readonly unknown[])[]) => unknown };
    const c = (mailTable.changes as Record<string, Change>)['mailboxShare']!;
    const stop = c.identity?.({ id: MB_SHARED, project: null });
    const share = c.identity?.({ id: MB_SHARED, project: 'p1' });
    expect(c.proves?.(stop, [[{ id: MB_SHARED }]])).toBeUndefined();
    expect(c.proves?.(stop, [[{ id: MB_SHARED, projectId: null }]])).toBe('applied');
    expect(c.proves?.(share, [[{ id: MB_SHARED }]])).toBeUndefined();
    expect(c.proves?.(share, [[{ id: MB_SHARED, projectId: 'p1' }]])).toBe('applied');
  });
});
