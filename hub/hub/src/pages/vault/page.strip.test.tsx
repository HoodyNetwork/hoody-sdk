// Vitest: the Vault's lead as every other page's, with no joined strip below it: "Use with your agent" and More ("...")
// are buttons of their own beside New entry, which stays the primary.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen } from '@app/testing';
import { resetChanges } from '@core/changes';
import page from './page';
import strings from './strings.en.json';
import { requestLog, resetFixtureVaults } from './fixtures';

beforeEach(() => {
  resetChanges();
  resetFixtureVaults();
  requestLog.length = 0;
  vi.stubGlobal('isSecureContext', true);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the Vault header', () => {
  it('holds More and "Use with your agent" as two buttons beside New entry: no joined strip', async () => {
    await renderPage(page, { path: '/vault' });
    const more = await screen.findByRole('button', { name: strings['action.more'] }, { timeout: 10000 });
    const header = more.closest('header') as HTMLElement;
    expect(header, 'More is in the page header').not.toBeNull();
    // No joined strip in the header.
    expect(header.querySelector('[data-button-strip]')).toBeNull();
    const agent = [...header.querySelectorAll('button')].find((b) => /agent/i.test(b.textContent ?? b.getAttribute('aria-label') ?? ''));
    expect(agent, 'the kit\'s "Use with your agent" is in the header').toBeDefined();
    expect(agent).not.toBe(more);
    // New entry is still the header's primary.
    const create = screen.getByRole('button', { name: strings['action.new'] });
    expect(create.closest('header')).toBe(header);
    expect(create).toHaveAttribute('data-variant', 'primary');
  });
});
