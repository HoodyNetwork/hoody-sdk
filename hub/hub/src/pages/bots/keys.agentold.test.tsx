// Vitest: a key that can only chat on a computer whose agent does not take such keys yet is refused there. The key list says so
// beside the keys; not while the agent takes them, not while that is not known, and not when every key has full access.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen } from '@app/testing';
import type * as Data from './data';
import page from './page';
import strings from './strings.en.json';
import words from './parts/link/Access.strings.en.json';

const W = vi.hoisted(() => ({ cap: undefined as boolean | null | undefined }));
vi.mock('./data', async (orig) => ({ ...(await orig<typeof Data>()), useKeyAccessCap: () => W.cap }));

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const said = async (state: string, cap: boolean | null | undefined): Promise<boolean> => {
  W.cap = cap;
  await renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=link` });
  await screen.findByText(strings['keys.new']);
  await screen.findAllByText('website widget');
  const there = screen.queryByText(words['chat.agentOld'], { exact: false }) !== null;
  cleanup();
  return there;
};

describe('a chat-only key on an agent that is too old', () => {
  it('is said beside the keys, and only then', async () => {
    expect(await said('idle', false)).toBe(true);
    expect(await said('idle', true)).toBe(false);
    expect(await said('idle', null)).toBe(false);
    expect(await said('idle', undefined)).toBe(false);
    expect(await said('oldKeys', false)).toBe(false);
  }, 60000);
});
