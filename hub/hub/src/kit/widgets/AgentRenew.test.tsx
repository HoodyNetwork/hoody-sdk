// AgentRenew shows its button only when core offers a renewal, renews only on the press, and says what came of it.
// What core offers, checks and sends is core's own test (core/agent-signin.renew.test.ts).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as CoreModule from '@core';
import type { RenewResult } from '@core';
const w = vi.hoisted(() => ({
  target: null as { project: { id: string }; container: { id: string } } | null,
  gen: 1,
  offers: [] as string[],
  offer: (() => Promise.resolve(true)) as () => Promise<boolean>,
  sent: [] as string[],
  answer: (() => Promise.resolve({ kind: 'renewed' })) as () => Promise<unknown>,
}));
vi.mock('@core', async (orig) => {
  const real = await orig<typeof CoreModule>();
  return {
    ...real,
    useCore: () => ({ account: 'u1', gen: w.gen, target: w.target }),
    capture: () => ({ account: 'u1', gen: w.gen, target: w.target }),
    agentRenewOffer: (_: unknown, t: { container: { id: string } }) => { w.offers.push(t.container.id); return w.offer(); },
    renewAgentLogin: (_: unknown, t: { container: { id: string } }) => { w.sent.push(t.container.id); return w.answer(); },
  };
});
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeT } from '../strings';
import { AgentRenew } from './AgentRenew';
import strings from './AgentRenew.strings.en.json';

const on = (id: string) => ({ project: { id: 'p1' }, container: { id } });
const t = makeT(strings);
const button = () => screen.queryByRole('button', { name: strings['renew.press'] });
const ATLAS = { id: 'c1', name: 'atlas' };
const show = async () => { let r!: ReturnType<typeof render>; await act(async () => { r = render(<AgentRenew computer={ATLAS} />); }); return r; };

beforeEach(() => {
  Object.assign(w, { target: on('c1'), gen: 1, offers: [], sent: [], offer: () => Promise.resolve(true), answer: () => Promise.resolve({ kind: 'renewed' }) });
});

describe('AgentRenew', () => {
  it('says what the press does before it, names the computer, and sends nothing by itself', async () => {
    await show();
    expect(screen.getByRole('heading', { name: t('renew.title', { computer: 'atlas' }) })).toBeVisible();
    expect(screen.getByText(strings['renew.line'])).toBeVisible();
    expect(strings['renew.line']).toMatch(/same access as a new sign-in, for example email and domains\. It replaces the key/);
    expect(strings['renew.line']).toMatch(/a step that is using Hoody or another computer at that moment can fail\.$/);
    expect(button()).toBeEnabled();
    expect(w.sent).toEqual([]);
  });
  it('draws nothing when core offers no renewal (an agent limited to a realm), or no computer is shown', async () => {
    w.offer = () => Promise.resolve(false);
    const r = await show();
    expect(r.container).toBeEmptyDOMElement();
    r.unmount();
    w.target = null;
    expect((await show()).container).toBeEmptyDOMElement();
    expect(w.offers).toEqual(['c1']);
  });
  it('one press, one renewal; pressed again while it runs sends nothing more; a later press renews again', async () => {
    let end!: (r: RenewResult) => void;
    w.answer = () => new Promise((r) => { end = r; });
    await show();
    await userEvent.click(button()!);
    await userEvent.click(button()!);
    expect(w.sent).toEqual(['c1']);
    await act(async () => end({ kind: 'renewed' }));
    expect(screen.getByRole('status')).toHaveTextContent(strings['renew.done']);
    w.answer = () => Promise.resolve({ kind: 'renewed' });
    await userEvent.click(button()!);
    expect(w.sent).toEqual(['c1', 'c1']);
    expect(screen.getByRole('status')).toHaveTextContent(strings['renew.done']);
  });
  it('each other answer in its own words, the button stays', async () => {
    const answers: [RenewResult, keyof typeof strings][] = [
      [{ kind: 'refused', reason: 'key' }, 'renew.refused'],
      [{ kind: 'refused', reason: 'cancelled' }, 'renew.refused'],
      [{ kind: 'notAllowed', reason: 'shared' }, 'renew.refused'],
      [{ kind: 'refused', reason: 'busy' }, 'renew.busy'],
      [{ kind: 'unknown' }, 'renew.unknown'],
    ];
    await show();
    for (const [r, key] of answers) {
      w.answer = () => Promise.resolve(r);
      await userEvent.click(button()!);
      expect(screen.getByText(strings[key]), key).toBeVisible();
      expect(screen.queryByText(strings['renew.done'])).toBeNull();
      expect(button()).toBeEnabled();
    }
  });
  it('the agent\'s sign-in changed since: it says nothing was changed, and offers no second press', async () => {
    w.answer = () => Promise.resolve({ kind: 'refused', reason: 'changed' });
    await show();
    await userEvent.click(button()!);
    expect(screen.getByText(strings['renew.refused'])).toBeVisible();
    expect(button()).toBeNull();
  });
  it('another computer shown: asked anew, and the first one\'s answer shows nowhere', async () => {
    let end!: (r: RenewResult) => void;
    w.answer = () => new Promise((r) => { end = r; });
    const r = await show();
    await userEvent.click(button()!);
    w.target = on('c2');
    // The drawer still speaks about atlas: its name does not stand over another computer's button.
    await act(async () => r.rerender(<AgentRenew computer={ATLAS} />));
    await act(async () => end({ kind: 'renewed' }));
    expect(w.offers).toEqual(['c1', 'c2']);
    expect(screen.getByRole('heading', { name: strings['renew.titleUnnamed'] })).toBeVisible();
    expect(screen.queryByText(strings['renew.done'])).toBeNull();
  });
});
