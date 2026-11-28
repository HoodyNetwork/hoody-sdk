// Vitest: a draft a Stop tracking released (its drawer left while storage confirmed) goes to the next plain New ticket.
// A New ticket opened with text of its own (another page's prefill) keeps that text and leaves the draft untaken; the
// next plain one then takes it.
import { act, renderPage, screen } from '@app/testing';
import { resetAttempts } from '@core/attempts';
import { resetChanges } from '@core/changes';
import { ATTEMPT_PREFIX, readChanges, writeChanges } from '@core/change-store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import { putPrefill, resetPrefillForTests, type Prefill } from './links';
import page from './page';
import strings from './strings.en.json';

const kept = vi.hoisted(() => ({ draft: undefined as { category?: string; subject?: string; body: string } | undefined, takes: 0 }));
vi.mock('./data', async (orig) => {
  const data = await orig<typeof Data>();
  return {
    ...data,
    useReleasedDraft: () => ({
      draft: kept.draft,
      take: () => {
        const d = kept.draft;
        if (d) kept.takes++;
        kept.draft = undefined;
        return d;
      },
    }),
  };
});

const SLOW = { timeout: 15000 };
const OLD = { category: 'billing', subject: 'Old subject', body: 'Old text the person wrote' };

beforeEach(() => {
  const rows = readChanges();
  if (rows) writeChanges(rows.filter((r) => !r.id.startsWith(ATTEMPT_PREFIX)));
  resetAttempts();
  resetChanges();
  resetPrefillForTests();
  kept.draft = { ...OLD };
  kept.takes = 0;
});

async function openWith(prefill: Prefill | null) {
  const r = await renderPage(page, { path: '/support' });
  if (prefill) putPrefill(prefill);
  await act(async () => {
    await r.router.navigate({ href: '/support?new=1' } as never);
  });
  return (await screen.findByRole('textbox', { name: strings['new.subject'] }, SLOW)) as HTMLInputElement;
}
const message = () => screen.getByRole('textbox', { name: strings['new.message'] }) as HTMLTextAreaElement;

describe('New ticket and a released draft', () => {
  it('a drawer opened with its own prefill keeps it and leaves the draft untaken', { timeout: 60000 }, async () => {
    const subject = await openWith({ category: 'computers', subject: 'About my computer', body: 'Prefilled words' });
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(subject.value).toBe('About my computer');
    expect(message().value).toBe('Prefilled words');
    expect(kept.takes).toBe(0);
  });

  it('a plain New ticket takes the released draft as its own text', { timeout: 60000 }, async () => {
    const subject = await openWith(null);
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(subject.value).toBe(OLD.subject);
    expect(message().value).toBe(OLD.body);
    expect(kept.takes).toBe(1);
  });
});
