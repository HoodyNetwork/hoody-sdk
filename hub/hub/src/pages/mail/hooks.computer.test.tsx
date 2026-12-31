// Webhooks to a computer: the path's query shows as dots as a web address's does, and Resume says why while those
// webhooks are switched off instead of being refused. A computer list that is loading or was not read is not "no computers".
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import pick from '@kit/pick/strings.en.json';
import { served, world } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const ID = '400000000000000000000007';
const seen = () => document.body.textContent ?? '';
const row = (state: string, path: string) => ({ id: ID, kind: 'incoming', target_kind: 'computer', url: null, computer_id: fixtureWorld.computers[0]!.id, port: 8080, path, mailbox_ids: [], timeout_ms: 5000, on_timeout: 'spam', state, pause_reason: null, fail_streak: 0, secret_last4: 'k3Qz', created_at: NOW - 86400, updated_at: NOW - 86400 });
const rulesFor = (r: ReturnType<typeof row>) => [reply(routes.hooks, () => answers.ok({ items: [r] })), reply(routes.hook, () => answers.ok(r))];

async function openMenuItem(name: string): Promise<HTMLElement> {
  for (const m of screen.getAllByRole('button', { name: /more|actions|⋯/i })) {
    await userEvent.click(m);
    const item = screen.queryByRole('menuitem', { name: new RegExp(`^${name}`) });
    if (item) return item;
    await userEvent.keyboard('{Escape}');
  }
  throw new Error(`no menu item ${name}`);
}

describe('webhooks to a computer', () => {
  it('the list and the page dot out the path query; Show reveals it', async () => {
    const r = row('active', '/hook?token=s3cr3tValue');
    await renderPage(page, { path: '/mail/hooks', rules: rulesFor(r) });
    await waitFor(() => expect(seen()).toContain('/hook?•••'), WAIT);
    expect(seen()).not.toContain('s3cr3tValue');
    cleanup();
    await renderPage(page, { path: `/mail/hooks/${ID}`, rules: rulesFor(r) });
    const show = await screen.findByRole('button', { name: strings['hook.urlShow'] }, WAIT);
    expect(seen()).not.toContain('s3cr3tValue');
    await userEvent.click(show);
    await waitFor(() => expect(seen()).toContain('/hook?token=s3cr3tValue'), WAIT);
    cleanup();
  });

  it('Resume on a paused computer webhook is off with the reason while those are switched off', async () => {
    const r = row('paused', '/mail');
    const sets: unknown[] = [];
    await renderPage(page, { path: `/mail/hooks/${ID}`, rules: [...rulesFor(r), reply(routes.hookSet, (q) => { sets.push(q.body); return answers.ok(r); }), ...world({ computerHooksOff: true })] });
    await screen.findByRole('button', { name: strings['hook.sendTest'] }, WAIT);
    await waitFor(() => expect(served.account).toBeGreaterThan(0), WAIT);
    const resume = await openMenuItem(strings['hook.resume']);
    await waitFor(() => expect(resume.getAttribute('aria-disabled')).toBe('true'), WAIT);
    expect(seen()).toContain(strings['rollout.computerHooks']);
    await userEvent.click(resume);
    expect(sets).toEqual([]);
    cleanup();
  });

  it('with them on, Resume is offered as before', async () => {
    const r = row('paused', '/mail');
    await renderPage(page, { path: `/mail/hooks/${ID}`, rules: [...rulesFor(r), ...world()] });
    await screen.findByRole('button', { name: strings['hook.sendTest'] }, WAIT);
    await waitFor(() => expect(served.account).toBeGreaterThan(0), WAIT);
    const resume = await openMenuItem(strings['hook.resume']);
    expect(resume.getAttribute('aria-disabled')).not.toBe('true');
    cleanup();
  });

  it.each([['unknown', pick.failedShort], ['loading', pick['computer.loading']]] as const)('the computer list is %s: the field says so, and nothing says that there are no computers', async (computersRead, words) => {
    await renderPage(page, { path: '/mail/hooks?new=1', rules: world(), shell: { realms: [], realmId: 'all', computers: [], computersRead, retryComputers: () => undefined } });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['hook.add']) }, WAIT);
    const target = await within(d).findByRole('radio', { name: new RegExp(strings['hook.target.computer']) }, WAIT);
    await waitFor(() => expect(target).toBeEnabled(), WAIT);
    await userEvent.click(target);
    expect(await within(d).findByText(words, undefined, WAIT)).toBeInTheDocument();
    expect(seen()).not.toContain(strings['hook.noComputers']);
    expect(seen()).toContain(strings['need.computer']);
    // The field only says it in short: opened, the list says it in full.
    if (computersRead === 'unknown') {
      await userEvent.click(within(d).getByText(words));
      expect(await screen.findByText(pick.failed, undefined, WAIT)).toBeInTheDocument();
    }
    cleanup();
  });
});
