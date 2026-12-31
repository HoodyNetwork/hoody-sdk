// Vitest: the Overview asks an agent first. The question goes to the chat at the side, for this computer, sent once; the words stay until
// it is known that they arrived. The examples fit what the computer shows and only fill the field. A command is one press away; one whose
// end isn't certain stands there first. A computer that is off, or in another realm, says what to do instead.
import type * as kitModule from '@kit';
import { interpolate } from '@kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { fixtureWorld } from '@core';
import { resetKept } from '../askhere/kept';
import asked from '../askhere/strings.en.json';
import { findOpenedPlace } from './opened.testing';
import page from './page';
import own from './parts/inside/overview/strings.en.json';
import strings from './strings.en.json';

const kit = vi.hoisted(() => ({ on: true, sent: [] as { text?: string; computer?: { id: string }; onStart?: (o: 'sent' | 'notSent') => void }[] }));
vi.mock('@kit', async (importOriginal) => ({
  ...(await importOriginal<typeof kitModule>()),
  askOn: () => kit.on,
  startAgentConversation: (o: (typeof kit.sent)[number]) => { kit.sent.push(o); return true; },
}));
// The Bots of the computer: the shell reads their list, which a page alone doesn't have.
const bots = vi.hoisted(() => ({ here: [] as { key: string; uid: string; name: string; realm: string; asks: boolean; working: boolean; allowed: null }[] | undefined, left: [] as unknown[], answer: 'sends' as 'sends' | 'stands' | 'before' }));
vi.mock('./parts/inside/overview/whoAsks', async (real) => ({ ...(await real<object>()), useBotsHere: () => bots.here }));
vi.mock('../bots/links', async (real) => ({ ...(await real<object>()), leaveForBot: async (o: unknown) => { bots.left.push(o); return bots.answer; } }));
afterEach(() => { kit.on = true; kit.sent.length = 0; bots.here = []; bots.left.length = 0; bots.answer = 'sends'; resetKept(); });

const SLOW = { timeout: 30000 };
const atlas = fixtureWorld.current;
const title = (name: string) => interpolate(own['ask.title'], { name });
const field = (name = 'atlas') => screen.findByRole('textbox', { name: title(name) }, SLOW);
const send = () => userEvent.keyboard('{Enter}');

describe('computers: asking an agent on the Overview', () => {
  it('stands there first, above the picture; sends once, for this computer, and empties the field when it arrived', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1', computer: false });
    const box = await field();
    expect(screen.queryByRole('textbox', { name: strings['run.label'] })).toBeNull();
    const desktop = await screen.findByRole('figure', { name: interpolate(own['desk.of'], { name: 'atlas' }) }, SLOW);
    expect(box.compareDocumentPosition(desktop) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.type(box, 'Which program uses the most memory?');
    await send();
    await waitFor(() => expect(kit.sent).toHaveLength(1), SLOW);
    expect(kit.sent[0]).toMatchObject({ text: 'Which program uses the most memory?', computer: { id: atlas.id } });
    expect(await field()).toHaveValue('Which program uses the most memory?');
    act(() => kit.sent[0]!.onStart!('sent'));
    await waitFor(async () => expect(await field()).toHaveValue(''));
  }, 60000);

  const support = { key: 'c0~r0~support', uid: 'u-support', name: 'Support', realm: fixtureWorld.realms[0]!.id, asks: false, working: true, allowed: null };
  const who = () => screen.findByRole('button', { name: new RegExp(own['ask.who']) }, SLOW);
  const visit = (r: Awaited<ReturnType<typeof renderPage>>, sel: string) => act(async () => { await r.router.navigate({ to: '/computers', search: { sel } } as never); });
  const toSupport = interpolate(asked.boxBot, { bot: 'Support', name: 'atlas' });

  it('without a Bot there is nothing to choose', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    await field();
    expect(screen.queryByRole('button', { name: new RegExp(own['ask.who']) })).toBeNull();
  }, 60000);

  it('a Bot chosen in the title gets the words, not the agent; the words written before stay, and it is kept for the next visit', async () => {
    bots.here = [support, { ...support, key: 'c0~r0~chief', uid: 'u-chief', name: 'Chief', asks: true, working: false }];
    const r = await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    await userEvent.type(await field(), 'What did you do?');
    await userEvent.click(await who());
    expect((await screen.findAllByRole('option', {}, SLOW)).map((o) => o.textContent)).toEqual([expect.stringContaining(own['ask.agent']), expect.stringContaining('Support'), expect.stringContaining('Chief')]);
    await userEvent.click(screen.getByRole('option', { name: /Support/ }));
    const box = await screen.findByRole('textbox', { name: toSupport }, SLOW);
    expect(box).toHaveValue('What did you do?');
    await waitFor(() => expect(box).toHaveFocus());
    expect(screen.getByRole('heading', { name: toSupport })).toBeInTheDocument();
    // A Bot has a model of its own.
    expect(document.querySelector('[data-model-box]')).toBeNull();
    bots.answer = 'before';
    await send();
    expect(await screen.findByText(interpolate(asked.botBefore, { bot: 'Support' }), {}, SLOW)).toBeInTheDocument();
    expect(box).toHaveValue('What did you do?');
    // Kept for this computer alone: another one still asks its agent.
    await visit(r, 'borealis.00b2');
    await field('borealis');
    await visit(r, 'atlas.00a1');
    const again = await screen.findByRole('textbox', { name: toSupport }, SLOW);
    bots.answer = 'sends';
    await userEvent.click(again);
    await send();
    await waitFor(() => expect(bots.left).toHaveLength(2), SLOW);
    expect(bots.left[1]).toMatchObject({ botKey: support.key, uid: support.uid, asks: false, words: 'What did you do?' });
    expect(kit.sent).toHaveLength(0);
  }, 90000);

  it('a chosen Bot whose list is not read: its name stays and nothing goes; gone from a list that was read, the agent is asked', async () => {
    bots.here = [support];
    const r = await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    await userEvent.click(await who());
    await userEvent.click(await screen.findByRole('option', { name: /Support/ }, SLOW));
    await screen.findByRole('textbox', { name: toSupport }, SLOW);
    await visit(r, 'borealis.00b2');
    await field('borealis');
    bots.here = undefined;
    await visit(r, 'atlas.00a1');
    await userEvent.type(await screen.findByRole('textbox', { name: toSupport }, SLOW), 'Hello{Enter}');
    expect(bots.left).toHaveLength(0);
    expect(kit.sent).toHaveLength(0);
    await visit(r, 'borealis.00b2');
    await field('borealis');
    bots.here = [];
    await visit(r, 'atlas.00a1');
    expect(await field()).toHaveValue('Hello');
  }, 90000);

  it('words on their way to the agent do not go to a Bot too; a Bot made anew under the same name is not the chosen one', async () => {
    bots.here = [support];
    const r = await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    await userEvent.type(await field(), 'Restart web');
    await send();
    await waitFor(() => expect(kit.sent).toHaveLength(1), SLOW);
    await userEvent.click(await who());
    await userEvent.click(await screen.findByRole('option', { name: /Support/ }, SLOW));
    const box = await screen.findByRole('textbox', { name: toSupport }, SLOW);
    await userEvent.type(box, ' now{Enter}');
    expect(bots.left).toHaveLength(0);
    act(() => kit.sent[0]!.onStart!('unknown' as never));
    expect(await screen.findByText(asked.unknown, {}, SLOW)).toBeInTheDocument();
    await visit(r, 'borealis.00b2');
    await field('borealis');
    bots.here = [{ ...support, uid: 'u-another' }];
    await visit(r, 'atlas.00a1');
    await field();
  }, 90000);

  it('not sent: the words stay, and it says so', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    await userEvent.type(await field(), 'Hello');
    await send();
    await waitFor(() => expect(kit.sent).toHaveLength(1), SLOW);
    act(() => kit.sent[0]!.onStart!('notSent'));
    expect(await screen.findByText(asked.notSent, {}, SLOW)).toBeInTheDocument();
    expect(await field()).toHaveValue('Hello');
  }, 60000);

  it('a full disk is the first example; a press fills the field and sends nothing', async () => {
    await renderPage(page, { path: '/computers?sel=borealis.00b2', state: 'roomFull' });
    const box = await field('borealis');
    const tries = await screen.findByRole('group', { name: asked.tries }, SLOW);
    await waitFor(() => expect(within(tries).getAllByRole('button')[0]).toHaveTextContent(own['ask.try.disk']), SLOW);
    expect(within(tries).getAllByRole('button').length).toBeLessThanOrEqual(3);
    await userEvent.click(within(tries).getAllByRole('button')[0]!);
    expect(box).toHaveValue(own['ask.try.disk']);
    expect(box).toHaveFocus();
    expect(kit.sent).toHaveLength(0);
  }, 60000);

  it('with room left nothing is said of the disk', async () => {
    await renderPage(page, { path: '/computers?sel=borealis.00b2', state: 'roomFine' });
    const tries = await screen.findByRole('group', { name: asked.tries }, SLOW);
    await within(tries).findByRole('button', { name: own['ask.try.what'] }, SLOW);
    expect(within(tries).queryByRole('button', { name: own['ask.try.disk'] })).toBeNull();
  }, 60000);

  it('a command is one press away, with the question kept, and first where the address asks for it', async () => {
    const r = await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    await userEvent.type(await field(), 'Half a question');
    await userEvent.click(await screen.findByRole('radio', { name: own['say.run'] }, SLOW));
    expect(await screen.findByRole('textbox', { name: strings['run.label'] }, SLOW)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: own['say.ask'] }));
    expect(await field()).toHaveValue('Half a question');
    r.unmount();
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=run' });
    expect(await screen.findByRole('textbox', { name: strings['run.label'] }, SLOW)).toBeInTheDocument();
  }, 90000);

  it('no question where the Agent is not offered: the command alone', async () => {
    kit.on = false;
    await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    await screen.findByRole('heading', { name: interpolate(own['say.title'], { name: 'atlas' }) }, SLOW);
    expect(screen.queryByRole('radio', { name: own['say.ask'] })).toBeNull();
  }, 60000);

  it('a computer that is off has no field, and says to start it', async () => {
    await renderPage(page, { path: '/computers?sel=cedar.00c3' });
    const place = await findOpenedPlace(SLOW);
    expect(await within(place).findByText(interpolate(own['ask.off'], { name: 'cedar' }), {}, SLOW)).toBeInTheDocument();
    expect(place.querySelector('input, textarea')).toBeNull();
  }, 60000);

  it('a computer in another realm offers the switch to its realm in place of the field', async () => {
    const realm = fixtureWorld.computers.find((c) => c.name === 'atlas')!.realm_ids![0]!;
    const setRealm = vi.fn();
    // `many`: borealis only in its own realm. Without a state the page answers `world`, where all are in Personal too.
    await renderPage(page, { path: '/computers?sel=borealis.00b2', state: 'many', shell: { realms: [], realmId: realm, computers: [], setRealm } });
    await userEvent.click(await screen.findByRole('button', { name: own['ask.switch'] }, SLOW));
    expect(setRealm).toHaveBeenCalledWith(fixtureWorld.computers.find((c) => c.name === 'borealis')!.realm_ids![0]);
    expect(screen.queryByRole('textbox', { name: title('borealis') })).toBeNull();
  }, 60000);
});
