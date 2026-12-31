// A notice that needs the person, in the bar's windows: its row carries "Mark read", which is the Notifications page's own part. The
// parts taken from other pages by name are really there: a missing one took the whole Hub down as the window opened.
import { bootFixtureCore } from '@core';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { doneAckSends, INCIDENT, resetFixtureServer } from '../../../pages/notifications/fixtures';
import page from '../../../pages/notifications/page';
import words from '../../../pages/notifications/strings.en.json';
import { NowLists } from './Lists';
import type { Need } from './useNow';

const T = { timeout: 10000 };
const row: Need = { kind: 'notice', key: 'notice:x', notice: INCIDENT, sign: 'server', name: 'A notice for you', note: 'Its first sentence.', href: '/notifications' };
const open = () => renderPage({ ...page, load: () => Promise.resolve({ default: () => <NowLists needs={[row]} works={undefined} close={() => {}} /> }) } as never, { state: 'incident' });

beforeEach(() => {
  bootFixtureCore();
  resetFixtureServer();
});

describe('a notice under "Needs you"', () => {
  it('its row stands with Mark read, and one press marks exactly this one', async () => {
    await open();
    expect(await screen.findByText('A notice for you', undefined, T)).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(`^${words.read}`) }, T));
    await waitFor(() => expect(doneAckSends()).toEqual([INCIDENT]), T);
    expect(screen.getByText('A notice for you')).toBeInTheDocument();
  });

  it('every part the lists take from another page is there under the name they ask for', async () => {
    vi.resetModules();
    const parts = await Promise.all([import('../../../pages/notifications/bell'), import('../../../pages/bots/parts/BotAsk'), import('../../../pages/bots/parts/StopHere')]);
    expect(parts.map((p, i) => typeof (p as Record<string, unknown>)[['ReadNotice', 'BotAsk', 'StopHere'][i]!])).toEqual(['function', 'function', 'function']);
  });
});
