// Vitest: the Bots page with data shaped as the real answers are. The account's list of realms has no row for Global, a shared file
// carries no small picture of its own, and a Bot that waited can stop waiting while the start page is open.
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import page from './page';
import type { Work, WorkItem } from './start/useWork';
import strings from './strings.en.json';

const h = vi.hoisted(() => ({ work: null as unknown }));
vi.mock('./start/useWork', () => ({ useWork: () => h.work }));
vi.mock('./start/Answer', () => ({ Answer: ({ item }: { item: { name: string } }) => <button type="button">answer {item.name}</button> }));
vi.mock('./start/Field', () => ({ StartHead: () => null }));

beforeAll(async () => { await import('./view'); }, 90000);
afterEach(() => vi.restoreAllMocks());

describe('a Global Bot', () => {
  const RELAY = 'c-cinder~global~relay';
  it('has its realm in its details, by its name', async () => {
    await renderPage(page, { path: `/bots?sel=${encodeURIComponent(RELAY)}` });
    // The name opens the menu; what the Bot is stands behind the line with its job.
    await userEvent.click(await screen.findByRole('button', { name: /^About Relay/ }));
    const link = await screen.findByRole('link', { name: strings['realm.global'] });
    expect(link.getAttribute('href')).toContain('realm=global');
  }, 60000);
});

describe('a picture the Bot shared', () => {
  it('opens from beside the conversation', async () => {
    const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
    await renderPage(page, { state: 'shared', path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
    const side = within(await screen.findByRole('complementary', { name: strings['place.beside'] }));
    const link = await side.findByRole('link', { name: /signup-numbers\.png/ });
    expect(decodeURIComponent(link.getAttribute('href') ?? '')).toContain('win=bot-picture-made:');
  }, 60000);
});

describe('the start page', () => {
  const item = (id: string, status: string): WorkItem => ({ id, stage: 'waits', name: id, line: '', computer: '', at: 0, href: '/bots', bot: { key: id, name: id, status, chatsWaiting: 0 } as unknown as WorkItem['bot'] } as WorkItem);
  const work = (waits: WorkItem[]): Work => ({ waits, runs: [], done: [], bots: [], computerName: () => '', reading: false, unsure: false, shut: [], today: true, targetOf: () => undefined, readers: null } as unknown as Work);

  it('goes on to the next one when a paused Bot runs again, without a change during another part\'s drawing', async () => {
    cleanup();
    const { Start } = await import('./start/Start');
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    h.work = work([item('one', 'paused'), item('two', 'paused')]);
    const { rerender } = render(<Start />);
    await userEvent.click(screen.getByRole('button', { name: 'answer one' }));
    h.work = work([item('two', 'paused')]);
    rerender(<Start />);
    expect(screen.getByRole('button', { name: 'answer two' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'answer one' })).toBeNull();
    expect(error.mock.calls.map((c) => String(c[0])).filter((x) => x.includes('while rendering a different component'))).toEqual([]);
  });

  it('says a result in its own direction, whatever the page reads', async () => {
    cleanup();
    const { Start } = await import('./start/Start');
    const done = { ...item('three', 'idle'), stage: 'done', line: 'The tests pass now.' } as unknown as WorkItem;
    h.work = { ...work([]), done: [done] };
    render(<Start />);
    expect(screen.getByText('The tests pass now.').tagName).toBe('BDI');
  });

  it('a chat that is on two computers (one is a copy of the other) is answered on the one of its line', async () => {
    cleanup();
    const { AnswerHere } = await import('./start/OnSpot');
    const chat = (computer: string) => ({ ...item(computer, ''), bot: undefined, chat: { computer, realm: 'r', sid: 's' } }) as unknown as WorkItem;
    h.work = work([chat('c1'), chat('c2')]);
    render(<AnswerHere who="r/s" on="c2" />);
    expect(screen.getByRole('button', { name: 'answer c2' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'answer c1' })).toBeNull();
  });

  it('keeps an answered question until the person goes on', async () => {
    cleanup();
    const { Start } = await import('./start/Start');
    h.work = work([item('one', 'waiting'), item('two', 'waiting')]);
    const { rerender } = render(<Start />);
    await userEvent.click(screen.getByRole('button', { name: 'answer one' }));
    h.work = work([item('two', 'waiting')]);
    rerender(<Start />);
    expect(screen.getByRole('button', { name: 'answer one' })).toBeInTheDocument();
  });
});
