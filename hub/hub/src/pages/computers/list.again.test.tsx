// All computers after a read that failed: the page says so once and stands still, and Try again reads the list and shows it. The
// same for a server error and for an answer that holds no list.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, containersRoute, reply } from '@core';
import kitStrings from '@kit/strings.en.json';
import { computers } from './fixtures';
import { cardOf } from './cards.testing';
import page from './page';

describe('computers: Try again on a list that could not be read', () => {
  it.each(['a server error', 'an answer without a list'])('%s: no read goes out by itself, one press shows the computers', async (kind) => {
    let good = false, reads = 0;
    const list = reply(containersRoute, () => {
      reads += 1;
      if (good) return answers.ok({ data: { computers, pagination: { page: 1, limit: 100, total: computers.length, totalPages: 1 } } });
      return kind === 'a server error' ? answers.refused(500, 'INTERNAL_ERROR') : answers.ok({ data: {} });
    }, { when: (r) => r.query.include_expired !== 'true' });
    await renderPage(page, { path: '/computers', rules: [list] });
    const again = await screen.findByRole('button', { name: kitStrings['action.retry'] }, { timeout: 20_000 });
    const before = reads;
    await new Promise((r) => { setTimeout(r, 1000); });
    expect(reads).toBe(before);
    good = true;
    await userEvent.click(again);
    await waitFor(() => expect(reads).toBeGreaterThan(before));
    expect(await cardOf('atlas')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: kitStrings['action.retry'] })).toBeNull();
  }, 60_000);
});
