// Vitest: Security history's Sign-ins | Everything switch and the list it loads read ONE URL key (the view's own,
// `histhistory`), so the chip and the list never disagree; an older link's `?history=all` still opens Everything with
// its chip selected.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import { historyChoice } from './logic';
import page from './page';
import strings from './strings.en.json';

const SLOW = { timeout: 8000 };
const table = () => screen.findByRole('table', { name: strings['h.title'] }, SLOW);
const segment = (name: string) => screen.findByRole('radio', { name }, SLOW);
const refusedShown = async () => within(await table()).queryAllByText(strings['h.e.login_failed']).length > 0;

describe('security history: one key for the switch and the list', () => {
  it('the rule: the view key wins, an older ?history=all is the default, else Sign-ins', () => {
    expect(historyChoice(undefined, undefined)).toEqual({ which: 'signins', fallback: 'signins' });
    expect(historyChoice(undefined, 'all')).toEqual({ which: 'all', fallback: 'all' });
    expect(historyChoice('signins', 'all')).toEqual({ which: 'signins', fallback: 'all' });
    expect(historyChoice('all', undefined)).toEqual({ which: 'all', fallback: 'signins' });
    expect(historyChoice('bogus', undefined).which).toBe('signins');
  });

  it('an older ?history=all link opens Everything, its chip selected, and Sign-ins switches both back', async () => {
    const { router } = await renderPage(page, { path: '/account?history=all' });
    await waitFor(async () => expect(await refusedShown()).toBe(true), SLOW);
    expect((await segment(strings['h.all'])).getAttribute('aria-checked')).toBe('true');
    await userEvent.click(await segment(strings['h.signins']));
    await waitFor(async () => expect(await refusedShown()).toBe(false), SLOW);
    expect((await segment(strings['h.signins'])).getAttribute('aria-checked')).toBe('true');
    expect((router.state.location.search as Record<string, unknown>).histhistory).toBe('signins');
  });

  it('choosing Everything loads the full history', async () => {
    const { router } = await renderPage(page, { path: '/account?section=history' });
    expect(await refusedShown()).toBe(false);
    await userEvent.click(await segment(strings['h.all']));
    await waitFor(async () => expect(await refusedShown()).toBe(true), SLOW);
    expect((await segment(strings['h.all'])).getAttribute('aria-checked')).toBe('true');
    expect((router.state.location.search as Record<string, unknown>).histhistory).toBe('all');
  });

  it('a list that cannot be read keeps the switch: the other list stays one press away', async () => {
    const { router } = await renderPage(page, { state: 'history-error', path: '/account?section=history' });
    expect((await segment(strings['h.signins'])).getAttribute('aria-checked')).toBe('true');
    await userEvent.click(await segment(strings['h.all']));
    await waitFor(() => expect((router.state.location.search as Record<string, unknown>).histhistory).toBe('all'), SLOW);
    expect((await segment(strings['h.all'])).getAttribute('aria-checked')).toBe('true');
  });
});
