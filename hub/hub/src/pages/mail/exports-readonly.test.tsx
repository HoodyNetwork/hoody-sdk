// Vitest: removing (or cancelling) an export needs the manage permission, like every other manage-only action of the
// page: a key that can only read sees the action off, with the words for why; a key that may manage can use it.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen } from '@app/testing';
import type * as Core from '@core';
import { MB_MAIN } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const h = vi.hoisted(() => ({ manage: false }));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return { ...core, useCan: (name: string) => (name === 'mail.manage' ? h.manage : core.useCan(name)) };
});

const WAIT = { timeout: 8000 };
const PATH = `/mail/addresses/${MB_MAIN}?section=data`;
const off = (el: HTMLElement): boolean => el.getAttribute('aria-disabled') === 'true' || (el as HTMLButtonElement).disabled === true;

afterEach(() => cleanup());

describe('removing an export needs the manage permission', () => {
  it('a key that can only read sees Remove off', async () => {
    h.manage = false;
    await renderPage(page, { path: PATH });
    expect(off(await screen.findByRole('button', { name: strings['export.remove'] }, WAIT))).toBe(true);
  });
  it('a key that may manage can remove it', async () => {
    h.manage = true;
    await renderPage(page, { path: PATH });
    expect(off(await screen.findByRole('button', { name: strings['export.remove'] }, WAIT))).toBe(false);
  });
});
