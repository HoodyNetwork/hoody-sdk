// The dialog that deletes a computer says that the agents' memory goes with it. What is deleted can't be brought back, so
// the rule is (changed 26 December 2026; before, everything but a yes was silence):
//   - this computer keeps it: the line says that it is removed too;
//   - nobody can say (it is off, its agent does not answer, refuses, takes long or says something else): the line says
//     "if it is kept on this computer", with the way to be sure where there is one;
//   - another computer keeps it, for every realm this one is in and for Global: nothing is said.
// Its own agent is asked, once per realm. The typed delete works as ever and never waits for this.
// A sample answer does not see which realm an agent call names; it says itself which realm it is about.
import { beforeEach, describe, expect, it } from 'vitest';
import { answers, reply, type FixtureAnswer } from '@core';
import { interpolate } from '@kit';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { pressIn } from './cards.testing';
import { computers, resetFixtureServer } from './fixtures';
import page from './page';
import { memoryHereRoute, memoryIsHere } from './parts/MemoryHere.data';
import strings from './strings.en.json';

const atlas = computers.find((c) => c.name === 'atlas')!;
const LINE = interpolate(strings['delete.c3'], { name: atlas.name });
const MAYBE_ON = interpolate(strings['delete.c3.maybeOn'], { name: atlas.name });
const ANY = [strings['delete.c3'], strings['delete.c3.maybe'], strings['delete.c3.maybeOn'], strings['delete.c3.maybeOff']];
const borealis = computers.find((c) => c.name === 'borealis')!;
const OWN = atlas.realm_ids![0]!;
/** The realms atlas is asked about, in the order they are asked. */
const REALMS = [...new Set(atlas.realm_ids!), 'global'];

let asked: string[] = [];
beforeEach(() => {
  resetFixtureServer();
  asked = [];
});

const place = (over: Record<string, unknown>) =>
  answers.ok({ status: 'ok', datahost: { realm: 'global', state: 'leader', host: atlas.id, hosts: [], ...over } });

async function open(name: string, answer: FixtureAnswer | ((nth: number) => FixtureAnswer)): Promise<HTMLElement> {
  const rule = reply(memoryHereRoute, (r) => {
    asked.push(String(r.target?.container.id));
    return typeof answer === 'function' ? (answer as (nth: number) => FixtureAnswer)(asked.length - 1) : answer;
  });
  await renderPage(page, { path: '/computers', rules: [rule] });
  await pressIn(name, strings['menu.delete']);
  return screen.findByRole('alertdialog', { name: interpolate(strings['delete.title'], { name }) }, { timeout: 8000 });
}
const armed = async (dialog: HTMLElement, name: string) => {
  await userEvent.type(within(dialog).getByRole('textbox'), name);
  expect(within(dialog).getByRole('button', { name: strings['delete.go'] })).toBeEnabled();
};
/** The one line about the memory that stands there, if any. */
const said = (dialog: HTMLElement, name = atlas.name) => ANY.map((line) => interpolate(line, { name })).filter((line) => within(dialog).queryByText(line));

describe('deleting a computer that keeps the agents’ memory', () => {
  it.each([['one of its realms', OWN], ['Global', 'global']])('says that the memory of %s is removed too', async (_, realm) => {
    const dialog = await open('atlas', place({ realm }));
    expect(await within(dialog).findByText(LINE)).toBeInTheDocument();
    // Its own agent, once per realm it is in and once for Global.
    expect(asked).toEqual(REALMS.map(() => atlas.id));
    await armed(dialog, 'atlas');
    expect(said(dialog)).toEqual([LINE]);
  }, 40000);

  it('another computer keeps the memory of every realm it is in: nothing is said', async () => {
    const dialog = await open('atlas', (nth) => place({ realm: REALMS[nth % REALMS.length], state: 'follower', host: borealis.id }));
    await waitFor(() => expect(asked).toHaveLength(REALMS.length));
    await armed(dialog, 'atlas');
    // Longer than an answer may take before the dialog calls it not known.
    await new Promise((r) => setTimeout(r, 2500));
    expect(said(dialog)).toEqual([]);
    expect(within(dialog).getByText(strings['delete.c2'])).toBeInTheDocument();
  }, 40000);

  // Not known is not no. Until 26 December 2026 the dialog said nothing in these cases, and people lost a memory unwarned.
  it.each([
    ['only one of its realms is answered', (nth: number) => (nth === 0 ? place({ realm: REALMS[0], state: 'follower', host: borealis.id }) : answers.refused(500, 'SERVER_ERROR'))],
    ['the answer is about a realm it is not in', place({ realm: 'b'.repeat(24) })],
    ['its agent does not answer', answers.lost()],
    ['its agent refuses', answers.refused(500, 'SERVER_ERROR')],
    ['the answer is still on its way', answers.ok({}, 60_000)],
  ] as const)('%s: says "if it is kept here" and where to look, and the delete can be confirmed at once', async (_, answer) => {
    const dialog = await open('atlas', answer);
    await waitFor(() => expect(asked.length).toBeGreaterThan(0));
    await armed(dialog, 'atlas');
    expect(await within(dialog).findByText(MAYBE_ON, undefined, { timeout: 15000 })).toBeInTheDocument();
    expect(said(dialog)).toEqual([MAYBE_ON]);
    expect(within(dialog).getByText(strings['delete.c2'])).toBeInTheDocument();
  }, 40000);

  // Off, it can't be asked: before, that too was silence, and computers that are off are the ones people delete.
  it('a computer that is off is not asked; the dialog says "if it is kept here" and that starting it shows it', async () => {
    const off = computers.find((c) => c.status === 'stopped')!;
    const dialog = await open(off.name, place({ host: off.id }));
    const MAYBE_OFF = interpolate(strings['delete.c3.maybeOff'], { name: off.name });
    expect(said(dialog, off.name)).toEqual([MAYBE_OFF]);
    expect(dialog).toHaveTextContent(MAYBE_OFF);
    await armed(dialog, off.name);
    expect(asked).toEqual([]);
    expect(said(dialog, off.name)).toEqual([MAYBE_OFF]);
  }, 40000);
});

describe('memoryIsHere: what the agent answers', () => {
  const at = { id: atlas.id, realm: OWN };
  const answer = (d: Record<string, unknown>) => ({ status: 'ok', datahost: { realm: OWN, state: 'leader', host: atlas.id, ...d } });
  it.each([
    ['it leads and is the host', answer({}), 'yes'],
    ['a store of its own', answer({ state: 'local', host: '' }), 'yes'],
    ['another computer is the host', answer({ host: borealis.id }), 'no'],
    ['it reads it from another computer', answer({ state: 'follower', host: borealis.id }), 'no'],
    ['it follows, but names itself', answer({ state: 'follower' }), 'unknown'],
    ['it is named, but does not serve it', answer({ state: 'unavailable' }), 'unknown'],
    ['it is there, behind an access rule that keeps its own agent out', answer({ state: 'unavailable', reason_code: 'access_rule' }), 'yes'],
    ['an access rule keeps the agent out of another one', answer({ state: 'unavailable', host: borealis.id, reason_code: 'access_rule' }), 'unknown'],
    ['still being chosen', answer({ state: 'electing', host: '' }), 'unknown'],
    ['still being chosen, with another one named', answer({ state: 'electing', host: borealis.id }), 'unknown'],
    ['an answer about another realm', answer({ realm: 'global' }), 'unknown'],
    ['no realm in the answer', answer({ realm: undefined }), 'unknown'],
    ['a host that is no text', answer({ host: 1 }), 'unknown'],
    ['a state that is no text', answer({ state: true }), 'unknown'],
    ['no answer at all', null, 'unknown'],
    ['no datahost', { status: 'ok' }, 'unknown'],
    ['a datahost that is no object', { datahost: 'leader' }, 'unknown'],
  ] as const)('%s', (_, raw, want) => {
    expect(memoryIsHere(raw, at)).toBe(want);
  });
});
