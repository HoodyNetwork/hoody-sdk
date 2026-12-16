// Usage: when the usage read failed while the mailboxes are on hand, the page shows one failed state with
// one Try again, never one per card (five counts, Plan rules and Plan features). The failed read is set on the shared
// context here: in the fixture core a failed read with no data is read again by every new reader, so the page would
// show its loading state instead (view.tsx).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, waitFor } from '@app/testing';
import type * as Common from './parts/common';
import page from './page';
import strings from './strings.en.json';

const h = vi.hoisted(() => ({ failed: false }));
vi.mock('./parts/common', async (orig) => {
  const m = await orig<typeof Common>();
  return {
    ...m,
    useMailCtx: () => {
      const ctx = m.useMailCtx();
      return h.failed ? { ...ctx, usage: undefined, usageError: Object.assign(new Error('usage'), { status: 500, code: 'SERVER_ERROR' }), loading: ctx.loading && ctx.mailboxes === undefined } : ctx;
    },
  };
});

afterEach(() => {
  h.failed = false;
  cleanup();
});

describe('usage read failed', () => {
  it('one failed state for the page, with one Try again', async () => {
    h.failed = true;
    await renderPage(page, { path: '/mail/usage' });
    await waitFor(() => expect(screen.getAllByRole('button', { name: /try again/i }).length).toBeGreaterThan(0), { timeout: 8000 });
    expect(screen.getAllByRole('button', { name: /try again/i })).toHaveLength(1);
    expect(screen.queryByText(strings['usage.card.sending'])).toBeNull();
  });
});
