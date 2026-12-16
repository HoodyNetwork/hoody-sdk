// Vitest: outside the browser (the terminal Hub) a file can't be saved, so Export says how to get the zone instead of
// failing quietly.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, isOff, renderPage, screen } from '@app/testing';
import type * as Core from '@core';
import { resetFixtureServer } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const env = vi.hoisted(() => ({ browser: true }));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return { ...core, hostEnv: () => ({ ...core.hostEnv(), browserPage: env.browser }) };
});

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

describe('Export where no file can be saved', () => {
  it('in the browser, Export is on', async () => {
    env.browser = true;
    await renderPage(page, { path: '/domains/ada.dev?tab=dns' });
    await screen.findByText('_dmarc');
    expect(isOff(screen.getAllByRole('button', { name: strings['dns.export'] })[0]!)).toBe(false);
  });

  it('outside it, Export is off and names the command that saves the zone', async () => {
    env.browser = false;
    await renderPage(page, { path: '/domains/ada.dev?tab=dns' });
    await screen.findByText('_dmarc');
    const exp = screen.getAllByRole('button', { name: strings['dns.export'] })[0]!;
    expect(isOff(exp)).toBe(true);
    expect(document.body.textContent ?? '').toContain('hoody domains dns export ada.dev');
  });
});
