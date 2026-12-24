// Email under a theme's xs footprint: the compact form, from the same summary read. The unread count, then one
// action: the account problem's fix when there is one, else Write an email where it can be sent (never New throwaway
// address, never the sends stat). s, or no footprint: the full card.
import { describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen } from '@app/testing';
import { answers, reply } from '@core';
import type { CardFootprint } from '@kit';
import { mailSummaryRoute } from './data';
import page from './page';
import strings from './strings.en.json';

const fx = vi.hoisted(() => ({ fp: undefined as CardFootprint | undefined }));
vi.mock('@kit', async (orig) => {
  const kit = await orig<Record<string, unknown>>();
  return { ...kit, useCardFootprint: () => fx.fp };
});

const WAIT = { timeout: 8000 };
const widget = { ...page, load: () => import('./widget') };
const summary = (o: Record<string, unknown> = {}) =>
  reply(mailSummaryRoute, () => answers.ok({ data: {
    mailboxes: [{ id: '7b0000000000000000000001', address: 'ada@hoody.email', unread: { inbox: 3, held: 0, spam: 0 } }],
    unread_total: 3, sending_state: 'ok', forwarding_paused: false, domains_failing: 0, poll_seconds: 60, sends_today: 12, sends_max: 100, ...o,
  } }));

describe('Email: the compact switch', () => {
  it('xs and s: the unread count and Write an email; no sends stat, no New throwaway address', async () => {
    for (const fp of ['xs', 's'] as const) {
      fx.fp = fp;
      await renderPage(widget, { rules: [summary()] });
      await screen.findByRole('link', { name: strings['widget.compose'] }, WAIT);
      expect(screen.getByText(strings['widget.unread'], { exact: false })).toBeTruthy();
      expect(screen.queryByText(strings['widget.sends'])).toBeNull();
      expect(screen.queryByRole('link', { name: strings['widget.throwaway'] })).toBeNull();
      cleanup();
    }
  });

  it('xs with an account problem: its fix takes the action place (no Write an email)', async () => {
    fx.fp = 'xs';
    await renderPage(widget, { rules: [summary({ domains_failing: 1 })] });
    await screen.findByRole('link', { name: strings['widget.domainFailing'] }, WAIT);
    expect(screen.queryByRole('link', { name: strings['widget.compose'] })).toBeNull();
    cleanup();
  });

  it('m, and no footprint: the full card (sends stat and both actions)', async () => {
    for (const fp of ['m', undefined] as const) {
      fx.fp = fp;
      await renderPage(widget, { rules: [summary()] });
      await screen.findByRole('link', { name: strings['widget.throwaway'] }, WAIT);
      expect(screen.getByRole('link', { name: strings['widget.compose'] })).toBeTruthy();
      expect(screen.getByText(strings['widget.sends'])).toBeTruthy();
      cleanup();
    }
  });
});
