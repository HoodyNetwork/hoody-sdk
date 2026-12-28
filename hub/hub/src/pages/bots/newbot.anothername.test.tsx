// Vitest: New Bot with Public link on: another address with one press, as in "Give it a link".
//   - the button is there only with the switch on, and only while an address can be given;
//   - the address stays until the new one is there; no other name came: it stays and the line says so;
//   - the address shown is always the one sent, also when another name is still on its way as Create is pressed;
//   - a create that failed leaves the address it was sent with; one that may have gone through locks it, and once that is
//     dismissed the next address is shown.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen, userEvent, waitFor } from '@app/testing';
import { CoreQueryProvider } from '@core';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import { registerTargets, type Change, type Computer, type LinkOffer, type NewBotResult, type NewBotVars } from './data';
import { NewBotDrawer } from './parts/NewBotDrawer';
import strings from './strings.en.json';

// The drawer takes its computer's create from data.ts (useCreateBot): these cases hand it the stub instead.
const h = vi.hoisted(() => ({ create: undefined as unknown }));
vi.mock('./data', async (real) => ({ ...(await real<typeof Data>()), useCreateBot: () => h.create }));

const FIRST = 'quiet-heron';
const SECOND = 'brave-ibis';
/** What the page's offer holds once a create ended. */
const AFTER = 'calm-otter';
const offerOf = (suggestedLabel: string, door: LinkOffer['door'] = 'ready'): LinkOffer => ({ door, suggestedLabel, zone: 'bot.example.test' });
const atlas: Computer = { id: 'c1', name: 'Atlas', server: 'srv-c1', flag: '🇸🇬', state: 'running', listState: 'ok', suspended: 0, hasMore: false };

interface Stage {
  sent: string[];
  asked: number;
  answer(label: string | null): Promise<void>;
}

/** The drawer over an offer that a read replaces, and a create that ends as `ends` says and has the offer read again. */
async function stage(ends: 'failed' | 'pending' = 'failed', start: LinkOffer = offerOf(FIRST)): Promise<Stage> {
  let end: ((label: string | null) => void) | undefined;
  const s: Stage = { sent: [], asked: 0, answer: (label) => act(async () => { end?.(label); await Promise.resolve(); }) };
  registerTargets([{ id: 'c1', project_id: 'p-1', server_name: 'srv-c1' }]);
  function Page() {
    const [offer, setOffer] = useState(start);
    const [outcome, setOutcome] = useState('idle');
    h.create = {
      run: async (v: NewBotVars) => { s.sent.push(v.label); setOutcome(ends); setOffer(offerOf(AFTER)); return { outcome: ends }; },
      outcome, data: undefined, code: undefined, details: undefined, idem: undefined, running: false,
      readBack: async () => true, dismiss: () => setOutcome('idle'), reset: () => undefined,
    } as unknown as Change<NewBotResult, NewBotVars>;
    const renew = (): Promise<{ data?: LinkOffer; isError: boolean }> => {
      s.asked += 1;
      return new Promise((resolve) => {
        end = (label) => {
          if (label === null) return resolve({ data: offer, isError: true });
          setTimeout(() => setOffer(offerOf(label)), 0);
          resolve({ data: offerOf(label), isError: false });
        };
      });
    };
    return (
      <>
        <button type="button" onClick={() => setOutcome('idle')}>free</button>
        <NewBotDrawer open onClose={() => undefined} computers={[atlas]} bots={[]} models={[]} offer={offer} renewOffer={renew} initialComputer="c1" onOpenBot={() => undefined} />
      </>
    );
  }
  const router = createRouter({ routeTree: createRootRoute({ component: Page }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
  return s;
}

const link = () => screen.getByRole('switch', { name: strings['newBot.link'] });
const will = (label: string) => strings['newbot.linkWill'].replace('{{address}}', `${label}.bot.example.test`);
const otherAddress = () => screen.queryByRole('button', { name: strings['newBot.rerollLink'] });
const press = async () => userEvent.click(otherAddress()!);
const off = (b: HTMLElement | null) => b === null || b.hasAttribute('disabled') || b.getAttribute('aria-disabled') === 'true';
/** Create judges the model first: this harness answers no model reads, so the person says to use it anyway. */
async function createBot(s: Stage, times: number) {
  await userEvent.click(screen.getByRole('button', { name: strings['newBot.create'] }));
  await userEvent.click(await screen.findByRole('button', { name: strings['model.useAnyway'] }, { timeout: 8000 }));
  await userEvent.click(screen.getByRole('button', { name: strings['newBot.create'] }));
  await waitFor(() => expect(s.sent).toHaveLength(times));
}

describe('New Bot: another address for the link', () => {
  it('the button comes with the switch, and asks for nothing by itself', async () => {
    const s = await stage();
    expect(otherAddress()).toBeNull();
    await userEvent.click(link());
    expect(otherAddress()).toBeInTheDocument();
    expect(s.asked).toBe(0);
    await userEvent.click(link());
    expect(otherAddress()).toBeNull();
  });

  it('where no link can be given there is no button', async () => {
    await stage('failed', offerOf('', 'unavailable'));
    await userEvent.click(link());
    expect(otherAddress()).toBeNull();
  });

  it('a press: the address stays until the new one is there, and the new one is created', async () => {
    const s = await stage();
    await userEvent.click(link());
    await press();
    expect(s.asked).toBe(1);
    expect(screen.getByText(will(FIRST))).toBeInTheDocument();
    await s.answer(SECOND);
    expect(await screen.findByText(will(SECOND))).toBeInTheDocument();
    expect(screen.queryByText(will(FIRST))).toBeNull();
    await createBot(s, 1);
    expect(s.sent).toEqual([SECOND]);
  });

  it.each([['none came', null], ['the same came again', FIRST]] as const)('no other name (%s): the address stays and the line says so', async (_what, label) => {
    const s = await stage();
    await userEvent.click(link());
    await press();
    await s.answer(label);
    expect(screen.getByText(will(FIRST))).toBeInTheDocument();
    expect(screen.getByText(strings['newBot.noOtherLink'])).toBeInTheDocument();
    await press();
    expect(s.asked).toBe(2);
    expect(screen.queryByText(strings['newBot.noOtherLink'])).toBeNull();
  });

  it('a name still on its way when Create is pressed changes nothing; failed: the address stays and is sent again', async () => {
    const s = await stage('failed');
    await userEvent.click(link());
    await press();
    await userEvent.click(screen.getByRole('button', { name: strings['newBot.create'] }));
    await s.answer(SECOND);
    expect(screen.getByText(will(FIRST))).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: strings['model.useAnyway'] }, { timeout: 8000 }));
    await userEvent.click(screen.getByRole('button', { name: strings['newBot.create'] }));
    await waitFor(() => expect(s.sent).toEqual([FIRST]));
    expect(await screen.findByText(strings['newBot.failed'])).toBeInTheDocument();
    expect(screen.getByText(will(FIRST))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['newBot.create'] }));
    await waitFor(() => expect(s.sent).toEqual([FIRST, FIRST]));
  });

  it('may have gone through: locked on the address that was sent; dismissed: the next one', async () => {
    const s = await stage('pending');
    await userEvent.click(link());
    await createBot(s, 1);
    expect(await screen.findByText(strings['newBot.maybe'])).toBeInTheDocument();
    expect(screen.getByText(will(FIRST))).toBeInTheDocument();
    expect(off(otherAddress())).toBe(true);
    // Outside the open drawer, where a real pointer cannot reach: it stands for the outcome's Dismiss.
    fireEvent.click(screen.getByText('free'));
    expect(await screen.findByText(will(AFTER))).toBeInTheDocument();
    expect(off(otherAddress())).toBe(false);
  });
});
