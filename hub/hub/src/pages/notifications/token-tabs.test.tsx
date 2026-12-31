// Vitest: a shared-access (access key) session on every view of Notifications. Inbox and Notices both
// say where the account's lists are and offer the one way out (the kit NoAccessState's `signOut`); Get notified opens. Core refuses the
// account's lists unsent: no request of the inbox or the notices list ever reaches the server, whichever is opened.
import type { FixtureRule } from '@core';
import { describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { abuseRoutes } from './abuse';
import { routes } from './data';
import page from './page';
import strings from './strings.en.json';
import kitStates from '@kit/states/strings.en.json';

// The shell's Sign out (renderPage draws no shell): the one way out both views offer. The kit's NoAccessState reads it
// from the shell context, so that is where it is given.
const shell = vi.hoisted(() => ({ signOut: vi.fn() }));
vi.mock('@shell/context', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  const real = m.useShellData as () => Record<string, unknown>;
  return { ...m, useShellData: () => ({ ...real(), signOut: shell.signOut }) };
});

const sent: string[] = [];
// Each rule only notes the request and falls through: a request that reached the transport went out.
const spy = (name: string, route: FixtureRule['route']): FixtureRule => ({ route, when: () => { sent.push(name); return false; }, answer: () => ({ status: 500, body: {} }) as never });
const rules = [spy('inbox', routes.list), spy('notices', abuseRoutes.list), spy('notice', abuseRoutes.get)];

describe('Notifications in a shared-access session', () => {
  it('Inbox and Notices each say where the lists are with the way out, and nothing account-only is sent', async () => {
    sent.length = 0;
    const { router } = await renderPage(page, { state: 'access-key', path: '/notifications', rules });
    // The places are in the shell's left menu (renderPage draws no shell).
    const go = (href: string) => act(async () => void (await router.navigate({ href } as never)));
    expect(await screen.findByText(strings['token.title'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: kitStates['recipe.noAccess.signOut'] })).toBeInTheDocument();
    await go('/notifications/notices');
    expect(await screen.findByText(strings['an.noTokenTitle'])).toBeInTheDocument();
    expect(screen.getByText(strings['an.noToken'])).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: kitStates['recipe.noAccess.signOut'] }));
    expect(shell.signOut).toHaveBeenCalledTimes(1);
    await go('/notifications/learn');
    await waitFor(() => expect(screen.queryByText(strings['an.noTokenTitle'])).toBeNull());
    await go('/notifications');
    expect(await screen.findByText(strings['token.title'])).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('the notices list says no number until it has one, never "0"', async () => {
    await renderPage(page, { state: 'many', path: '/notifications/notices', latency: 'slow' });
    expect(await screen.findByRole('heading', { name: strings['h.tab.notices'] }, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.queryByText(strings['an.noneOpen'])).toBeNull();
    expect(screen.queryByText(strings['an.none'])).toBeNull();
    expect(await screen.findByRole('button', { name: /^Resolved, [1-9]\d*$/ }, { timeout: 8000 })).toBeInTheDocument();
  });
});
