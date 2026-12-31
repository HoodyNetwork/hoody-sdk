// Vitest: a server's AI use, by core's lane rule (as Billing). Beside its computers stands one quiet line, the busiest of its
// five allowances; its window holds all five. What was not read is never a 0: a failed read, a server past the read's limit,
// one the answer could not read, and a lane with no reading each say so. The List makes no AI read until a window opens.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { localSetting } from '@core';
import { act, cleanup, render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { aiReads } from './fixtures';
import { ServerAiFoot, ServerAiInside } from './parts/ServerAi';
import page from './page';
import wall from './parts/inside/all/strings.en.json';
import strings from './strings.en.json';

const SLOW = { timeout: 20000 };
const LIMIT = 60_000;
beforeEach(() => {
  aiReads.length = 0;
});
afterEach(() => {
  // The page goes first: one still standing would turn to cards with the choice, and read.
  cleanup();
  localSetting('hub.v3.table.present.computers-wall').set(null);
  localSetting('hub.v3.table.present.machines').set(null);
});

/** A server and its computers. */
const group = (name: string) => screen.findByRole('region', { name }, SLOW);
/** What the lines "AI" on a server's sheet say. */
const aiLines = (at: HTMLElement) => [...at.querySelectorAll('dl > div')].filter((row) => row.querySelector('dt')?.textContent === wall['plate.ai']).map((row) => row.querySelector('dd')?.textContent);
/** The server's window with its AI use unfolded. */
async function openAi(name: string) {
  const [link] = await screen.findAllByRole('link', { name: new RegExp(`(^| )${name}$`) }, SLOW);
  await userEvent.click(link!);
  const d = await screen.findByRole('dialog', { name }, SLOW);
  const toggle = await within(d).findByRole('button', { name: new RegExp(`^${strings['srv.col.ai']}`) }, SLOW);
  await userEvent.click(toggle);
  return d.querySelector('#server-ai') as HTMLElement;
}
const lanes = (ai: HTMLElement) => within(ai).getAllByRole('listitem').map((li) => li.textContent);

describe('computers: AI use of each server', () => {
  it('beside its computers: the busiest allowance alone, in words; nothing where it can\'t be read', async () => {
    await renderPage(page, { path: '/computers/servers' });
    // On its sheet: the line "AI", one for all five, and how much of it is used.
    await waitFor(async () => expect(aiLines(await group('Vivid Hawk'))).toEqual(['90% used']), SLOW);
    // fra-7 is at its limit on Chat.
    expect(aiLines(await group('Bright Lynx'))).toEqual([expect.stringMatching(/^Used up/)]);
    expect(aiLines(await group('Swift Otter'))).toEqual([]);
  }, LIMIT);

  it('in its window: the five lanes in order, percent, not used, off and no reading in words', async () => {
    await renderPage(page, { path: '/computers/servers' });
    const ai = await openAi('Vivid Hawk');
    await waitFor(() => expect(lanes(ai)).toEqual(['Chat40%', 'Titles and quick checks0%', 'Web search90%', 'SpeechNot on this server', 'TranscriptionNo reading']), SLOW);
    // The bar carries the full sentence, drop-back time included.
    const chat = within(ai).getByRole('meter', { name: /^Chat: 40% used · drops back about / });
    expect(chat.getAttribute('aria-valuenow')).toBe('40');
    expect(within(ai).getByRole('meter', { name: 'Web search: 90% used' })).toBeInTheDocument();
  }, LIMIT);

  it.each([
    ['a server the answer could not read', undefined, 'Swift Otter', 'srv.ai.unavailable'],
    ['a failed read', 'serversAiDown', 'Vivid Hawk', 'aiu.loadErr'],
    ['a server past the read\'s limit', 'serversAiCapped', 'Bright Lynx', 'srv.ai.notReadMore'],
    ['a server missing from a complete answer', 'serversKinds', 'Oslo Lab', 'srv.ai.notRead'],
  ] as const)('%s: its window says why, with no bar and no percent', async (_what, state, name, why) => {
    await renderPage(page, { path: '/computers/servers', state });
    const ai = await openAi(name);
    expect(await within(ai).findByText(strings[why], undefined, SLOW)).toBeInTheDocument();
    expect(within(ai).queryByRole('meter')).toBeNull();
    expect(ai.textContent).not.toMatch(/%/);
  }, LIMIT);

  it('the List reads no AI use until a server\'s window opens, and then once', async () => {
    // The page keeps one choice for every order; the servers' cards read at once, so List is chosen by project first.
    const { router } = await renderPage(page, { path: '/computers/projects' });
    // The list has arrived, so the switch pressed is the one that stays.
    await screen.findAllByText('atlas', undefined, SLOW);
    await userEvent.click(await screen.findByRole('radio', { name: 'List' }, SLOW));
    await waitFor(() => expect(localSetting('hub.v3.table.present.computers-wall').get()).toBe('list'), SLOW);
    await act(async () => { await router.navigate({ href: '/computers/servers' } as never); });
    await screen.findAllByRole('link', { name: /(^| )Vivid Hawk$/ }, SLOW);
    await new Promise((r) => setTimeout(r, 300));
    expect(aiReads).toHaveLength(0);
    const ai = await openAi('Vivid Hawk');
    await waitFor(() => expect(lanes(ai)).toHaveLength(5), SLOW);
    expect(aiReads).toHaveLength(1);
  }, LIMIT);

  it.each([undefined, 'serversAiDown'] as const)('reads once per visit: List and back to Cards never reads again (state %s)', async (state) => {
    await renderPage(page, { path: '/computers/servers', state });
    await waitFor(() => expect(aiReads).toHaveLength(1), SLOW);
    for (let i = 0; i < 2; i += 1) {
      await userEvent.click(screen.getByRole('radio', { name: 'List' }));
      await userEvent.click(screen.getByRole('radio', { name: 'Cards' }));
    }
    await new Promise((r) => setTimeout(r, 300));
    expect(aiReads).toHaveLength(1);
  }, LIMIT);
});

describe('computers: a failed reread never keeps showing an older reading', () => {
  it.each([['the row of a terminal', ServerAiFoot], ['the window', ServerAiInside]] as const)('%s: a read that failed after an earlier answer says it failed, with no bar and no percent', (_where, Use) => {
    const old = { byId: { s1: { ok: true, lanes: [{ lane: 'chat' as const, off: false, pct: 0, resets: null }] } }, truncated: false };
    render(<Use id="s1" read={{ data: old, error: { kind: 'forbidden' } }} />);
    expect(screen.getByText(strings['aiu.noAccess'])).toBeInTheDocument();
    expect(screen.queryByRole('meter')).toBeNull();
    expect(screen.queryByText(/%/)).toBeNull();
  });
});
