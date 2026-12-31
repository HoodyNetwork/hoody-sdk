// Vitest: the suggested name of a Bot link stands in the field, and a press gives another one.
//   - the field holds the suggested name (before: an empty field with the name as its hint, and no way to another);
//   - a press asks for another: the old name and its address stay until the new one is there, then both change at once;
//   - no other name came: the old one stays and the field says so;
//   - typing over it works, also while another name is on its way; an emptied field gets the suggestion back when it is left;
//   - the name shown is always the name sent; while a create runs, or may have gone through, the name cannot be changed.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { CoreQueryProvider } from '@core';
import { useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { BotLink, BotView, Change, LinkOffer } from './data';
import { openLinkRow } from './link.testkit';
import page from './page';
import { GiveLinkDrawer } from './parts/LinkDrawers';
import strings from './strings.en.json';

const bot = { key: 'c1~global~chief', id: 'chief', uid: 'u-chief', name: 'Chief' } as BotView;
const FIRST = 'topsoil-iguana-legume-2258d';
const SECOND = 'quiet-amber-heron-bot';
/** What the page's offer holds once a create failed. */
const AFTER = 'sleek-teal-otter-9gcu2';
const offer: LinkOffer = { door: 'ready', suggestedLabel: FIRST, zone: 'bots.example.test' };

type Sent = { label: string; cors: boolean };
type Answer = { data?: LinkOffer | undefined; isError: boolean };
interface Stage {
  sent: Sent[];
  /** Reads of another name so far. */
  asked: number;
  /** Ends the read that is out: a new name, or none. */
  answer(label: string | null): Promise<void>;
  /** The outcome the create shows. */
  create(outcome: string, code?: string): Promise<void>;
}

/** The drawer over an offer that a read replaces, as the page's own query does, and a create whose outcome the test sets. */
async function stage(start: LinkOffer | undefined = offer): Promise<Stage> {
  let end: ((label: string | null) => void) | undefined;
  let outcomeIs: (outcome: string, code?: string) => void = () => undefined;
  const s: Stage = {
    sent: [], asked: 0,
    answer: (label) => act(async () => { end?.(label); await Promise.resolve(); }),
    create: (outcome, code) => act(async () => outcomeIs(outcome, code)),
  };
  function Page(): ReactNode {
    const [now, setNow] = useState(start);
    const [st, setSt] = useState<{ outcome: string; code?: string }>({ outcome: 'idle' });
    outcomeIs = (outcome, code) => {
      setSt({ outcome, ...(code ? { code } : {}) });
      // Each create reads the offer again when it ends, also when it failed (data.ts useCreateLink).
      if (outcome === 'failed') setNow({ ...offer, suggestedLabel: AFTER });
    };
    const renew = (): Promise<Answer> => {
      s.asked += 1;
      return new Promise((resolve) => {
        end = (label) => {
          if (label === null) return resolve({ data: now, isError: true });
          const data = { ...offer, suggestedLabel: label };
          // The page hears of the new offer after the read's own answer, as from the query.
          setTimeout(() => setNow(data), 0);
          resolve({ data, isError: false });
        };
      });
    };
    const create = {
      run: (v: Sent) => { s.sent.push(v); setSt({ outcome: 'running' }); return new Promise(() => undefined); },
      outcome: st.outcome === 'running' ? 'idle' : st.outcome, running: st.outcome === 'running', code: st.code,
      data: undefined, details: undefined, idem: undefined, readBack: async () => true, dismiss: () => undefined, reset: () => undefined,
    } as unknown as Change<BotLink, Sent>;
    return <GiveLinkDrawer open onClose={() => undefined} bot={bot} offer={now} renewOffer={renew} create={create} />;
  }
  const router = createRouter({ routeTree: createRootRoute({ component: Page }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
  await openLinkRow(await screen.findByRole('dialog', { name: strings['giveLink.title'] }), 'name');
  return s;
}
afterEach(cleanup);

const dlg = () => screen.getByRole('dialog', { name: strings['giveLink.title'] });
const box = () => within(dlg()).getByRole<HTMLInputElement>('textbox', { name: strings['giveLink.labelField'] });
const other = () => within(dlg()).getByRole('button', { name: strings['newBot.reroll'] });
const createLink = () => within(dlg()).getByRole('button', { name: strings['giveLink.create'] });
const address = () => within(dlg()).getByRole('group', { name: strings['giveLink.previewLabel'] }).textContent;
const at = (label: string) => `https://${label}.bots.example.test`;
const off = (b: HTMLElement) => b.hasAttribute('disabled') || b.getAttribute('aria-disabled') === 'true';

describe('Give it a link: the suggested name stands in the field', () => {
  it('the field holds it, the address shows it and it is what is sent', async () => {
    const s = await stage();
    expect(box().value).toBe(FIRST);
    expect(address()).toContain(at(FIRST));
    await userEvent.click(createLink());
    expect(s.sent).toEqual([{ label: FIRST, cors: true }]);
  });

  it('a press gives another: the old name and address stay until it is there, then the new ones are shown and sent', async () => {
    const s = await stage();
    await userEvent.click(other());
    expect(s.asked).toBe(1);
    expect(box().value).toBe(FIRST);
    expect(address()).toContain(at(FIRST));
    // A second press while the first is out asks nothing more.
    await userEvent.click(other());
    expect(s.asked).toBe(1);
    await s.answer(SECOND);
    expect(box().value).toBe(SECOND);
    expect(address()).toContain(at(SECOND));
    await userEvent.click(createLink());
    expect(s.sent.map((v) => v.label)).toEqual([SECOND]);
  });

  it('no other name came: the old one stays, the field says so, and the next press asks again', async () => {
    const s = await stage();
    await userEvent.click(other());
    await s.answer(null);
    expect(box().value).toBe(FIRST);
    expect(box()).not.toBeInvalid();
    expect(within(dlg()).getByText(strings['giveLink.noOther'])).toBeVisible();
    await userEvent.click(other());
    expect(within(dlg()).queryByText(strings['giveLink.noOther'])).toBeNull();
    await s.answer(SECOND);
    expect(box().value).toBe(SECOND);
  });

  it('the same name came again: that is no other name, and the field says so', async () => {
    const s = await stage();
    await userEvent.click(other());
    await s.answer(FIRST);
    expect(box().value).toBe(FIRST);
    expect(within(dlg()).getByText(strings['giveLink.noOther'])).toBeVisible();
  });

  it('typing over it works, and a press replaces what was typed', async () => {
    const s = await stage();
    await userEvent.clear(box());
    await userEvent.type(box(), 'chief-support-bot');
    expect(address()).toContain(at('chief-support-bot'));
    await userEvent.click(other());
    expect(box().value).toBe('chief-support-bot');
    await s.answer(SECOND);
    expect(box().value).toBe(SECOND);
  });

  it('what is typed while another name is on its way stays', async () => {
    const s = await stage();
    await userEvent.click(other());
    fireEvent.change(box(), { target: { value: 'chief-support-bot' } });
    await s.answer(SECOND);
    await waitFor(() => expect(off(other())).toBe(false));
    expect(box().value).toBe('chief-support-bot');
    expect(address()).toContain(at('chief-support-bot'));
  });

  it('emptied, the address is the suggested one again, and the field gets the name back when it is left', async () => {
    await stage();
    await userEvent.clear(box());
    expect(box().value).toBe('');
    expect(address()).toContain(at(FIRST));
    await userEvent.tab();
    expect(box().value).toBe(FIRST);
  });
});

describe('Give it a link: no other name while a create is on its way', () => {
  it('runs: the button and the field are locked on the name that was sent', async () => {
    const s = await stage();
    await userEvent.click(createLink());
    expect(off(other())).toBe(true);
    expect(box()).toBeDisabled();
    expect(box().value).toBe(FIRST);
    await userEvent.click(other());
    expect(s.asked).toBe(0);
  });

  it('may have gone through: still locked; refused: open again', async () => {
    const s = await stage();
    await userEvent.click(createLink());
    await s.create('pending');
    expect(off(other())).toBe(true);
    expect(box().value).toBe(FIRST);
    await s.create('failed', 'BOT_LABEL_TAKEN');
    // The refused name stays, marked, though the page holds another suggestion by now.
    expect(box().value).toBe(FIRST);
    expect(address()).toContain(at(FIRST));
    expect(box()).toBeInvalid();
    expect(off(other())).toBe(false);
    await userEvent.click(other());
    expect(box().value).toBe(FIRST);
    await s.answer(SECOND);
    expect(box().value).toBe(SECOND);
    expect(box()).not.toBeInvalid();
    await userEvent.click(createLink());
    expect(s.sent.map((v) => v.label)).toEqual([FIRST, SECOND]);
  });

  it('failed for another reason: the name stays, not marked, and Create link sends the same one again', async () => {
    const s = await stage();
    await userEvent.click(createLink());
    await s.create('failed', 'INTERNAL');
    expect(box().value).toBe(FIRST);
    expect(address()).toContain(at(FIRST));
    expect(box()).not.toBeInvalid();
    await userEvent.click(createLink());
    expect(s.sent.map((v) => v.label)).toEqual([FIRST, FIRST]);
  });

  it('a refused name emptied by hand: the field takes the suggestion that stands now', async () => {
    const s = await stage();
    await userEvent.click(createLink());
    await s.create('failed', 'BOT_LABEL_TAKEN');
    await userEvent.clear(box());
    expect(address()).toContain(at(AFTER));
    await userEvent.tab();
    expect(box().value).toBe(AFTER);
    expect(box()).not.toBeInvalid();
  });

  it('a name on its way when Create link is pressed does not change what is shown', async () => {
    const s = await stage();
    await userEvent.click(other());
    await userEvent.click(createLink());
    await s.answer(SECOND);
    expect(s.sent.map((v) => v.label)).toEqual([FIRST]);
    expect(box().value).toBe(FIRST);
    expect(address()).toContain(at(FIRST));
  });

  it('no link can be made (its offer is not read, or the door is shut): nothing to ask for', async () => {
    await stage({ ...offer, door: 'unavailable' });
    expect(off(other())).toBe(true);
  });
});

describe('on the page', () => {
  it('the Bot\'s own drawer asks for another name', async () => {
    await renderPage(page, { state: 'noLinkNames', path: `/bots?sel=${encodeURIComponent('c-atlas~a1b2c3d4e5f60718293a4b5c~chief')}&tab=link&drawer=link` });
    await openLinkRow(await screen.findByRole('dialog', { name: strings['giveLink.title'] }), 'name');
    await waitFor(() => expect(box().value).not.toBe(''));
    const was = box().value;
    await userEvent.click(other());
    await waitFor(() => expect(box().value).not.toBe(was));
    expect(address()).toContain(`https://${box().value}.hoody.bot`);
  });
});
