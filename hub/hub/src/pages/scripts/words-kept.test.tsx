// Vitest: "Ask the agent" stands under the code of an open script. An address of this page without the script asks before it
// takes what was typed there; an untouched one goes at once.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import { describe, expect, it, vi } from 'vitest';
import page from './page';
import strings from './strings.en.json';

vi.setConfig({ testTimeout: 60_000 });
const SLOW = { timeout: 20_000 };
const words = () => screen.findByRole('textbox', { name: strings['ai.ask'] }, SLOW);
const asked = () => screen.findByRole('alertdialog', { name: kitStrings['drawer.discardAsk'] }, SLOW);
const open = async () => {
  const r = await renderPage(page, { path: '/scripts?sel=atlas.00a1~weather.ts&ai=1' });
  await words();
  return {
    toList: () => act(async () => { void r.router.navigate({ href: '/scripts' } as never); await new Promise((res) => setTimeout(res, 20)); }),
    sel: () => (r.router.state.location.search as { sel?: string }).sel,
  };
};

describe('words for the agent', () => {
  it('half written, the list: asks; Keep editing keeps them, Discard goes on', async () => {
    const { toList, sel } = await open();
    await userEvent.type(await words(), 'add a header');
    await toList();
    await userEvent.click(within(await asked()).getByRole('button', { name: kitStrings['drawer.keepEditing'] }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), SLOW);
    expect(sel()).toBeDefined();
    expect(await words()).toHaveValue('add a header');
    await toList();
    await userEvent.click(within(await asked()).getByRole('button', { name: kitStrings['drawer.discard'] }));
    await waitFor(() => expect(sel()).toBeUndefined(), SLOW);
  });

  it('nothing written: goes at once', async () => {
    const { toList, sel } = await open();
    await toList();
    await waitFor(() => expect(sel()).toBeUndefined(), SLOW);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});
