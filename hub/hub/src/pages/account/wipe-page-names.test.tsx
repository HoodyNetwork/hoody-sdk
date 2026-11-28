// Vitest: the wipe confirm names the page that sent each held change for every page that sends one under its own id,
// files, tunnels, virtual machines, referrals and realms included; only a change that names no page (or an unknown one)
// is grouped under "other pages".
// eslint-disable-next-line no-restricted-imports -- a router for a part rendered without its page (its FaqLink reads the location), not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterContextProvider } from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { LocalWipeWarning } from '@core';
import strings from './strings.en.json';

const h = vi.hoisted(() => ({ warning: null as LocalWipeWarning | null }));
vi.mock('./data', async (orig) => ({
  ...(await orig<object>()),
  useLocalWipe: () => ({ warning: h.warning, run: () => Promise.resolve({ kind: 'failed' }), reread: () => undefined }),
}));
import { WipeDialog } from './parts/WipeSection';

const router = createRouter({ routeTree: createRootRoute(), history: createMemoryHistory({ initialEntries: ['/account'] }) });
const wrapper = ({ children }: { children: ReactNode }) => <RouterContextProvider router={router}>{children}</RouterContextProvider>;
const hold = (page: string | null, i: number) => ({ ref: { id: `c${i}`, token: `t${i}` }, page }) as unknown as LocalWipeWarning['holds'][number];
const one = (page: string) => strings['w.held_one'].replace('{{count}}', '1').replace('{{page}}', page);

describe('the wipe confirm names the sending page', () => {
  it.each([
    ['files', 'w.page.files'],
    ['tunnels', 'w.page.tunnels'],
    ['vms', 'w.page.vms'],
    ['referrals', 'w.page.referrals'],
    ['realms', 'w.page.realms'],
  ] as const)('a change held by %s is named after it', (page, key) => {
    h.warning = { account: 'u1', holds: [hold(page, 1)], asks: [], payments: 'settled' };
    render(<WipeDialog open onClose={() => undefined} />, { wrapper });
    expect(screen.getByText(one(strings[key]))).toBeInTheDocument();
    expect(screen.queryByText(one(strings['w.page.other']))).toBeNull();
  });

  it('a change that names no page, or one it does not know, is under other pages', () => {
    h.warning = { account: 'u1', holds: [hold(null, 1), hold('nowhere', 2)], asks: [], payments: 'settled' };
    render(<WipeDialog open onClose={() => undefined} />, { wrapper });
    expect(screen.getByText(strings['w.held_other'].replace('{{count}}', '2').replace('{{page}}', strings['w.page.other']))).toBeInTheDocument();
  });
});
