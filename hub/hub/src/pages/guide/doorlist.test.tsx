// Vitest: the list of ways to connect (parts/DoorList) keeps the kit SideTabs' keys: Down, Up, Home and End pick a way,
// focus it and put it in the address; a press picks one too.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

describe('guide ways to connect', () => {
  it('the arrows, Home and End pick a way and focus it', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: '/guide#connect' });
    const ways = await screen.findByRole('group', { name: strings['connect.pickDoor'] }, { timeout: 30_000 });
    const way = (id: 'ai' | 'coding' | 'cli' | 'browser') => within(ways).getByRole('button', { name: strings[`door.${id}`] });
    const picked = (id: 'ai' | 'coding' | 'cli' | 'browser') => {
      expect(way(id)).toHaveFocus();
      expect(way(id)).toHaveAttribute('aria-pressed', 'true');
      expect(within(ways).getAllByRole('button', { pressed: true })).toHaveLength(1);
    };
    await user.click(way('coding'));
    expect(way('coding')).toHaveAttribute('aria-pressed', 'true');
    await user.keyboard('{ArrowDown}');
    picked('cli');
    await user.keyboard('{ArrowUp}');
    picked('coding');
    await user.keyboard('{End}');
    picked('browser');
    await user.keyboard('{ArrowDown}');
    picked('browser');
    await user.keyboard('{Home}');
    picked('ai');
  }, 45_000);
});
