// Vitest: the computer's detail reads whether a newer read shows access rules from the cache only (useAccessSeen). Its
// Overview, with the warning on the place Access shown, holds the access rules and project scope entries but never fetches
// them: no request is sent for the warning.
import { describe, expect, it } from 'vitest';
import { queryClient } from '@core';
import { renderPage, screen } from '@app/testing';
import { computers } from './fixtures';
import { access, handleOf } from './logic';
import page from './page';
import strings from './strings.en.json';

const open = computers.find((c) => access(c).state === 'open');
if (!open) throw new Error('fixture computer without access rules');

describe('computers: the tab warning reads access from the cache only', () => {
  it('the Overview of an open computer holds the access reads but never fetches them', async () => {
    await renderPage(page, { path: `/computers?sel=${handleOf(open)}` });
    const tab = await screen.findByRole('tab', { name: strings['place.access'] }, { timeout: 30000 });
    expect(tab).toHaveAccessibleDescription(strings['tab.permissions.warn']);
    // Long enough for a request started on mount to have been sent and answered by the fixtures.
    await new Promise((r) => setTimeout(r, 1500));
    const held = queryClient.getQueryCache().findAll({ predicate: (q) => q.queryKey.includes('accessRules') || q.queryKey.includes('accessScope') });
    expect(held.length, 'the cache-only reads hold their keys').toBeGreaterThan(0);
    for (const q of held) {
      expect(q.state.dataUpdatedAt, JSON.stringify(q.queryKey)).toBe(0);
      expect(q.state.fetchFailureCount, JSON.stringify(q.queryKey)).toBe(0);
      expect(q.state.fetchStatus, JSON.stringify(q.queryKey)).toBe('idle');
    }
  }, 60000);
});
