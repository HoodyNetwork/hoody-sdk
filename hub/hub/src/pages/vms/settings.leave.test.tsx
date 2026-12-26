// A VM's settings form stands in its Settings tab: another tab, or the list, picked over an unsaved value asks "Discard
// changes?" first; a value saved meanwhile asks nothing.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import './fixtures';
import { changeLog, resetChangeFixtures } from './fixtures.ports';
import page from './page';
import strings from './strings.en.json';

vi.setConfig({ testTimeout: 60000 });
const SLOW = { timeout: 20000 };
const cpus = () => screen.findByRole('textbox', { name: strings['settings.cpus'] }, SLOW);
const open = async () => {
  const r = await renderPage(page, { state: 'settings-saved', path: '/vms/win11?tab=settings' });
  await userEvent.clear(await cpus());
  await userEvent.type(await cpus(), '4');
  await userEvent.tab();
  const go = (href: string) => act(async () => { void r.router.navigate({ href } as never); await new Promise((res) => setTimeout(res, 20)); });
  const at = () => `${r.router.state.location.pathname}?${(r.router.state.location.search as { tab?: string }).tab ?? ''}`;
  return { go, at };
};
const asked = () => screen.findByRole('alertdialog', { name: kitStrings['drawer.discardAsk'] }, SLOW);

beforeEach(() => resetChangeFixtures());

describe('leaving a VM\'s settings with an unsaved value', () => {
  it('another tab asks; Keep editing keeps the value', async () => {
    const { go, at } = await open();
    await go('/vms/win11?tab=ports');
    await userEvent.click(within(await asked()).getByRole('button', { name: kitStrings['drawer.keepEditing'] }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), SLOW);
    expect(at()).toBe('/vms/win11?settings');
    expect(await cpus()).toHaveValue('4');
  });

  it('the VM list asks; Discard goes on', async () => {
    const { go, at } = await open();
    await go('/vms');
    await userEvent.click(within(await asked()).getByRole('button', { name: kitStrings['drawer.discard'] }));
    await waitFor(() => expect(at()).toBe('/vms?'), SLOW);
    expect(changeLog).toEqual([]);
  });

  it('saved: no question', async () => {
    const { go, at } = await open();
    await userEvent.click(await screen.findByRole('button', { name: strings['settings.save'] }, SLOW));
    await screen.findByText(strings['settings.saved'], undefined, SLOW);
    await go('/vms/win11?tab=ports');
    await waitFor(() => expect(at()).toBe('/vms/win11?ports'), SLOW);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});
