// The review's model, rounds and cost limit in a chat's Automatic review: only what was changed is sent beside what the chat had set, the
// line under the switch says what Save will do, and a model that was not taken is said and changes nothing.
import { boot } from '@core/test/env';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { agent } from '@core';
import type { ReviewModelProps } from '../agents/ReviewModel';

const field = vi.hoisted(() => ({ now: null as unknown }));
vi.mock('../agents/ReviewModel', () => ({ ReviewModel: (p: unknown) => { field.now = p; return null; } }));
import fileStrings from '../agents/FileSettings.strings.en.json';
import { AutoReviewDialog } from './AutoReviewDialog';
import strings from './ConvMenu.strings.en.json';
import { createAutoReviewAttempts } from './reviewAttempts';

const BASE = { enabled: false, reviewer_model: '', verifier_model: '', max_rounds: 2, min_severity: 'medium', verify: true, max_cost_usd: 0, max_wall_ms: 600000, source: 'default', allowed: true };
const CHAT = { key: 'k', computer: 'atlas.1234', realm: 'global', sid: 's-1', target: 'c' };
const chooser = () => field.now as ReviewModelProps;
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 5)); });

async function open(over: Record<string, unknown> = {}) {
  const set = vi.fn(() => Promise.resolve({ ok: true, body: { status: 200, body: { status: 'ok' } } }));
  let holds = over;
  const calls = { set, read: vi.fn(() => Promise.resolve({ ok: true, body: { session: { id: 's-1', realm: 'global', auto_review: { ...BASE, ...holds } } } })) } as unknown as agent.AutoReviewApi;
  render(<AutoReviewDialog isOpen onClose={() => {}} chat={CHAT} calls={calls} allowed={() => true} unavailable="" attempts={createAutoReviewAttempts()} reviewNow={{ why: '', onPress: () => {} }} returnFocus={() => null} />);
  await flush();
  const d = screen.getByRole('alertdialog');
  /** Another device changes them: the next read says so. */
  return { set, d, elsewhere: (then: Record<string, unknown>) => { holds = then; }, save: async () => { await userEvent.click(within(d).getByRole('button', { name: strings['autoReview.save'] })); await flush(); } };
}

beforeEach(() => { boot(); });
afterEach(() => cleanup());

describe('Automatic review: the model that reviews', () => {
  it('a picked model is sent with the switch, and what the chat had set stays', async () => {
    const { set, d, save } = await open({ max_rounds: 3, session: { max_rounds: 3 } });
    await userEvent.click(within(d).getByRole('switch'));
    act(() => { chooser().onPick('reviewer_model', 'openai/gpt-5', false); });
    expect(chooser().value).toBe('openai/gpt-5');
    await save();
    expect(set).toHaveBeenCalledExactlyOnceWith('s-1', { max_rounds: 3, enabled: true, reviewer_model: 'openai/gpt-5' }, 'global', null);
  });
  it('the model alone can change: the switch is not sent, and the line says what Save does', async () => {
    const { set, d, save } = await open({ enabled: true, source: 'agent' });
    act(() => { chooser().onPick('reviewer_model', 'openai/gpt-5', false); });
    expect(within(d).getByText(strings['autoReview.will.change'])).toBeInTheDocument();
    await save();
    expect(set).toHaveBeenCalledExactlyOnceWith('s-1', { reviewer_model: 'openai/gpt-5' }, 'global', null);
  });
  it('back to Automatic is sent as such; the same model again is no change', async () => {
    const { set, save } = await open({ enabled: true, source: 'session', reviewer_model: 'openai/gpt-5', session: { enabled: true, reviewer_model: 'openai/gpt-5' } });
    act(() => { chooser().onPick('reviewer_model', 'openai/gpt-5', false); });
    await save();
    expect(set).not.toHaveBeenCalled();
    act(() => { chooser().onPick('reviewer_model', '', false); });
    await save();
    expect(set).toHaveBeenCalledExactlyOnceWith('s-1', { enabled: true, reviewer_model: '' }, 'global', null);
  });
  it('a model that was not taken is said and changes nothing', async () => {
    const { set, d, save } = await open();
    act(() => { chooser().onRefused('reviewer_model', 'fusion/team', 'cannot'); });
    // By the model's readable name, never its path.
    expect(within(d).getByText(fileStrings['review.pick.cannot'].replace('{{model}}', 'Team'))).toBeInTheDocument();
    await save();
    expect(set).not.toHaveBeenCalled();
  });
  it('the line under the switch goes with the switch', async () => {
    const { d } = await open();
    expect(within(d).getByText(strings['autoReview.src.default'])).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('switch'));
    expect(within(d).getByText(strings['autoReview.will.on'])).toBeInTheDocument();
    expect(within(d).queryByText(strings['autoReview.src.default'])).toBeNull();
    await userEvent.click(within(d).getByRole('switch'));
    expect(within(d).getByText(strings['autoReview.src.default'])).toBeInTheDocument();
  });
  it('rounds and the cost limit stand under More; an emptied limit is none', async () => {
    const { set, d, save } = await open({ max_cost_usd: 2, session: { max_cost_usd: 2 } });
    await userEvent.click(within(d).getByRole('button', { name: strings['autoReview.more'] }));
    const cost = within(d).getByRole('textbox', { name: strings['autoReview.cost'] });
    await userEvent.clear(cost);
    await userEvent.tab();
    const rounds = within(d).getByRole('textbox', { name: strings['autoReview.rounds'] });
    await userEvent.clear(rounds);
    await userEvent.type(rounds, '4');
    await userEvent.tab();
    await save();
    expect(set).toHaveBeenCalledExactlyOnceWith('s-1', { max_cost_usd: 0, max_rounds: 4 }, 'global', null);
  });
  const more = async (d: HTMLElement) => { await userEvent.click(within(d).getByRole('button', { name: strings['autoReview.more'] })); };
  it('a setting changed elsewhere meanwhile is never replaced unseen: it is said, and the next Save is over what holds', async () => {
    const { set, elsewhere, d, save } = await open({ max_rounds: 2 });
    act(() => { chooser().onPick('reviewer_model', 'openai/gpt-5', false); });
    elsewhere({ max_rounds: 2, reviewer_model: 'openai/other', session: { reviewer_model: 'openai/other' } });
    await save();
    expect(set).not.toHaveBeenCalled();
    expect(within(d).getByText(strings['review.err.changed'])).toBeInTheDocument();
    // Its field shows what holds now; picked again it goes out.
    expect(chooser().value).toBe('openai/other');
    act(() => { chooser().onPick('reviewer_model', 'openai/gpt-5', false); });
    expect(within(d).queryByText(strings['review.err.changed'])).toBeNull();
    await save();
    expect(set).toHaveBeenCalledExactlyOnceWith('s-1', { reviewer_model: 'openai/gpt-5' }, 'global', null);
  });
  it.each([[false, true], [true, false]])('a switch nobody moved here stays as it was put elsewhere (%s, then %s)', async (first, then) => {
    const { set, elsewhere, save } = await open({ enabled: first, source: 'session', session: { enabled: first } });
    act(() => { chooser().onPick('reviewer_model', 'openai/gpt-5', false); });
    elsewhere({ enabled: then, source: 'session', session: { enabled: then } });
    await save();
    expect(set).toHaveBeenCalledExactlyOnceWith('s-1', { enabled: then, reviewer_model: 'openai/gpt-5' }, 'global', null);
  });
  it('the computer turned review off meanwhile: nothing is sent, and that is what stands there', async () => {
    const { set, elsewhere, d, save } = await open();
    act(() => { chooser().onPick('reviewer_model', 'openai/gpt-5', false); });
    elsewhere({ allowed: false, source: 'settings' });
    await save();
    expect(set).not.toHaveBeenCalled();
    expect(chooser().value).toBe('');
    expect(within(d).getByText((x) => x.startsWith(strings['autoReview.src.settings'].split('{{computer}}')[0]!))).toBeInTheDocument();
  });
  it('0 typed as the cost limit is no limit; minus in an emptied field does not jump to the highest', async () => {
    const { d } = await open({ max_cost_usd: 2, session: { max_cost_usd: 2 } });
    await more(d);
    const cost = within(d).getByRole('textbox', { name: strings['autoReview.cost'] });
    await userEvent.clear(cost);
    await userEvent.keyboard('{ArrowDown}');
    expect(cost).toHaveValue('');
    await userEvent.tab();
    await userEvent.type(cost, '0');
    await userEvent.tab();
    expect(cost).toHaveValue('');
  });
  it('one that was only changed there stays, also where it was moved here and back', async () => {
    const { set, elsewhere, d, save } = await open({ max_rounds: 2 });
    act(() => { chooser().onPick('reviewer_model', 'openai/gpt-5', false); });
    act(() => { chooser().onPick('reviewer_model', '', false); });
    await userEvent.click(within(d).getByRole('switch'));
    elsewhere({ reviewer_model: 'openai/other', max_rounds: 4, session: { reviewer_model: 'openai/other', max_rounds: 4 } });
    await save();
    expect(set).toHaveBeenCalledExactlyOnceWith('s-1', { reviewer_model: 'openai/other', max_rounds: 4, enabled: true }, 'global', null);
  });
  it('from no limit, plus begins at the smallest one and minus does nothing', async () => {
    const { d } = await open();
    await more(d);
    const cost = within(d).getByRole('textbox', { name: strings['autoReview.cost'] });
    cost.focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(cost).toHaveValue('');
    await userEvent.keyboard('{ArrowUp}');
    expect(cost).toHaveValue('$0.50');
  });
  it('Enter in a number takes the number and sends nothing; Save sends it', async () => {
    const { set, d, save } = await open();
    await userEvent.click(within(d).getByRole('switch'));
    await more(d);
    const rounds = within(d).getByRole('textbox', { name: strings['autoReview.rounds'] });
    await userEvent.clear(rounds);
    await userEvent.type(rounds, '5{Enter}');
    expect(set).not.toHaveBeenCalled();
    await save();
    expect(set).toHaveBeenCalledExactlyOnceWith('s-1', { enabled: true, max_rounds: 5 }, 'global', null);
  });
  it('settings changed while it is off: the line says that no review runs', async () => {
    const { d } = await open();
    act(() => { chooser().onPick('reviewer_model', 'openai/gpt-5', false); });
    expect(within(d).getByText(strings['autoReview.will.kept'])).toBeInTheDocument();
  });
});
