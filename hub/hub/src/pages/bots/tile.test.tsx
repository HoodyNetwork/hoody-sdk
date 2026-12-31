// Vitest: a Bot in another page's tile (the bots page's tile view). The tile shows one Bot by its row
// key: name and status, a line saying what waits while a gate waits (never decided here: Open in Bots, where its card
// decides), and the Activity log. Hiding task
// updates is the tile's own state and never touches the host page's address. A key that names no Bot says it is gone.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { realmLabel } from '@core';
import type * as Data from './data';
import page from './page';
import strings from './strings.en.json';
import BotTile from './tile';
import K from '@kit/agent/Conversation.strings.en.json';

// Scout carries Chief's very gate (same id and generation) and Chief's log when `twin` is on: the case where only the
// Bot key tells the two apart.
const twin = vi.hoisted(() => ({ on: false, refreshFails: false }));
vi.mock('./data', async (orig) => {
  const d = await orig<typeof Data>();
  const twinned = <Q extends { bot?: Data.BotView }>(q: Q, key: string | undefined): Q => {
    const chief = d.useBotView('c-atlas~a1b2c3d4e5f60718293a4b5c~chief');
    // A refresh that failed while the earlier answer is kept (as the query cache keeps it).
    if (twin.refreshFails && q.bot) return { ...q, isError: true, error: { kind: 'server' } };
    if (!twin.on || key !== 'c-cinder~a1b2c3d4e5f60718293a4b5c~scout' || !q.bot || !chief.bot) return q;
    return { ...q, bot: { ...q.bot, gate: chief.bot.gate } };
  };
  return {
    ...d,
    useBotView: (key: string | undefined) => twinned(d.useBotView(key), key),
    useTileBotView: (key: string) => twinned(d.useTileBotView(key), key),
    useLog: (key: string | undefined) => {
      const q = d.useLog(key);
      const chief = d.useLog('c-atlas~a1b2c3d4e5f60718293a4b5c~chief');
      return twin.on && key === 'c-cinder~a1b2c3d4e5f60718293a4b5c~scout' ? chief : q;
    },
  };
});

afterEach(() => {
  twin.on = false;
  twin.refreshFails = false;
});

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const SCOUT = 'c-cinder~a1b2c3d4e5f60718293a4b5c~scout';
// Chief's realm, and a realm of the world that is not it (Acme client).
const R_CHIEF = 'a1b2c3d4e5f60718293a4b5c';
const OTHER_REALM = 'f2f2f2f2f2f2f2f2f2f2f2f2';
// The tile inside a host page at /bots?host=board (the host's own address must stay as it is), in the realm in view
// `realm` (default: the world's Personal).
const inTile = (target: string, state?: string, realm?: string) =>
  renderPage({ ...page, load: async () => ({ default: () => <BotTile target={target} /> }) }, { state, path: '/bots?host=board', ...(realm !== undefined ? { realm } : {}) });
// The same tile, retargeted by its host (a Board tile whose Bot is changed in place).
function Retarget() {
  const [target, setTarget] = useState(CHIEF);
  return (
    <>
      <button type="button" onClick={() => setTarget(SCOUT)}>
        to Scout
      </button>
      <BotTile target={target} />
    </>
  );
}
const retargeted = (state: string, realm?: string) => renderPage({ ...page, load: async () => ({ default: Retarget }) }, { state, path: '/bots?host=board', ...(realm !== undefined ? { realm } : {}) });

// The tile's CSS, read as written (the geometry needs a browser; the rule that makes the log's box its scroller is pinned).
const tileCss = readFileSync(path.join(__dirname, 'tile.module.css'), 'utf8');
const tileRule = (sel: string) => tileCss.match(new RegExp(`(^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`))?.[2] ?? '';

// The line drawn in place of the card while a gate waits (tile.tsx WaitingLine: a kit Band in the data-gate-wrap the Board
// measures), and its words.
const waitingLine = async () => (await screen.findByText((_, el) => el?.tagName === 'SPAN' && el.getAttribute('dir') === 'auto' && !!el.closest('[data-gate-wrap]') && !!el.textContent, {}, { timeout: 8000 })).closest('[data-gate-wrap]') as HTMLElement;
const wordsOf = (line: HTMLElement) => line.querySelector('span[dir="auto"]')?.textContent ?? '';

describe('a long thread never scrolls the tile past its header and waiting line', () => {
  it('the log follows its end in its own scroll box, after the header and the waiting line, which stay outside it', async () => {
    await inTile(CHIEF, 'waitingApprove', 'all');
    const card = await waitingLine();
    const log = await screen.findByRole('list', { name: strings['activity.title'] }, { timeout: 8000 });
    const box = log.closest('[data-tile-log]') as HTMLElement;
    expect(box).not.toBeNull();
    const tile = box.closest('[data-bot-tile]') as HTMLElement;
    expect(box.parentElement).toBe(tile);
    expect(box.contains(card)).toBe(false);
    expect(box.contains(screen.getByRole('button', { name: strings['tile.open'] }))).toBe(false);
    expect(card.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("the box is the log's scroller: it takes the height left, scrolls, and keeps a few rows in a short tile", () => {
    const r = tileRule('.tileLog');
    expect(r).toMatch(/overflow: auto;/);
    expect(r).toMatch(/flex: 1 1 0;/);
    expect(r).toMatch(/min-block-size: 8rem;/);
  });

  it('the tile fills the height its host gives it: its root is a full-height column and the tile takes it', async () => {
    await inTile(CHIEF, 'waitingApprove');
    const tile = (await screen.findByRole('list', { name: strings['activity.title'] }, { timeout: 8000 })).closest('[data-bot-tile]') as HTMLElement;
    expect(tile.parentElement?.hasAttribute('data-bot-tile-root')).toBe(true);
    expect(tile.parentElement).toHaveClass('root');
    const root = tileRule('.root');
    expect(root).toMatch(/display: flex;/);
    expect(root).toMatch(/flex-direction: column;/);
    expect(root).toMatch(/block-size: 100%;/);
    const t = tileRule('.tile');
    expect(t).toMatch(/flex: 1 1 auto;/);
    expect(t).toMatch(/min-block-size: 0;/);
  });
});

describe('the bots tile view', () => {
  it('the manifest offers the tile view "bot" with a translated title', () => {
    expect(page.tileViews?.map((v) => [v.id, v.title])).toEqual([['bot', 'tile.title']]);
    expect(strings['tile.title']).toBe('Bot');
  });

  // Nothing is decided in the tile: no decision control is drawn, so none can send (the Bots page's card decides).
  const noDecision = () => {
    expect(screen.queryByRole('region', { name: K['agent.needsApproval'] })).toBeNull();
    expect(screen.queryByRole('button', { name: new RegExp(`^${K['agent.allowOnce']}`) })).toBeNull();
    expect(screen.queryByRole('button', { name: new RegExp(`^${K['agent.deny']}`) })).toBeNull();
  };

  it('a Bot waiting for an approval says what waits and on which computer, with one Open in Bots: no card, nothing decided here', async () => {
    await inTile(CHIEF, 'waitingApprove', 'all');
    const line = await waitingLine();
    expect(line.textContent).toContain('atlas');
    noDecision();
    // One Open in Bots (the line's: the header's gives way while a gate waits).
    expect(screen.getAllByRole('button', { name: strings['tile.open'] })).toHaveLength(1);
    expect(within(line).getByRole('button', { name: strings['tile.open'] })).toBeInTheDocument();
  });

  it('Open in Bots of a waiting Bot lands on that Bot, in the realm in view when it is the Bot\'s (its card decides there)', async () => {
    const { router } = await inTile(CHIEF, 'waitingApprove', R_CHIEF);
    const line = await waitingLine();
    noDecision();
    await userEvent.click(within(line).getByRole('button', { name: strings['tile.open'] }));
    expect(router.state.location.pathname).toBe('/bots');
    expect(router.state.location.search).toMatchObject({ sel: CHIEF });
  });

  it('All realms opens a waiting Bot of any realm', async () => {
    const { router } = await inTile(CHIEF, 'waitingApprove', 'all');
    await userEvent.click(within(await waitingLine()).getByRole('button', { name: strings['tile.open'] }));
    expect(router.state.location.search).toMatchObject({ sel: CHIEF });
  });

  it('a waiting Bot of another realm than the one in view is not opened from here: the line says which realm to switch to', async () => {
    const { router } = await inTile(CHIEF, 'waitingApprove', OTHER_REALM);
    const line = await waitingLine();
    noDecision();
    expect(within(line).queryByRole('button')).toBeNull();
    expect(screen.queryByRole('button', { name: strings['tile.open'] })).toBeNull();
    // The Bot's realm (not the one in view), as the realm switcher names it: Chief's realm is no realm of the fixture
    // world, so its short id.
    const chief = realmLabel(R_CHIEF);
    if (chief.kind !== 'short') throw new Error(`Chief's realm reads as ${chief.kind}, not as its short id`);
    expect(wordsOf(line)).toBe(strings['tile.waitingRealm'].replaceAll('{{realm}}', chief.text));
    expect(wordsOf(line)).not.toContain('Acme client');
    expect(router.state.location.search).toEqual({ host: 'board' });
  });

  it('an idle Bot shows its name, status and Activity, no card, and Open in Bots', async () => {
    await inTile(CHIEF, 'idle');
    expect(await screen.findByRole('heading', { name: strings['activity.title'] }, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: K['agent.needsApproval'] })).toBeNull();
    expect(screen.getByText(strings['status.idle'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['tile.open'] })).toBeInTheDocument();
  });

  it('Open in Bots goes to the Bot on its own page', async () => {
    const { router } = await inTile(CHIEF, 'idle');
    await userEvent.click(await screen.findByRole('button', { name: strings['tile.open'] }));
    expect(router.state.location.search).toMatchObject({ sel: CHIEF });
  });

  it('hiding task updates keeps the host page address as it was', async () => {
    const { router } = await inTile(CHIEF, 'idle');
    const box = await screen.findByRole('button', { name: strings['activity.hideTasks'] }, { timeout: 8000 });
    await userEvent.click(box);
    expect(box).toHaveAttribute('aria-pressed', 'true');
    expect(router.state.location.search).toEqual({ host: 'board' });
  });

  it('a key that names no Bot here says it is gone, with Open Bots', async () => {
    await inTile('c-atlas~a1b2c3d4e5f60718293a4b5c~nobody', 'idle');
    expect(await screen.findByText(strings['bot.gone'], {}, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['tile.openList'] })).toBeInTheDocument();
  });

  it('a malformed key reads nothing and says it is gone', async () => {
    const { queryClient } = await inTile('not-a-key', 'idle');
    expect(await screen.findByText(strings['bot.gone'])).toBeInTheDocument();
    expect(queryClient.getQueryCache().getAll().map((q) => q.queryKey)).toEqual([]);
  });

  it("a waiting line for one Bot is never shown as another's: retargeted, it names the other Bot's computer and opens it", async () => {
    twin.on = true;
    const { router } = await retargeted('waitingApprove', 'all');
    expect((await waitingLine()).textContent).toContain('atlas');
    await userEvent.click(screen.getByRole('button', { name: 'to Scout' }));
    expect(await screen.findByText('Scout')).toBeInTheDocument();
    const line = await waitingLine();
    expect(line.textContent).toContain('cinder');
    await userEvent.click(within(line).getByRole('button', { name: strings['tile.open'] }));
    expect(router.state.location.search).toMatchObject({ sel: SCOUT });
  });

  it('a Bot read that fails after an answer keeps the Bot and says the load failed, with Retry', async () => {
    twin.refreshFails = true;
    await inTile(CHIEF, 'idle');
    expect(await screen.findByText(strings['bot.loadError'], {}, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['tile.open'] })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /retry|try again/i })).toBeInTheDocument();
  });

  it('hiding task updates is kept for one Bot only', async () => {
    twin.on = true;
    await retargeted('idle');
    await userEvent.click(await screen.findByRole('button', { name: strings['activity.hideTasks'] }, { timeout: 8000 }));
    await userEvent.click(screen.getByRole('button', { name: 'to Scout' }));
    expect(await screen.findByText('Scout')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: strings['activity.hideTasks'] }, { timeout: 8000 })).toHaveAttribute('aria-pressed', 'false');
  });
});
