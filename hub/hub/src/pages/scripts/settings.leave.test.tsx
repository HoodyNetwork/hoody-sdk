// A script's settings are changed in its Settings tab and live there until saved: another tab, or another script, picked over
// a change asks "Discard changes?" first. (The Code tab's draft is kept by the page, so it asks nothing.)
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import { describe, expect, it, vi } from 'vitest';
import page from './page';
import strings from './strings.en.json';

vi.setConfig({ testTimeout: 60000 });
const SLOW = { timeout: 20000 };
const SEL = 'atlas.00a1~weather.ts';
const limit = () => screen.findByRole('textbox', { name: strings['magic.f.timeout'] }, SLOW);
const asked = () => screen.findByRole('alertdialog', { name: kitStrings['drawer.discardAsk'] }, SLOW);
const open = async () => {
  const r = await renderPage(page, { path: `/scripts?sel=${SEL}&tab=settings` });
  await userEvent.type(await limit(), '45s');
  const go = (href: string) => act(async () => { void r.router.navigate({ href } as never); await new Promise((res) => setTimeout(res, 20)); });
  const at = () => r.router.state.location.search as { tab?: string; sel?: string };
  return { go, at };
};

describe('leaving a script\'s settings with an unsaved change', () => {
  it('another tab asks; Keep editing keeps the change, Discard goes on', async () => {
    const { go, at } = await open();
    const typed = ((await limit()) as HTMLInputElement).value;
    await go(`/scripts?sel=${SEL}&tab=overview`);
    await userEvent.click(within(await asked()).getByRole('button', { name: kitStrings['drawer.keepEditing'] }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), SLOW);
    expect(at().tab).toBe('settings');
    expect(await limit()).toHaveValue(typed);
    await go(`/scripts?sel=${SEL}&tab=overview`);
    await userEvent.click(within(await asked()).getByRole('button', { name: kitStrings['drawer.discard'] }));
    await waitFor(() => expect(at().tab).toBe('overview'), SLOW);
  });

  it('back to the list asks', async () => {
    const { go, at } = await open();
    await go('/scripts');
    expect(await asked()).toBeInTheDocument();
    expect(at().sel).toBe(SEL);
  });
});
