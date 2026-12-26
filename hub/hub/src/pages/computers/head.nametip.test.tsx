// The computer's name in its head opens, on hover, keyboard focus and a tap, a small card: the name with its mark and state as
// the heading, the server as ONE fact (friendly name, place, technical name) and the computer's id, both to copy.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const copy = (what: string) => strings['copy.what'].replace('{{what}}', what);

async function nameButton() {
  await renderPage(page, { path: '/computers?sel=atlas.00a1' });
  const head = await screen.findByRole('heading', { level: 2, name: 'atlas' }, { timeout: 20000 });
  return within(head).getByRole('button', { name: 'atlas' });
}

async function expectCard() {
  const card = await screen.findByRole('dialog', { name: 'atlas' });
  expect(within(card).getByText(strings['fact.server'])).toBeInTheDocument();
  expect(within(card).queryByText(strings['head.serverName'])).toBeNull();
  expect(within(card).getByRole('button', { name: copy(strings['head.serverName']) })).toBeInTheDocument();
  expect(within(card).getByText(strings['head.computerId'])).toBeInTheDocument();
  expect(within(card).getByRole('button', { name: copy(strings['head.computerId']) })).toBeInTheDocument();
  return card;
}

describe('the name of a computer in its head', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('the card: name and state on top, the server said once, the id last', async () => {
    await userEvent.click(await nameButton());
    const card = await expectCard();
    expect(within(card).getByText('Running')).toBeInTheDocument();
    expect([...card.querySelectorAll('dt')].map((x) => x.textContent)).toEqual([strings['fact.server'], strings['head.computerId']]);
    const [server, id] = [...card.querySelectorAll('dd')].map((x) => [...x.querySelectorAll('bdi')].map((b) => b.textContent));
    expect(server).toEqual(['Swift Otter', 'Singapore', 'n12']);
    expect(id).toHaveLength(1);
    // Shown shortened, as every id in the Hub; Copy gives it whole (next test).
    expect(id?.[0]).toMatch(/^[0-9a-f]{4}…[0-9a-f]{4}$/);
  }, 60000);

  it('a press on a row copies the technical name or the id, and the row says so', async () => {
    const wrote = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    await userEvent.click(await nameButton());
    const card = await expectCard();
    act(() => { within(card).getByRole('button', { name: copy(strings['head.serverName']) }).click(); });
    expect(wrote).toHaveBeenLastCalledWith('n12');
    expect(await within(card).findByText('Copied')).toBeInTheDocument();
    act(() => { within(card).getByRole('button', { name: copy(strings['head.computerId']) }).click(); });
    const whole = String(wrote.mock.lastCall?.[0]);
    expect(whole).toMatch(/^[0-9a-f]{24}$/);
    expect(card.querySelectorAll('dd')[1]?.querySelector('bdi')?.textContent).toBe(`${whole.slice(0, 4)}…${whole.slice(-4)}`);
  }, 60000);

  it('a press or a tap shows the card, a second one closes it', async () => {
    const name = await nameButton();
    await userEvent.click(name);
    await expectCard();
    await userEvent.click(name);
    expect(screen.queryByRole('dialog', { name: 'atlas' })).toBeNull();
  }, 60000);

  it('the keyboard reaching it shows the card; Tab goes through both copy buttons and then out, Shift+Tab back', async () => {
    const name = await nameButton();
    await userEvent.keyboard('{Shift}'); // the last thing used is the keyboard, so the focus is one to be seen
    act(() => { name.focus(); });
    const card = await expectCard();
    const [server, id] = [strings['head.serverName'], strings['head.computerId']].map((w) => within(card).getByRole('button', { name: copy(w) }));
    await userEvent.tab();
    expect(server).toHaveFocus();
    await userEvent.tab();
    expect(id).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(server).toHaveFocus();
    await userEvent.tab();
    await userEvent.tab();
    expect(card.contains(document.activeElement)).toBe(false);
    expect(screen.queryByRole('dialog', { name: 'atlas' })).toBeNull();
  }, 60000);
});
