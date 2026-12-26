// The dialog that deletes a computer says that the agents' memory goes with it, and only when that computer keeps it:
// its own agent is asked for each realm it is in and for Global. Another computer keeps it, the computer is off, or no
// answer comes: nothing is said, and the typed delete works as ever.
// A sample answer does not see which realm an agent call names; it says itself which realm it is about.
import { beforeEach, describe, expect, it } from 'vitest';
import { answers, reply, type FixtureAnswer } from '@core';
import { interpolate } from '@kit';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computers, resetFixtureServer } from './fixtures';
import page from './page';
import { memoryHereRoute, memoryIsHere } from './parts/MemoryHere.data';
import strings from './strings.en.json';

const LINE = strings['delete.c3'];
const atlas = computers.find((c) => c.name === 'atlas')!;
const borealis = computers.find((c) => c.name === 'borealis')!;
const OWN = atlas.realm_ids![0]!;

let asked: string[] = [];
beforeEach(() => {
  resetFixtureServer();
  asked = [];
});

const place = (over: Record<string, unknown>) =>
  answers.ok({ status: 'ok', datahost: { realm: 'global', state: 'leader', host: atlas.id, hosts: [], ...over } });

async function open(name: string, answer: FixtureAnswer): Promise<HTMLElement> {
  const rule = reply(memoryHereRoute, (r) => {
    asked.push(String(r.target?.container.id));
    return answer;
  });
  await renderPage(page, { path: '/computers', rules: [rule] });
  const row = await waitFor(() => {
    const found = screen.queryAllByRole('row').find((r) => within(r).queryByText(name, { selector: 'h3, strong' }));
    if (!found) throw new Error(`${name} row`);
    return found;
  }, { timeout: 8000 });
  await userEvent.click(within(row).getByRole('button', { name: 'Row actions' }));
  const menu = await screen.findByRole('menu', {}, { timeout: 8000 });
  await userEvent.click(within(menu).getByRole('menuitem', { name: new RegExp(strings['menu.delete']) }));
  return screen.findByRole('alertdialog', { name: interpolate(strings['delete.title'], { name }) }, { timeout: 8000 });
}
const armed = async (dialog: HTMLElement, name: string) => {
  await userEvent.type(within(dialog).getByRole('textbox'), name);
  expect(within(dialog).getByRole('button', { name: strings['delete.go'] })).toBeEnabled();
};

describe('deleting a computer that keeps the agents’ memory', () => {
  it.each([['one of its realms', OWN], ['Global', 'global']])('says that the memory of %s is removed too', async (_, realm) => {
    const dialog = await open('atlas', place({ realm }));
    expect(await within(dialog).findByText(LINE)).toBeInTheDocument();
    // Its own agent, once per realm it is in and once for Global.
    expect(asked).toEqual(Array.from({ length: atlas.realm_ids!.length + 1 }, () => atlas.id));
    await armed(dialog, 'atlas');
  }, 40000);

  it.each([
    ['another computer keeps it', place({ state: 'follower', host: borealis.id })],
    ['the answer is about a realm it is not in', place({ realm: 'b'.repeat(24) })],
    ['its agent does not answer', answers.lost()],
    ['its agent refuses', answers.refused(500, 'SERVER_ERROR')],
    ['the answer is still on its way', answers.ok({}, 60_000)],
  ] as const)('%s: says nothing about it, and the delete can be confirmed', async (_, answer) => {
    const dialog = await open('atlas', answer);
    await waitFor(() => expect(asked.length).toBeGreaterThan(0));
    await armed(dialog, 'atlas');
    expect(within(dialog).queryByText(LINE)).toBeNull();
    expect(within(dialog).getByText(strings['delete.c2'])).toBeInTheDocument();
  }, 40000);

  it('a computer that is off is not asked', async () => {
    const off = computers.find((c) => c.status === 'stopped')!;
    const dialog = await open(off.name, place({ host: off.id }));
    await armed(dialog, off.name);
    expect(asked).toEqual([]);
    expect(within(dialog).queryByText(LINE)).toBeNull();
  }, 40000);
});

describe('memoryIsHere: what the agent answers', () => {
  const at = { id: atlas.id, realm: OWN };
  const said = (d: Record<string, unknown>) => ({ status: 'ok', datahost: { realm: OWN, state: 'leader', host: atlas.id, ...d } });
  it.each([
    ['it leads and is the host', said({}), true],
    ['a store of its own', said({ state: 'local', host: '' }), true],
    ['another computer is the host', said({ host: borealis.id }), false],
    ['it reads it from another computer', said({ state: 'follower', host: borealis.id }), false],
    ['it is named, but does not serve it', said({ state: 'unavailable' }), false],
    ['still being chosen', said({ state: 'electing', host: '' }), false],
    ['an answer about another realm', said({ realm: 'global' }), false],
    ['no realm in the answer', said({ realm: undefined }), false],
    ['a host that is no text', said({ host: 1 }), false],
    ['a state that is no text', said({ state: true }), false],
    ['no answer at all', null, false],
    ['no datahost', { status: 'ok' }, false],
    ['a datahost that is no object', { datahost: 'leader' }, false],
  ] as const)('%s', (_, raw, want) => {
    expect(memoryIsHere(raw, at)).toBe(want);
  });
});
