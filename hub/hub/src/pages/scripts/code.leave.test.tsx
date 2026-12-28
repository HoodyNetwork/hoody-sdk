// Code typed into a script is kept while Scripts is open (another tab, another script, New script) and lost when Scripts is
// left, so a way out asks "Discard changes?" first: once, whatever else on the page is not saved, and also for a script left
// for another one.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { switchLosses } from '@core';
import overlayStrings from '@kit/overlays/strings.en.json';
import kitStrings from '@kit/strings.en.json';
import page from './page';
import strings from './strings.en.json';

vi.setConfig({ testTimeout: 60000 });
const SLOW = { timeout: 20000 };
const SEL = 'atlas.00a1~weather.ts';
const OTHER = 'atlas.00a1~health.ts';
const code = () => screen.findByRole('textbox', { name: strings['code.label'] }, SLOW) as Promise<HTMLTextAreaElement>;
const asked = () => screen.findByRole('alertdialog', { name: kitStrings['drawer.discardAsk'] }, SLOW);
const press = async (name: string) => userEvent.click(within(await asked()).getByRole('button', { name }));

afterEach(cleanup);

async function open(typed = '// mine\n') {
  const r = await renderPage(page, { path: `/scripts?sel=${SEL}&tab=code` });
  const box = await code();
  await waitFor(() => expect(box.readOnly).toBe(false), SLOW);
  if (typed) await userEvent.type(box, typed, { initialSelectionStart: 0, initialSelectionEnd: 0 });
  const go = (href: string) => act(async () => { void r.router.navigate({ href } as never); await new Promise((res) => setTimeout(res, 30)); });
  return { go, at: () => r.router.state.location };
}

describe('leaving Scripts with typed code', () => {
  it('asks; Keep editing keeps the code, Discard goes on', async () => {
    const { go, at } = await open();
    await go('/keys');
    await press(kitStrings['drawer.keepEditing']);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), SLOW);
    expect(at().pathname).toBe('/scripts');
    expect((await code()).value).toMatch(/^\/\/ mine\n/);
    await go('/keys');
    await press(kitStrings['drawer.discard']);
    await waitFor(() => expect(at().pathname).toBe('/keys'), SLOW);
  });

  it('nothing typed: no question', async () => {
    const { go, at } = await open('');
    await go('/keys');
    await waitFor(() => expect(at().pathname).toBe('/keys'), SLOW);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('another script, another tab and New script keep the code and ask nothing; leaving from there asks', async () => {
    const { go, at } = await open();
    for (const [href, path] of [[`/scripts?sel=${SEL}&tab=test`, '/scripts'], [`/scripts?sel=${OTHER}&tab=code`, '/scripts'], ['/scripts', '/scripts']] as const) {
      await go(href);
      expect(screen.queryByRole('alertdialog'), href).toBeNull();
      expect(at().pathname, href).toBe(path);
    }
    await go('/scripts/new');
    await waitFor(() => expect(at().pathname).toMatch(/^\/scripts\/new/), SLOW);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await go(`/scripts?sel=${SEL}&tab=code`);
    expect((await code()).value).toMatch(/^\/\/ mine\n/);
    await go('/scripts');
    await go('/keys');
    expect(await asked()).toBeInTheDocument();
    expect(at().pathname).toBe('/scripts');
  });

  it('a realm switch and a sign-out know of it too, also from another script; not when nothing was typed', async () => {
    const { go } = await open();
    expect(switchLosses()).toEqual([overlayStrings.unsavedLoss]);
    await go(`/scripts?sel=${OTHER}&tab=code`);
    expect(switchLosses()).toEqual([overlayStrings.unsavedLoss]);
    cleanup();
    await open('');
    expect(switchLosses()).toEqual([]);
  });

  it('code and settings both not saved: one question', async () => {
    const { go, at } = await open();
    await go(`/scripts?sel=${SEL}&tab=settings`);
    await userEvent.type(await screen.findByRole('textbox', { name: strings['magic.f.timeout'] }, SLOW), '45s');
    await go('/keys');
    await press(kitStrings['drawer.discard']);
    await waitFor(() => expect(at().pathname).toBe('/keys'), SLOW);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});
