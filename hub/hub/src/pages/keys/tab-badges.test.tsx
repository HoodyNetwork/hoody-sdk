// Keys page, narrow window: the Shared access tab carries its count badge whichever tab is open, so it does not vanish when
// the person switches tabs. The API keys tab has none.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent } from '@app/testing';
import page from './page';
import strings from './strings.en.json';
import { narrowWindow } from './testNarrow';

const tab = (name: string) => screen.findByRole('tab', { name: new RegExp(`^${name}`) });
const badgeOf = async (name: string) => {
  const el = await tab(name);
  return el.textContent ?? '';
};

let wide = () => {};
beforeEach(() => { wide = narrowWindow(); });
afterEach(() => wide());

describe('keys: tab badges on every tab', () => {
  it('the API keys tab has no number: it would count all keys, while the list opens on the active ones and says how many', async () => {
    await renderPage(page);
    await screen.findByRole('row', { name: /ci-deploy/ }, { timeout: 8000 });
    expect(await badgeOf(strings['tab.keys'])).toBe(strings['tab.keys']);
    expect(screen.getByText(/^\d+ keys(?:, \d+ shares?)?$/)).toBeInTheDocument();
  }, 40000);

  it('the Shared access count shows on the API keys and SSH tabs once the list is in', async () => {
    await renderPage(page);
    await userEvent.click(await tab(strings['tab.shared']));
    await screen.findByRole('tab', { name: new RegExp(`${strings['tab.shared']}.*\\d`) }, { timeout: 8000 });
    const onShared = (await badgeOf(strings['tab.shared'])).replace(/\D/g, '');
    for (const other of [strings['tab.keys'], strings['tab.ssh']]) {
      await userEvent.click(await tab(other));
      await screen.findByRole('tab', { name: new RegExp(`${strings['tab.shared']}.*\\d`) }, { timeout: 8000 });
      expect((await badgeOf(strings['tab.shared'])).replace(/\D/g, '')).toBe(onShared);
    }
  }, 40000);
});
