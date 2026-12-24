// Vitest: Scripts and New script name a starting computer, and say "opens by itself" only when the shell follows THAT computer.
// Asked about the top bar's computer instead, the page promised what never happens, or hid what does.
import { renderPage, screen, type RenderPageOptions } from '@app/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearDrafts } from './new/draft';
import { mintDraft } from './new/Flow';
import page from './page';

// The computer of the page state `computerStarting` (fixtures.ts).
const NAMED = 'c0a7150000000000000000a1';
const SHOWN = 'c0a7150000000000000000b2';
// The shell's words (shell/strings.en.json, cr.starting).
const OPENS = 'This page opens by itself once it runs.';
const COME_BACK = 'Come back here once it runs.';
const shell = (watched: string): NonNullable<RenderPageOptions['shell']> => ({
  realms: [],
  realmId: 'all',
  computers: [{ id: NAMED, name: 'atlas' }, { id: SHOWN, name: 'borealis' }],
  computerId: SHOWN,
  startsWatched: new Set([watched]),
});
const SLOW = { timeout: 14_000 };

beforeEach(() => { clearDrafts(); mintDraft('aaaaaaaaaa'); });

describe.each([['Scripts', '/scripts'], ['New script', '/scripts/new/aaaaaaaaaa']] as const)('%s, waiting for a starting computer that is not the top bar\'s', (_, path) => {
  it('the shell follows it: the page says it opens by itself', async () => {
    await renderPage(page, { state: 'computerStarting', path, shell: shell(NAMED) });
    expect(await screen.findByText(OPENS, undefined, SLOW)).toBeInTheDocument();
    expect(screen.queryByText(COME_BACK)).toBeNull();
  });

  it('the shell follows only the top bar\'s: the page asks to come back', async () => {
    await renderPage(page, { state: 'computerStarting', path, shell: shell(SHOWN) });
    expect(await screen.findByText(COME_BACK, undefined, SLOW)).toBeInTheDocument();
    expect(screen.queryByText(OPENS)).toBeNull();
  });
});
