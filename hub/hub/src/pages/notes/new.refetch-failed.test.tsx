// Vitest: an empty notes list whose computers refetch failed. The list draws its error in the empty card's place, so the
// empty card's New note is gone; the header keeps New note (live, the accent), and it opens the New note form.
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import page from './page';
import strings from './strings.en.json';

// A refetch that failed: the computers read keeps its last answer (`data`) and carries the error.
vi.mock('./data', async (orig) => {
  const m = await orig<typeof Data>();
  return {
    ...m,
    useComputers: () => {
      const q = m.useComputers();
      return q.data ? { ...q, isError: true, error: { kind: 'server', status: 503 } } : q;
    },
  };
});

describe('notes: empty list, computers refetch failed', () => {
  it('the header keeps New note where the empty card would have offered it', async () => {
    await renderPage(page, { state: 'emptyRunning' });
    await waitFor(() => expect(document.querySelector('[data-hub-state="failed"], [role="alert"]')).not.toBeNull(), { timeout: 8000 });
    expect(screen.queryByText(strings['empty.noneTitle']), 'the empty card is not drawn').toBeNull();
    const news = await screen.findAllByRole('button', { name: strings['action.new'] }, { timeout: 8000 });
    expect(news, 'one New note, in the header').toHaveLength(1);
    expect(news[0]).toHaveAttribute('data-variant', 'primary');
    expect(news[0]).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(news[0]!);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });
});
