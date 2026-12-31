// Addresses: "Edit label…" on an alias or a throwaway: the label it has stands in the one field, Enter saves it, an empty one
// clears it (null), the same one sends nothing, and a refusal keeps the window with what was typed. A mailbox has no such entry.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import type { ShellData } from '@kit';
import { PD_MAIN } from './fixtures';
import page from './page';
import lanes from './parts/Lanes.strings.en.json';
import { routes } from './routes';
import strings from './strings.en.json';

vi.mock('@shell/context', async (orig) => {
  const mod = await orig<Record<string, unknown>>();
  return { ...mod, useShellData: (): ShellData => ({ realms: [], realmId: fixtureWorld.realms[0]!.id, computers: fixtureWorld.computers.map((c) => ({ id: c.id, name: c.name })) }) };
});
/** The answer the next write gets without being sent; none: it is sent. */
const force = vi.hoisted(() => ({ answer: undefined as { outcome: string; code?: string } | undefined }));
vi.mock('./data', async (orig) => {
  const mod = await orig<typeof import('./data')>();
  return { ...mod, useWrite: (key: string) => {
    const w = mod.useWrite(key);
    return { ...w, run: (v: never) => (force.answer ? Promise.resolve(force.answer) : w.run(v)) };
  } };
});
const WAIT = { timeout: 8000 };
const ALIAS = `signups@${fixtureWorld.account.username}.${PD_MAIN.name}`;
let sent: unknown[] = [];
beforeEach(() => { sent = []; force.answer = undefined; });
afterEach(() => cleanup());

const row = () => screen.getAllByRole('row').find((r) => (r.textContent ?? '').startsWith(ALIAS))!;
async function openLabel(): Promise<HTMLElement> {
  await waitFor(() => expect(row()).toBeTruthy(), WAIT);
  await userEvent.click(within(row()).getAllByRole('button').at(-1)!);
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(lanes['label.title']) }, WAIT));
  return screen.findByRole('alertdialog', undefined, WAIT).catch(() => screen.findByRole('dialog', undefined, WAIT));
}

describe('Edit label', () => {
  it('starts with the label it has; Enter saves the new one and the list shows it', async () => {
    await renderPage(page, { path: '/mail/addresses' });
    const d = await openLabel();
    const field = within(d).getByRole('textbox', { name: strings['addr.label'] });
    expect(field).toHaveValue('Sign-ups');
    expect(isOff(within(d).getByRole('button', { name: lanes['label.save'] }))).toBe(true);
    await userEvent.clear(field);
    await userEvent.type(field, '  Test accounts {Enter}');
    await waitFor(() => expect(screen.queryByRole('textbox', { name: strings['addr.label'] })).toBeNull(), WAIT);
    await waitFor(() => expect(row()).toHaveTextContent('Test accounts'), WAIT);
  });

  it('an empty label clears it, and only the label is sent', async () => {
    await renderPage(page, { path: '/mail/addresses', rules: [reply(routes.addressSet, (r) => { sent.push(r.body); return answers.refused(500, 'SERVER_ERROR'); })] });
    const d = await openLabel();
    await userEvent.clear(within(d).getByRole('textbox', { name: strings['addr.label'] }));
    await userEvent.click(within(d).getByRole('button', { name: lanes['label.save'] }));
    await waitFor(() => expect(sent).toEqual([{ note: null }]), WAIT);
  });

  it('a refusal keeps the window with what was typed', async () => {
    await renderPage(page, { path: '/mail/addresses', rules: [reply(routes.addressSet, (r) => { sent.push(r.body); return answers.refused(400, 'VALIDATION_ERROR'); })] });
    const d = await openLabel();
    const field = within(d).getByRole('textbox', { name: strings['addr.label'] });
    await userEvent.clear(field);
    await userEvent.type(field, 'Forum{Enter}');
    await waitFor(() => expect(sent).toEqual([{ note: 'Forum' }]), WAIT);
    await waitFor(() => expect(within(d).getByRole('textbox', { name: strings['addr.label'] })).not.toHaveAttribute('readonly'), WAIT);
    expect(field).toHaveValue('Forum');
  });

  it.each([{ outcome: 'not_sent', code: 'BUSY' }, { outcome: 'stale' }])('$outcome: nothing was saved, so the window stays with what was typed, and saves it the next time', async (answer) => {
    await renderPage(page, { path: '/mail/addresses' });
    const d = await openLabel();
    const field = within(d).getByRole('textbox', { name: strings['addr.label'] });
    await userEvent.clear(field);
    force.answer = answer;
    await userEvent.type(field, 'Forum{Enter}');
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.getByRole('textbox', { name: strings['addr.label'] })).toHaveValue('Forum');
    force.answer = undefined;
    await userEvent.click(screen.getByRole('button', { name: lanes['label.save'] }));
    await waitFor(() => expect(row()).toHaveTextContent('Forum'), WAIT);
  });

  it('a mailbox has no such entry', async () => {
    await renderPage(page, { path: '/mail/addresses' });
    const box = (await screen.findByRole('link', { name: 'work@ada.hoody.email' }, WAIT)).closest('li')!;
    await userEvent.click(within(box).getAllByRole('button').at(-1)!);
    await screen.findAllByRole('menuitem', undefined, WAIT);
    expect(screen.queryByRole('menuitem', { name: new RegExp(lanes['label.title']) })).toBeNull();
  });
});
