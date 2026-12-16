// Sharing: Share sits under the Project pick it answers (never at the top of the card, above the
// realm boxes that save on their own), the three levels are explained where they show, and a key that may not read
// projects or their people is told that, never that it can't change them.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, within } from '@app/testing';
import type * as Core from '@core';
import { MB_SHARED } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const h = vi.hoisted(() => ({ noProjects: false }));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return { ...core, useCan: (p: string) => (h.noProjects && (p === 'account' || p.startsWith('projects.')) ? false : core.useCan(p as never)) };
});

const PATH = `/mail/addresses/${MB_SHARED}?section=sharing`;
const WAIT = { timeout: 15000 };

afterEach(() => {
  h.noProjects = false;
  cleanup();
});

describe('sharing: where Share is and what the levels mean', () => {
  it('Share comes right after the Project pick, not before it', async () => {
    await renderPage(page, { path: PATH });
    await screen.findByText(strings['share.otp'], undefined, WAIT);
    const pick = screen.getByRole('button', { name: new RegExp(strings['share.pick']) });
    const share = screen.getByRole('button', { name: strings['share.go'] });
    expect(pick.compareDocumentPosition(share) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('the people list explains See, Work on and Full control', async () => {
    await renderPage(page, { state: 'shared', path: PATH });
    const section = await screen.findByRole('region', { name: strings['share.title'] }, WAIT);
    const pill = await within(section).findByRole('button', { name: strings['share.level.delete'] }, WAIT);
    await userEvent.click(pill);
    expect(await screen.findByText(strings['share.levelsHelp'], undefined, WAIT)).toBeInTheDocument();
  });

  it('a key that may not read projects is told so in read words', async () => {
    h.noProjects = true;
    await renderPage(page, { path: PATH });
    expect(await screen.findByText(strings['tok.projects'], undefined, WAIT)).toBeInTheDocument();
    // The words are about reading: this screen only reads projects and their people.
    expect(strings['tok.projects']).toBe("This key can't see projects or their members.");
  });
});
