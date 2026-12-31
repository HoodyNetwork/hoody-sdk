// Vitest on the buttons of the assistant (on the web it stands under the code; the terminal keeps the drawer): the actions that swap in place (Send, Use this change, Stop) are each their own
// button, so a focused one that goes away never hands its focus to the action that takes its place. An Enter meant for
// Send never lands on Stop (cancelling the ask just sent), and an Enter meant for Stop never lands on Send (asking again
// over a proposal not yet read). Latency `normal` keeps the ask out long enough to look.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const open = async () => {
  await renderPage(page, { path: '/scripts?sel=atlas.00a1~weather.ts&ai=1', latency: 'normal' });
  const d = await screen.findByRole('region', { name: strings['ai.title'] }, { timeout: 8000 });
  await within(d).findByRole('textbox', { name: strings['ai.ask'] }, { timeout: 8000 });
  return d;
};
const btn = (d: HTMLElement, name: string) => within(d).queryByRole('button', { name });
const focused = () => document.activeElement as HTMLElement | null;
const label = () => focused()?.textContent?.trim();
const proposalReady = async (d: HTMLElement) => {
  await within(d).findByText('Adds a 404 for unknown cities.', {}, { timeout: 8000 });
  await waitFor(() => expect(btn(d, strings['ai.use'])).toBeEnabled(), { timeout: 8000 });
};
const ask = async (d: HTMLElement) => {
  await userEvent.type(within(d).getByRole('textbox', { name: strings['ai.ask'] }), 'return 404 for unknown cities');
  await userEvent.click(btn(d, strings['ai.send'])!);
};

describe('the Ask drawer footer focus', () => {
  it('Send pressed from the keyboard over a proposal: while the new ask is out, the focus is not on Stop', async () => {
    const d = await open();
    await ask(d);
    await proposalReady(d);
    btn(d, strings['ai.send'])!.focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(btn(d, strings['ai.stop'])).not.toBeNull(), { timeout: 3000 });
    expect(label()).not.toBe(strings['ai.stop']);
  }, 60000);

  it('focus on Stop when the answer comes in: it does not move onto an enabled Send or Use this change', async () => {
    const d = await open();
    await ask(d);
    await waitFor(() => expect(btn(d, strings['ai.stop'])).not.toBeNull(), { timeout: 3000 });
    btn(d, strings['ai.stop'])!.focus();
    expect(label()).toBe(strings['ai.stop']);
    await proposalReady(d);
    await new Promise((r) => setTimeout(r, 100));
    const live = focused()?.tagName === 'BUTTON' && !focused()!.hasAttribute('disabled');
    expect(live && (label() === strings['ai.send'] || label() === strings['ai.use'])).toBe(false);
  }, 60000);
});
