// Vitest: what a Bot asks is answered in Messages, where the whole call is read. The other tabs name it in one line with the way there
// and offer no answer; the tab Messages counts what waits. Several requests, the Bot's own and its tasks', are one card at a time.
import K from '@kit/agent/Conversation.strings.en.json';
import N from '@kit/agent/NeedsBar.strings.en.json';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { withGateArm } from '@kit/agent/gateArm';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import page from './page';
import S from './strings.en.json';

let restore: () => void;
beforeAll(async () => { await import('./view'); }, 30000);
beforeEach(() => { restore = withGateArm(0); });
afterEach(() => { restore(); });

const at = (tab = '') => `/bots?sel=${encodeURIComponent('c-atlas~a1b2c3d4e5f60718293a4b5c~chief')}${tab && `&tab=${tab}`}`;
const card = () => document.querySelector<HTMLElement>('[data-ask-gate]');
const bar = () => screen.findByRole('region', { name: N['needs.aria'] });
const messages = () => screen.getByRole('tab', { name: new RegExp(`^${S['tab.activity']}`) });
const allow = new RegExp(`^${K['agent.allowOnce']}`), deny = new RegExp(`^${K['agent.deny']}`);
const place = (n: number, of: number) => K['agent.asker.place'].replace('{{n}}', `${n}`).replace('{{of}}', `${of}`);

describe('a Bot that waits for the person', () => {
  it.each(['work', 'apps', 'link'])('on the tab %s: one line, no answer', async (tab) => {
    await renderPage(page, { state: 'asksThree', path: at(tab) });
    const line = await bar();
    expect(line).toHaveTextContent('npm install && npm run build');
    expect(line).toHaveTextContent('Chief waits for your OK:');
    expect(line).toHaveTextContent('2 more');
    expect(within(line).getAllByRole('button')).toHaveLength(1);
    expect(card()).toBeNull();
    expect(screen.queryByRole('button', { name: allow })).toBeNull();
    expect(screen.queryByRole('button', { name: deny })).toBeNull();
    expect(messages()).toHaveAccessibleName(`${S['tab.activity']} 3 ${S['tab.appsUnit']}`);
  });

  it('Show opens Messages with the keyboard on the card, never on an answer', async () => {
    await renderPage(page, { state: 'asksThree', path: at('apps') });
    await userEvent.click(within(await bar()).getByRole('button', { name: N['needs.show'] }));
    await waitFor(() => expect(messages()).toHaveAttribute('aria-selected', 'true'));
    await waitFor(() => expect(document.activeElement).toBe(card()));
    expect(within(card()!).getByText(place(1, 3))).toBeInTheDocument();
    expect(document.querySelectorAll('[data-ask-gate]')).toHaveLength(1);
  });

  it('Show, and the person writes elsewhere before the card is there: the keyboard stays with them', async () => {
    await renderPage(page, { state: 'asksThree', path: at('apps') });
    const show = within(await bar()).getByRole('button', { name: N['needs.show'] });
    const elsewhere = document.body.appendChild(document.createElement('textarea'));
    try {
      elsewhere.addEventListener('blur', () => undefined);
      show.focus();
      act(() => { show.click(); elsewhere.focus(); });
      await waitFor(() => expect(card()).not.toBeNull());
      await new Promise((r) => { setTimeout(r, 200); });
      expect(document.activeElement).toBe(elsewhere);
    } finally {
      elsewhere.remove();
    }
  });

  it('on another tab N is the page\'s own key (a new Bot) and says No to nothing', async () => {
    await renderPage(page, { state: 'asksThree', path: at('apps') });
    await bar();
    await userEvent.keyboard('n');
    await waitFor(() => expect(screen.getByRole('dialog', { name: S['newBot.title'] })).toBeInTheDocument());
    expect(card()).toBeNull();
    expect(screen.getByRole('tab', { name: new RegExp(`^${S['tab.activity']}`), hidden: true })).toHaveAccessibleName(`${S['tab.activity']} 3 ${S['tab.appsUnit']}`);
  });

  it('on another tab Y does nothing; a second Enter after Show allows nothing', async () => {
    await renderPage(page, { state: 'asksThree', path: at('apps') });
    const show = within(await bar()).getByRole('button', { name: N['needs.show'] });
    show.focus();
    await userEvent.keyboard('y');
    expect(card()).toBeNull();
    expect(messages()).toHaveAccessibleName(`${S['tab.activity']} 3 ${S['tab.appsUnit']}`);
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(document.activeElement).toBe(card()));
    await userEvent.keyboard('{Enter}');
    expect(within(card()!).getByText(place(1, 3))).toBeInTheDocument();
    expect(within(card()!).getByRole('button', { name: allow })).toBeEnabled();
  });

  it('the next one is a task\'s, by its name, and the ways lead round', async () => {
    await renderPage(page, { state: 'asksThree', path: at() });
    await waitFor(() => expect(card()).not.toBeNull());
    await userEvent.click(within(card()!).getByRole('button', { name: K['agent.asker.next'] }));
    await waitFor(() => expect(within(card()!).getByText(K['agent.asker.task'].replace('{{task}}', 'Deploy the staging site'))).toBeInTheDocument());
    expect(within(card()!).getByText(place(2, 3))).toBeInTheDocument();
    await userEvent.click(within(card()!).getByRole('button', { name: K['agent.asker.previous'] }));
    await waitFor(() => expect(within(card()!).getByText(place(1, 3))).toBeInTheDocument());
  });

  it('nothing waits: no line and no count', async () => {
    await renderPage(page, { state: 'quietNoTasks', path: at('apps') });
    await waitFor(() => expect(messages()).toBeInTheDocument());
    expect(screen.queryByRole('region', { name: N['needs.aria'] })).toBeNull();
    expect(messages()).toHaveAccessibleName(S['tab.activity']);
  });
});
