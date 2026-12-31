/* eslint-disable no-restricted-globals -- these tests read the browser's storage to prove which records of a change are left there */
// Vitest: the same press again. A create lost again and again stays one notice and one stored record, and leaves neither once
// it is over; two presses in one moment send once and keep the question open; Check again proves a delete in a list too long
// to be read to its end.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, chooseComputer, fixtureWorld, reply, type FixtureRequest } from '@core';
import { resetFixtureServer } from '../fixtures';
import page from '../page';
import { PAGES_MAX } from './data';
import { addressRoutes as routes } from './routes';
import strings from './strings.en.json';

vi.setConfig({ testTimeout: 60_000 });
afterEach(() => {
  cleanup();
  resetFixtureServer();
  localStorage.removeItem('hub.v3.changes');
});

const SLOW = { timeout: 20_000 };
const say = (key: keyof typeof strings, vars: Record<string, string>) => Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, v), strings[key] as string);
const starts = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const open = (state: string, path: string, rules: unknown[] = []) => renderPage(page, { path, state, rules: rules as never });
/** A window by its title; the window of one address by the address it shows first. */
const drawer = (name: string) => name.endsWith('.hoody.link')
  ? waitFor(() => {
    const d = screen.getByRole('dialog', { name: strings['edit.title'] });
    expect(d).toHaveTextContent(`https://${name}/`);
    return d;
  }, SLOW)
  : screen.findByRole('dialog', { name: starts(name) }, SLOW);
/** What the browser keeps of the changes under this lock: every one counts against what one account may have waiting. */
const stored = (lock: string) => (JSON.parse(localStorage.getItem('hub.v3.changes') ?? '[]') as unknown[]).filter((r) => JSON.stringify(r).includes(lock));
/** Two presses before the page drew the first one. */
const twice = (b: HTMLElement) => act(() => { b.click(); b.click(); });
const nameField = (form: HTMLElement) => within(form).getByRole('textbox', { name: starts(strings['f.name']) }) as HTMLInputElement;
const again = (form: HTMLElement) => within(form).findByRole('button', { name: strings['new.again'] }, SLOW);

/** The form with its app and its name in place, so it can be sent at once. */
async function filled(rules: unknown[]): Promise<{ form: HTMLElement; go: HTMLElement; label: string }> {
  await open('addressesApps', '/domains/addresses?new=1', rules);
  act(() => void chooseComputer(fixtureWorld.computer('atlas')));
  const form = await drawer(strings['new.title']);
  await within(form).findByRole('button', { name: /node, port 3000/ }, SLOW);
  await waitFor(() => expect(nameField(form).value).toMatch(/-\d\d$/), SLOW);
  return { form, go: within(form).getAllByRole('button', { name: strings['new.go'] }).at(-1)!, label: nameField(form).value };
}

describe('a create that is lost', () => {
  it('again and again is one notice and one record, and once it is made there is neither', async () => {
    let tries = 0;
    const { form, go, label } = await filled([reply(routes.create, answers.pending5xx(502), { when: () => (tries += 1) < 4 })]);
    const user = userEvent.setup();
    await user.click(go);
    const text = say('held.add', { host: `${label}.hoody.link` });
    for (const n of [1, 2, 3]) {
      if (n > 1) await user.click(await again(form));
      await waitFor(() => {
        expect(tries).toBe(n);
        expect(within(form).getAllByText(text)).toHaveLength(1);
        expect(stored('addresses.add')).toHaveLength(1);
      }, SLOW);
    }
    await user.click(await again(form));
    await drawer(`${label}.hoody.link`);
    expect(screen.queryByText(text)).toBeNull();
    expect(stored('addresses.add')).toHaveLength(0);
  });
  it('twice, and found by Check again: both tries are over', async () => {
    let tries = 0;
    let found: string | null = null;
    const list = () => found === null ? answers.pending5xx(503) : answers.ok({ statusCode: 200, data: { next_cursor: null, addresses: [{
      id: `ad_${'9'.repeat(24)}`, url: `https://${found}.hoody.link/`, domain: 'hoody.link', label: found, state: 'live', state_reason: null, frozen_reason: null, enabled: true, dns: 'ready',
      target: { protocol: 'http', port: 3000 }, computer_id: fixtureWorld.computer('atlas').id, project_id: null, move: null, created_at: '2026-12-22T18:00:00.000Z', changed_at: '2026-12-22T18:00:00.000Z',
    }] } });
    const { form, go, label } = await filled([reply(routes.create, answers.pending5xx(502), { when: () => { tries += 1; return true; } }), reply(routes.list, list)]);
    const user = userEvent.setup();
    await user.click(go);
    await user.click(await again(form));
    await waitFor(() => expect(tries).toBe(2), SLOW);
    found = label;
    await waitFor(() => expect(within(form).getAllByRole('button', { name: 'Check again' }).at(-1)).not.toHaveAttribute('aria-disabled', 'true'), SLOW);
    await user.click(within(form).getAllByRole('button', { name: 'Check again' }).at(-1)!);
    await waitFor(() => {
      expect(within(form).queryByRole('button', { name: strings['new.again'] })).toBeNull();
      expect(stored('addresses.add')).toHaveLength(0);
    }, SLOW);
  });
  it('and no longer tracked leaves nothing behind', async () => {
    const { form, go } = await filled([reply(routes.create, answers.pending5xx(502))]);
    const user = userEvent.setup();
    await user.click(go);
    await again(form);
    expect(stored('addresses.add')).toHaveLength(1);
    await user.click(within(form).getByRole('button', { name: /Stop tracking/ }));
    await user.click(within(await screen.findByRole('alertdialog', undefined, SLOW)).getByRole('button', { name: 'Stop tracking anyway' }));
    await waitFor(() => expect(within(form).queryByRole('button', { name: strings['new.again'] })).toBeNull(), SLOW);
    await waitFor(() => expect(stored('addresses.add')).toHaveLength(0), SLOW);
  });
  it.each([['ADDRESS_FROZEN', 409], ['COMPUTER_NOT_FOUND', 404]] as const)('and then refused for good (%s): the form is back', async (code, status) => {
    let tries = 0;
    const { form, go } = await filled([reply(routes.create, () => ((tries += 1) === 1 ? answers.pending5xx(502) : answers.refused(status, code)))]);
    const user = userEvent.setup();
    await user.click(go);
    await user.click(await again(form));
    expect(await within(form).findByText(strings[`refusal.${code}`], undefined, SLOW)).toBeTruthy();
    expect(within(form).queryByRole('button', { name: strings['new.again'] })).toBeNull();
    expect(nameField(form)).toBeTruthy();
    expect(stored('addresses.add')).toHaveLength(0);
  });
});

it('lost changes of two addresses are two notices', async () => {
  await open('addressesHeld', '/domains/addresses');
  const user = userEvent.setup();
  for (const name of ['release-notes', 'signup-form']) {
    const row = (await screen.findByText(`${name}.hoody.link`, undefined, SLOW)).closest('tr') as HTMLElement;
    await user.click(within(row).getByRole('button', { name: /Row actions/ }));
    // It opens a question, so the menu writes dots after its name.
    await user.click(await within(await screen.findByRole('menu', undefined, SLOW)).findByRole('menuitem', { name: starts(strings['act.off']) }, SLOW));
    await user.click(within(await screen.findByRole('alertdialog', undefined, SLOW)).getByRole('button', { name: strings['act.off'] }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), SLOW);
    expect(await screen.findByText(say('held.set', { host: `${name}.hoody.link` }), undefined, SLOW)).toBeTruthy();
  }
  for (const name of ['release-notes', 'signup-form']) expect(screen.getByText(say('held.set', { host: `${name}.hoody.link` }))).toBeTruthy();
});

describe('two presses in one moment', () => {
  it('make one address, and send it again once', async () => {
    const sent: FixtureRequest[] = [];
    const { form, go } = await filled([reply(routes.create, answers.pending5xx(502, 50), { when: (req) => { sent.push(req); return true; } })]);
    twice(go);
    const b = await again(form);
    expect(sent).toHaveLength(1);
    await waitFor(() => expect(b).not.toHaveAttribute('aria-disabled', 'true'), SLOW);
    twice(b);
    await waitFor(() => expect(sent.length).toBeGreaterThan(1), SLOW);
    await act(() => new Promise((r) => { setTimeout(r, 300); }));
    expect(sent).toHaveLength(2);
    expect(new Set(sent.map((r) => r.idem)).size).toBe(1);
  });
  it('on Delete leave the question open until the first one is answered', async () => {
    let answer = () => {};
    const held = new Promise<void>((r) => { answer = r; });
    let sent = 0;
    await open('addresses', '/domains/addresses?address=release-notes.hoody.link', [reply(routes.remove, async () => { sent += 1; await held; return answers.ok({ statusCode: 200, data: {} }); })]);
    await userEvent.click(within(await drawer('release-notes.hoody.link')).getByRole('button', { name: strings['act.delete'] }));
    const q = await screen.findByRole('alertdialog', { name: say('delete.title', { host: 'release-notes.hoody.link' }) }, SLOW);
    twice(within(q).getByRole('button', { name: strings['act.delete'] }));
    await waitFor(() => expect(sent).toBe(1), SLOW);
    await act(() => new Promise((r) => { setTimeout(r, 300); }));
    expect(screen.getByRole('alertdialog')).toBe(q);
    expect(screen.queryByText(strings['refusal.BUSY'])).toBeNull();
    act(answer);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), SLOW);
    expect(sent).toBe(1);
  });
});

it('a lost delete is proved also when the list is too long to be read to its end', async () => {
  const row = (n: number) => ({
    id: `ad_${n.toString(16).padStart(24, '0')}`, url: `https://shop-number-${n}.hoody.link/`, domain: 'hoody.link', label: `shop-number-${n}`, state: 'live', state_reason: null, frozen_reason: null, enabled: true,
    dns: 'ready', target: { protocol: 'http', port: 3000 }, computer_id: fixtureWorld.computer('atlas').id, project_id: null, move: null, created_at: '2026-12-22T18:00:00.000Z', changed_at: '2026-12-22T18:00:00.000Z',
  });
  let rows = Array.from({ length: PAGES_MAX * 100 + 2 }, (_, n) => row(n + 1));
  await open('addresses', '/domains/addresses?address=shop-number-1.hoody.link', [
    // The cursor names the last row before it, so a page starts elsewhere once one of the rows before it is gone.
    reply(routes.list, (req) => {
      const from = req.query.cursor ? rows.findIndex((r) => r.id === req.query.cursor) + 1 : 0;
      const shown = rows.slice(from, from + Number(req.query.limit));
      return answers.ok({ statusCode: 200, data: { addresses: shown, next_cursor: from + shown.length < rows.length ? shown.at(-1)!.id : null } });
    }),
    reply(routes.one, (req) => {
      const found = rows.find((r) => req.path.includes(r.id));
      return found ? answers.ok({ statusCode: 200, data: found }) : answers.refused(404, 'ADDRESS_NOT_FOUND');
    }),
    reply(routes.remove, () => { rows = rows.slice(1); return answers.pending5xx(502); }),
  ]);
  const user = userEvent.setup();
  await user.click(within(await drawer('shop-number-1.hoody.link')).getByRole('button', { name: strings['act.delete'] }));
  await user.click(within(await screen.findByRole('alertdialog', undefined, SLOW)).getByRole('button', { name: strings['act.delete'] }));
  const edit = await drawer('shop-number-1.hoody.link');
  await within(edit).findByText(say('held.remove', { host: 'shop-number-1.hoody.link' }), undefined, SLOW);
  await user.click(within(edit).getByRole('button', { name: 'Check again' }));
  await waitFor(() => expect(screen.queryByText(say('held.remove', { host: 'shop-number-1.hoody.link' }))).toBeNull(), SLOW);
  expect(stored('addresses.change')).toHaveLength(0);
});

it('with no domain to ask about, a typed name is not said to be checked', async () => {
  await open('addressesClosed', '/domains/addresses?new=1');
  const form = await drawer(strings['new.title']);
  await userEvent.type(nameField(form), 'my-shop');
  expect(nameField(form).value).toBe('my-shop');
  expect(within(form).queryByText(strings['name.checking'])).toBeNull();
  expect(within(form).getByText(strings['f.nameRule'])).toBeTruthy();
});
