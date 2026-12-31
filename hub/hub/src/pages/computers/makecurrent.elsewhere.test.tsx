// "Switch to this computer" for a computer outside the realm chosen at the top: the shell would choose one of that realm again,
// so the button and the menu's entry are off and say why. In its own realm, and under All realms, they work.
import { rememberedComputerId } from '@core';
import { describe, expect, it } from 'vitest';
import { interpolate } from '@kit';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { menuOf } from './cards.testing';
import { computers } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const borealis = computers.find((c) => c.name === 'borealis')!;
const atlas = computers.find((c) => c.name === 'atlas')!;
const why = interpolate(strings['goto.elsewhere'], { name: 'borealis' });
const shell = (realmId: string) => ({ realms: [], realmId, computers: [] });
const SLOW = { timeout: 20_000 };
const button = () => screen.findByRole('button', { name: strings['menu.makeCurrent.short'] }, SLOW);

describe('computers: Switch to this computer, outside the chosen realm', () => {
  it('the head: off, with why; a press chooses nothing', async () => {
    await renderPage(page, { path: '/computers?sel=borealis.00b2', shell: shell(atlas.realm_ids![0]!) });
    const b = await button();
    expect(b).toHaveAttribute('aria-disabled', 'true');
    expect(b).toHaveAccessibleDescription(why);
    await userEvent.click(b);
    expect(rememberedComputerId()).not.toBe(borealis.id);
    expect(screen.queryByText(strings['current.label'])).toBeNull();
  }, 40_000);

  it('the menu in the list says the same', async () => {
    await renderPage(page, { path: '/computers', realm: 'all', shell: shell(atlas.realm_ids![0]!) });
    const item = within(await menuOf('borealis')).getByRole('menuitem', { name: new RegExp(`^${interpolate(strings['menu.makeCurrent'], { name: borealis.name })}`) });
    expect(item).toHaveAttribute('aria-disabled', 'true');
    expect(item).toHaveAccessibleDescription(why);
  }, 40_000);

  it.each([['its own realm', borealis.realm_ids![0]!], ['All realms', 'all']])('in %s it switches', async (_n, realmId) => {
    await renderPage(page, { path: '/computers?sel=borealis.00b2', shell: shell(realmId) });
    const b = await button();
    expect(b).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(b);
    expect(await screen.findByText(strings['current.label'], {}, SLOW)).toBeInTheDocument();
    expect(rememberedComputerId()).toBe(borealis.id);
  }, 40_000);
});
