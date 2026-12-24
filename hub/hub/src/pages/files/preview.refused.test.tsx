// Vitest: a text preview the computer refused says it could not be loaded and why, with Try again. It never says the
// computer "didn't send it whole" (it answered, and sent nothing), and a password the computer asks for is never the
// Hub's own sign-in ending. Only the bytes read is made up here: the page's own usePreview reads its rejection.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import type * as Core from '@core';
import readStrings from '@kit/data/GroupNotes.strings.en.json';
import stateStrings from '@kit/states/strings.en.json';
import page from './page';
import strings from './strings.en.json';

const w = vi.hoisted(() => ({ refusal: { kind: 'private', status: 403, code: 'FORBIDDEN' } as { kind: string; status: number; code: string | null } }));
vi.mock('@core', async (importOriginal) => ({
  ...(await importOriginal<typeof Core>()),
  download: () => Promise.reject(w.refusal as unknown as Error),
}));

async function preview(): Promise<HTMLElement> {
  await renderPage(page, { path: `/files?a=atlas.00a1&ap=${encodeURIComponent('/home/ada')}` });
  const pane = await screen.findByRole('region', { name: strings['pane.a'] });
  const row = await within(pane).findByRole('row', { name: /notes\.txt/ });
  await userEvent.click(within(row).getByRole('button', { name: /actions|more/i }));
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['action.preview']}`) }));
  return screen.findByRole('dialog', { name: 'notes.txt' });
}

describe('a preview the computer refused', () => {
  beforeEach(() => { w.refusal = { kind: 'private', status: 403, code: 'FORBIDDEN' }; });

  it.each([
    ['the computer\'s own password (401 AUTH_REQUIRED)', { kind: 'private', status: 401, code: 'AUTH_REQUIRED' }, readStrings['read.password']],
    ['an access rule or the file\'s permissions (403)', { kind: 'private', status: 403, code: 'FORBIDDEN' }, strings['preview.refused']],
  ])('%s: says that, with Try again and the details', async (_what, refusal, words) => {
    w.refusal = refusal;
    const panel = await preview();
    expect(await within(panel).findByText(strings['preview.failed'])).toBeInTheDocument();
    expect(within(panel).getByText(words)).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: /try again/i })).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: stateStrings['err.details'] })).toBeInTheDocument();
    for (const wrong of [stateStrings['err.signedOut'], stateStrings['err.forbidden']]) expect(within(panel).queryByText(wrong)).toBeNull();
    expect(panel).not.toHaveTextContent(/send it whole/i);
  });
});
