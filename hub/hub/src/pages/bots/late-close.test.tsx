// Vitest: a save or an action of a Bot may answer after the person went on (Back, Jump to). It closes its own drawer or question
// on its own Bot, never the one open by then, and a deleted Bot takes only its own page away.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Data from './data';
import page from './page';
import S from './strings.en.json';

/** The answers wait here until a case lets them go. */
const W = vi.hoisted(() => ({ gate: Promise.resolve() as Promise<void>, sent: 0 }));
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  type Change = { run: (...a: unknown[]) => Promise<unknown> };
  const held = (use: unknown) => (...a: unknown[]) => {
    const c = (use as (...x: unknown[]) => Change)(...a);
    return { ...c, run: async (...v: unknown[]) => { W.sent += 1; const r = await c.run(...v); await W.gate; return r; } };
  };
  return { ...real, useBotAction: held(real.useBotAction), usePatchLink: held(real.usePatchLink) };
});

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const SUPPORT = 'c-atlas~a1b2c3d4e5f60718293a4b5c~support';
const at = (bot: string, more: string) => `/bots?sel=${encodeURIComponent(bot)}${more}`;
const SLOW = { timeout: 20_000 };
type Page = Awaited<ReturnType<typeof renderPage>>;
const search = (r: Page) => r.router.state.location.search as Record<string, unknown>;
/** Holds the next answers; the returned function lets them go and waits for what they do. */
const hold = () => {
  let free: () => void = () => undefined;
  W.gate = new Promise((r) => { free = r; });
  return () => act(async () => { free(); await new Promise((r) => setTimeout(r, 50)); });
};
/** The person goes on; a leave question, where one is asked, was answered with yes. */
const goOn = (r: Page, to: string) => act(async () => { r.router.history.push(to, undefined, { ignoreBlocker: true }); });

beforeAll(async () => { await import('./view'); }, 180_000);
beforeEach(() => { W.gate = Promise.resolve(); W.sent = 0; });

describe('Link settings saved', () => {
  const save = async () => {
    const r = await renderPage(page, { path: at(CHIEF, '&tab=link&drawer=linkset') });
    const d = await screen.findByRole('dialog', { name: S['linkSet.title'] }, SLOW);
    await userEvent.click(within(d).getByRole('switch', { name: S['giveLink.cors'] }));
    const free = hold();
    await userEvent.click(within(d).getByRole('button', { name: S['ui.save'] }));
    await waitFor(() => expect(W.sent).toBe(1));
    return { r, free };
  };

  it('closes its drawer', async () => {
    const { r, free } = await save();
    expect(search(r).drawer).toBe('linkset');
    await free();
    await waitFor(() => expect(search(r).drawer).toBeUndefined());
  }, 60_000);

  it.each([
    ['another drawer of this Bot', CHIEF, 'key'],
    ['the same drawer of another Bot', SUPPORT, 'linkset'],
  ])('leaves %s open', async (_n, bot, drawer) => {
    const { r, free } = await save();
    await goOn(r, at(bot, `&tab=link&drawer=${drawer}`));
    await free();
    expect(search(r)).toMatchObject({ sel: bot, drawer });
  }, 60_000);
});

describe('a question answered', () => {
  const restart = async () => {
    const r = await renderPage(page, { path: at(CHIEF, '&do=reset') });
    const d = await screen.findByRole('alertdialog', undefined, SLOW);
    const free = hold();
    await userEvent.click(within(d).getByRole('button', { name: S['conv.reset'] }));
    await waitFor(() => expect(W.sent).toBe(1));
    return { r, free };
  };

  it('closes', async () => {
    const { r, free } = await restart();
    await free();
    await waitFor(() => expect(search(r).do).toBeUndefined());
    expect(search(r).sel).toBe(CHIEF);
  }, 60_000);

  it.each([
    ['another question about this Bot', CHIEF, 'forget'],
    ['the same question about another Bot', SUPPORT, 'reset'],
  ])('leaves %s open', async (_n, bot, ask) => {
    const { r, free } = await restart();
    await goOn(r, at(bot, `&do=${ask}`));
    await free();
    expect(search(r)).toMatchObject({ sel: bot, do: ask });
  }, 60_000);
});

describe('a Bot deleted', () => {
  const remove = async () => {
    const r = await renderPage(page, { path: at(CHIEF, '&do=delete') });
    const d = await screen.findByRole('alertdialog', undefined, SLOW);
    await userEvent.type(within(d).getByRole('textbox'), 'Chief');
    const free = hold();
    await userEvent.click(within(d).getByRole('button', { name: S['danger.deleteGo'] }));
    await waitFor(() => expect(W.sent).toBe(1));
    return { r, free };
  };

  it('its page closes with it', async () => {
    const { r, free } = await remove();
    await free();
    await waitFor(() => expect(search(r).sel).toBeUndefined());
    expect(search(r).do).toBeUndefined();
  }, 60_000);

  it('another Bot opened meanwhile stays open', async () => {
    const { r, free } = await remove();
    await goOn(r, at(SUPPORT, ''));
    await free();
    expect(search(r).sel).toBe(SUPPORT);
  }, 60_000);
});
