// The Email rail's width while nobody has set one (view.tsx railStart), and an inbox's address on one line (MailboxRail).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { cleanup, screen, userEvent } from '@app/testing';
import type { Mailbox } from './logic';
import { ONE_PANE_MAX_PX } from './onePane';
import { MailboxRail } from './parts/MailboxRail';
import { railGivesWay, railStart } from './view';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const LONG = 'a-very-long-name-for-a-mailbox@orders.ada.example.test';
const box = (address: string, inbox: number): Mailbox => ({
  id: 'mb-1', address, displayName: null, signature: null, state: 'active', role: 'owner', unread: { inbox, held: 0, spam: 0 },
  storageUsed: 0, storageMax: 0, plus: false, createdAt: null, isDefault: false,
});

describe('the rail nobody has set a width for', () => {
  it('is roomy, except where it would take the place of an open email', () => {
    // The page's width in a window of 1800, 1440, 1280 and 1024 px, beside the Hub's own menu.
    expect([1560, 1200, 1040, 968].map(railStart)).toEqual([264, 264, 264, 264]);
    expect(railStart(ONE_PANE_MAX_PX + 1 + 230)).toBe(230);
    expect(railStart(ONE_PANE_MAX_PX)).toBe(200);
    expect(railStart(undefined)).toBe(200);
  });
  it('never makes an open email push it out where the narrowest rail would stay', () => {
    for (let layoutW = 760; layoutW <= 1700; layoutW += 1) {
      const open = { emailOpen: true, narrow: false, layoutW };
      expect([layoutW, railGivesWay({ ...open, railW: railStart(layoutW) })]).toEqual([layoutW, railGivesWay({ ...open, railW: 200 })]);
    }
  });
});

describe('an inbox of the rail', () => {
  const measured = (words: number) => {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(words);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(150);
  };
  it('a cut address shows whole on keyboard focus and stays the name of its link', async () => {
    measured(400);
    render(<MailboxRail mailboxes={[box(LONG, 3)]} open={undefined} />);
    await userEvent.tab();
    const link = screen.getByRole('link');
    expect(link).toHaveFocus();
    expect(link.getAttribute('aria-label')).toContain(LONG);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(LONG);
  });
  it('an address that fits has no tooltip', async () => {
    measured(150);
    render(<MailboxRail mailboxes={[box('ada@hoody.email', 0)]} open={undefined} />);
    await userEvent.tab();
    expect(screen.getByRole('link', { name: 'ada@hoody.email' })).toHaveFocus();
    await new Promise((r) => setTimeout(r, 600));
    expect(screen.queryByRole('tooltip')).toBeNull();
  });
});
