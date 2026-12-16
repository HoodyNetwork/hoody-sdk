// The reader offers Show pictures only where the browser draws the email: a page outside the browser (the terminal) never
// shows the button, which would do nothing there.
import { describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen } from '@app/testing';
import type * as Core from '@core';
import { MB_MAIN } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const env = vi.hoisted(() => ({ browser: true }));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return { ...core, hostEnv: () => ({ ...core.hostEnv(), browserPage: env.browser }) };
});
const WAIT = { timeout: 8000 };

describe('Show pictures and where the email is drawn', () => {
  it('offered in the browser', async () => {
    env.browser = true;
    await renderPage(page, { path: `/mail?sel=${MB_MAIN}%2Ft0001` });
    expect(await screen.findByRole('button', { name: strings['images.show'] }, WAIT)).toBeInTheDocument();
    cleanup();
  });

  it('never outside it', async () => {
    env.browser = false;
    await renderPage(page, { path: `/mail?sel=${MB_MAIN}%2Ft0001` });
    await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
    expect(screen.queryByRole('button', { name: strings['images.show'] })).toBeNull();
    cleanup();
  });
});
