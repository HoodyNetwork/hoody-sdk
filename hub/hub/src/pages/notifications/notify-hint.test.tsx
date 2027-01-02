// Vitest: notifications as discovery. The inbox carries the "inbox" hint under its list, and the
// Home widget's empty state carries the "bell" hint. The hint's own rules (one per screen, dismissal, alerts already on,
// a hidden Notifications page) are shell/notify/NotifyHint.test.tsx's: here it is a marker that records its kind.
import { bootFixtureCore } from '@core';
import { renderPage, screen, waitFor } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFixtureServer } from './fixtures';
import { onAPhone } from './inbox.testkit';
import page from './page';
import strings from './strings.en.json';

vi.mock('@kit', async (orig) => {
  const kit = await orig<Record<string, unknown>>();
  return { ...kit, NotifyHint: ({ kind }: { kind: string }) => <i data-testid="notify-hint" data-kind={kind} /> };
});

const hints = () => screen.queryAllByTestId('notify-hint').map((e) => e.getAttribute('data-kind'));

beforeEach(() => {
  bootFixtureCore();
  resetFixtureServer();
});

describe('notification hints', () => {
  it('the inbox omits the duplicate hint while the Where you get notified card is shown, and shows it when cards are hidden', async () => {
    const first = await renderPage(page);
    await screen.findByRole('table', {}, { timeout: 8000 });
    expect(hints()).toEqual([]);
    first.unmount();
    await renderPage(page, { path: '/notifications?sel=4e0000000000000000000000' });
    await screen.findByRole('table', {}, { timeout: 8000 });
    await waitFor(() => expect(hints()).toEqual(['inbox']), { timeout: 8000 });
  });

  it.each(['a wide screen', 'a phone'])('on %s the inbox hint stands once, at the foot: after the rows and outside the box they scroll in', async (at) => {
    const restore = at === 'a phone' ? onAPhone() : () => undefined;
    try {
      await renderPage(page, { state: 'many' });
      await waitFor(() => expect(hints()).toEqual(['inbox']), { timeout: 8000 });
      const foot = screen.getByTestId('notify-hint').parentElement!;
      const rows = screen.getByRole('table');
      expect(foot.contains(rows)).toBe(false);
      expect(foot.previousElementSibling?.contains(rows)).toBe(true);
    } finally {
      restore();
    }
  });

  it('the Home widget, all read, shows the bell hint with its empty line', async () => {
    await renderPage({ ...page, load: () => import('./widget') }, { state: 'caught-up' });
    expect(await screen.findByText(strings['widget.empty'])).toBeInTheDocument();
    expect(hints()).toEqual(['bell']);
  });

  it('the Home widget listing unread notices shows no hint', async () => {
    await renderPage({ ...page, load: () => import('./widget') });
    await screen.findByRole('list', { name: strings.title });
    expect(hints()).toEqual([]);
  });
});
