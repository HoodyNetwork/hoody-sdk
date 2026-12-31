// Vitest: New computer says in one line what the computer comes with. Its Change opens the window's second step, the line follows what
// is switched there, and what is sent is what the line says.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { nameField } from './create.testkit';
import type * as Data from './data';
import page from './page';
import strings from './strings.en.json';

const sent = vi.hoisted(() => ({ calls: [] as { body: Record<string, unknown> }[] }));
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  const m = { mutateAsync: (v: { body: Record<string, unknown> }) => (sent.calls.push(v), Promise.resolve({ outcome: 'done' as const })) };
  return { ...real, useCreate: () => m };
});
vi.setConfig({ testTimeout: 60_000 });
beforeEach(() => { sent.calls = []; });

const SLOW = { timeout: 15_000 };
const off = (k: 'create.hoodyKit' | 'create.devKit' | 'create.ai') => strings['create.comesOff'].replace('{{name}}', strings[k]);
async function open() {
  await renderPage(page, { path: '/computers?win=get-computer' });
  return screen.findByRole('dialog', { name: strings['create.title'] }, SLOW);
}
const line = (d: HTMLElement) => within(within(d).getByRole('region', { name: strings['create.comesTitle'] })).getAllByRole('listitem').map((x) => x.textContent);
const change = (d: HTMLElement) => within(d).getByRole('button', { name: strings['create.changeAll'] });
const back = (d: HTMLElement) => userEvent.click(within(d).getByRole('button', { name: strings['create.backToFirst'] }));
const press = (d: HTMLElement, k: 'create.hoodyKit' | 'create.devKit' | 'create.ai') => userEvent.click(within(d).getByRole('switch', { name: strings[k] }));
async function create(d: HTMLElement) {
  await userEvent.click(within(d).getByRole('button', { name: strings['create.go'] }));
  await waitFor(() => expect(sent.calls).toHaveLength(1));
  return sent.calls[0]!.body;
}

describe('New computer: what it comes with', () => {
  it('one line at first sight and no switch; as it stands, all three are sent', async () => {
    const d = await open();
    expect(line(d)).toEqual([strings['create.hoodyKit'], strings['create.devKit'], strings['create.ai']]);
    expect(within(d).queryAllByRole('switch')).toEqual([]);
    expect(within(d).queryByText(/options? changed/)).toBeNull();
    const body = await create(d);
    expect([body.hoody_kit !== false, body.dev_kit !== false, body.ai !== false]).toEqual([true, true, true]);
  });

  it('Change opens the second step in the same window, with the focus in it; Back returns to the first, as it was typed', async () => {
    const d = await open();
    await userEvent.clear(nameField(d));
    await userEvent.type(nameField(d), 'orbit');
    await userEvent.click(change(d));
    expect(screen.getByRole('dialog', { name: strings['create.mine'] })).toBe(d);
    expect(within(d).getByRole('group', { name: strings['create.mine'] })).toHaveFocus();
    expect(within(d).queryByRole('textbox', { name: strings['field.name'] })).toBeNull();
    // The menu names every place and says what is set there now.
    for (const [k, now] of [['create.two.on', 'Hoody Kit, Developer kit, Hoody AI'], ['create.two.start', strings['create.autostart']], ['create.ssh', strings['create.now.none']], ['create.two.words', strings['create.now.none']]] as const)
      expect(within(d).getByRole('button', { name: strings[k] })).toHaveAccessibleDescription(expect.stringContaining(now));
    await back(d);
    expect(screen.getByRole('dialog', { name: strings['create.title'] })).toBe(d);
    expect(nameField(d)).toHaveValue('orbit');
    await waitFor(() => expect(change(d)).toHaveFocus());
  });

  it('switched off in the second step and created from there: the line says so and counts it, and it is sent that way', async () => {
    const d = await open();
    await userEvent.click(change(d));
    await press(d, 'create.devKit');
    await press(d, 'create.ai');
    await back(d);
    expect(line(d)).toEqual([strings['create.hoodyKit'], off('create.devKit'), off('create.ai')]);
    expect(within(d).getByText(strings['create.changed_other'].replace('{{count}}', '2'))).toBeInTheDocument();
    await userEvent.click(change(d));
    const body = await create(d);
    expect(body).toMatchObject({ dev_kit: false, ai: false });
    expect(body.hoody_kit).not.toBe(false);
  });

  it('the Hoody Kit goes off only after its question, and the switch stays in view', async () => {
    const d = await open();
    await userEvent.click(change(d));
    await press(d, 'create.hoodyKit');
    const ask = await screen.findByRole('alertdialog', {}, SLOW);
    expect(d.querySelector('[data-off]')).toBeNull();
    await userEvent.click(within(ask).getByRole('button', { name: strings['create.kitOffGo'] }));
    await waitFor(() => expect(within(d).getByRole('switch', { name: strings['create.hoodyKit'] })).not.toBeChecked());
    await back(d);
    expect(line(d)[0]).toBe(off('create.hoodyKit'));
    expect((await create(d)).hoody_kit).toBe(false);
  });
});
