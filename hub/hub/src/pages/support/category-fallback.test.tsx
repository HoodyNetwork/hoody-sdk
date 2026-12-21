// Vitest: the sales category against an older API. A create of `sales` that an older API refuses for its category
// alone (a definite 400 SUPPORT_FIELD_INVALID naming `category`) is sent once more as `servers`, under the same hold and
// the same client_key, with the same subject and body: one ticket, never two. Any other answer of the first send is its
// own: an unknown outcome is never sent again, another field's refusal is said, and a category without a fallback is
// never resent. New ticket offers Sales with its own words.
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import type { FixtureRequest, FixtureRule } from '@core';
import { heldAttempts, resetAttempts } from '@core/attempts';
import { resetChanges } from '@core/changes';
import { ATTEMPT_PREFIX, readChanges, writeChanges } from '@core/change-store';
import { beforeEach, describe, expect, it } from 'vitest';
import { CREATE_LOCK, categoryRefused } from './data';
import fixtures, { requestLog } from './fixtures';
import { putPrefill, resetPrefillForTests } from './links';
import { CATEGORIES, categoryKey } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const creates = () => requestLog.filter((r) => r.route === 'create');
const bodyOf = (r: (typeof requestLog)[number]) => r.body as Record<string, unknown>;
const SUBJECT = 'Quote for 4 GPU servers';
const MESSAGE = 'Four servers with 2x L40S each, Frankfurt, from January.';

beforeEach(() => {
  const kept = readChanges();
  if (kept) writeChanges(kept.filter((r) => !r.id.startsWith(ATTEMPT_PREFIX)));
  resetAttempts();
  resetChanges();
  resetPrefillForTests();
  requestLog.length = 0;
});

/** An API from before the sales category: its create refuses `sales` with `refusal` as data (nothing stored), and
 *  answers every other create as `state` does. Every create is in the request log. */
function olderApi(state: readonly FixtureRule[], refusal: Record<string, unknown> = { field: 'category' }): FixtureRule[] {
  let n = 0;
  return state.map((rule) => {
    const respond = rule.answer;
    if (rule.route !== routes.create || typeof respond !== 'function') return rule;
    return {
      ...rule,
      answer: (req: FixtureRequest) => {
        if ((req.body as { category?: unknown } | null)?.category !== 'sales') return respond({ ...req, n: ++n });
        requestLog.push({ route: 'create', path: req.path, query: { ...req.query }, body: req.body });
        return { status: 400, body: { statusCode: 400, error: 'SUPPORT_FIELD_INVALID', message: 'refused', data: refusal } };
      },
    };
  });
}

async function newTicket(category: string, rules: readonly FixtureRule[] = [], state = 'default') {
  const r = await renderPage(page, { state, path: '/support', rules });
  putPrefill({ category, subject: SUBJECT, body: MESSAGE });
  await act(async () => {
    await r.router.navigate({ href: '/support?new=1' } as never);
  });
  await userEvent.click(await screen.findByRole('button', { name: strings['action.sendTicket'] }, { timeout: 10000 }));
  return r;
}

describe('which refusals let a create fall back', () => {
  const refusal = { status: 400, code: 'SUPPORT_FIELD_INVALID', data: { field: 'category' } };
  it('only an answered 400 SUPPORT_FIELD_INVALID that names the category (the body core hands over, or its data)', () => {
    expect(categoryRefused(refusal)).toBe(true);
    expect(categoryRefused({ ...refusal, kind: 'failed' })).toBe(true);
    expect(categoryRefused({ ...refusal, data: { statusCode: 400, error: 'SUPPORT_FIELD_INVALID', data: { field: 'category' } } })).toBe(true);
    expect(categoryRefused({ ...refusal, data: { statusCode: 400, error: 'SUPPORT_FIELD_INVALID', data: { field: 'body' } } })).toBe(false);
  });
  it('never a pending, late, stale or unsent answer, another field, another code or status, or no data', () => {
    expect(categoryRefused({ ...refusal, kind: 'pending' })).toBe(false);
    expect(categoryRefused({ ...refusal, pending: true })).toBe(false);
    expect(categoryRefused({ ...refusal, kind: 'stale' })).toBe(false);
    expect(categoryRefused({ ...refusal, kind: 'not_sent' })).toBe(false);
    expect(categoryRefused({ ...refusal, notSent: true })).toBe(false);
    expect(categoryRefused({ ...refusal, data: { field: 'body' } })).toBe(false);
    expect(categoryRefused({ ...refusal, data: { field: 'body', rule: 'category' } })).toBe(false);
    expect(categoryRefused({ ...refusal, data: null })).toBe(false);
    expect(categoryRefused({ ...refusal, data: 'category' })).toBe(false);
    expect(categoryRefused({ ...refusal, code: 'SUPPORT_TEXT_INVALID' })).toBe(false);
    expect(categoryRefused({ ...refusal, status: 422 })).toBe(false);
    expect(categoryRefused({ ...refusal, status: 503 })).toBe(false);
    expect(categoryRefused(null)).toBe(false);
    expect(categoryRefused(new Error('network'))).toBe(false);
  });
});

describe('New ticket and the sales category', () => {
  it('offers Sales between Servers and Computers, with its own label and hint', () => {
    expect(CATEGORIES.slice(2, 5)).toEqual(['servers', 'sales', 'computers']);
    expect(strings[categoryKey('sales')]).toBe('Sales');
    expect(strings['categoryHint.sales']).toMatch(/custom server/i);
  });

  it('a current API takes sales: one create, sent as sales', async () => {
    await newTicket('sales');
    await waitFor(() => expect(heldAttempts(CREATE_LOCK)).toHaveLength(0), { timeout: 10000 });
    await screen.findByText(MESSAGE, undefined, { timeout: 10000 });
    expect(creates().map((r) => bodyOf(r).category)).toEqual(['sales']);
  });

  it('an older API: sent again once as servers, same key, subject and body; one ticket opens', async () => {
    const r = await newTicket('sales', olderApi(fixtures.states.default!));
    await screen.findByText(MESSAGE, undefined, { timeout: 10000 });
    await waitFor(() => expect(String((r.router.state.location.search as Record<string, unknown>).sel ?? '')).not.toBe(''), { timeout: 10000 });
    const [first, second, ...more] = creates().map(bodyOf);
    expect(more).toEqual([]);
    expect(first).toEqual({ subject: SUBJECT, category: 'sales', body: MESSAGE, client_key: expect.stringMatching(/^.{8,64}$/) });
    expect(second).toEqual({ ...first, category: 'servers' });
    expect(heldAttempts(CREATE_LOCK)).toHaveLength(0);
    // The list holds the one ticket this send made.
    await act(async () => {
      await r.router.navigate({ href: '/support' } as never);
    });
    await waitFor(() => expect(screen.getAllByText(SUBJECT)).toHaveLength(1), { timeout: 10000 });
  });

  it('an older API whose fallback answer is lost: held, never sent a third time', async () => {
    await newTicket('sales', olderApi(fixtures.states.sendUnknown!));
    await screen.findByText(strings['send.known'], undefined, { timeout: 10000 });
    expect(creates().map((r) => bodyOf(r).category)).toEqual(['sales', 'servers']);
    expect(heldAttempts(CREATE_LOCK)).toHaveLength(1);
  });

  it('an older API whose refusal comes after another tab freed the hold: the fallback is never sent', async () => {
    const freedElsewhere: FixtureRule[] = olderApi(fixtures.states.default!).map((rule) => {
      const respond = rule.answer;
      if (rule.route !== routes.create || typeof respond !== 'function') return rule;
      return {
        ...rule,
        answer: (req: FixtureRequest) => {
          // Another tab's Stop tracking: the hold's stored record goes before this answer arrives.
          if ((req.body as { category?: unknown } | null)?.category === 'sales') {
            writeChanges((readChanges() ?? []).filter((r) => !r.id.startsWith(ATTEMPT_PREFIX)));
          }
          return respond(req);
        },
      };
    });
    await newTicket('sales', freedElsewhere);
    await waitFor(() => expect(creates()).toHaveLength(1), { timeout: 10000 });
    await waitFor(() => expect(screen.getByRole('button', { name: strings['action.sendTicket'] })).toBeInTheDocument(), { timeout: 10000 });
    await new Promise((r) => setTimeout(r, 300));
    expect(creates().map((r) => bodyOf(r).category)).toEqual(['sales']);
    expect(heldAttempts(CREATE_LOCK)).toHaveLength(0);
  });

  it('a lost answer to the sales send itself is never sent again, under any category', async () => {
    await newTicket('sales', [], 'sendUnknown');
    await screen.findByText(strings['send.known'], undefined, { timeout: 10000 });
    expect(creates().map((r) => bodyOf(r).category)).toEqual(['sales']);
    expect(heldAttempts(CREATE_LOCK)).toHaveLength(1);
  });

  it('a 400 SUPPORT_FIELD_INVALID on another field is said, never sent again', async () => {
    await newTicket('sales', olderApi(fixtures.states.default!, { field: 'body' }));
    await waitFor(() => expect(heldAttempts(CREATE_LOCK)).toHaveLength(0), { timeout: 10000 });
    await waitFor(() => expect(creates()).toHaveLength(1), { timeout: 10000 });
    expect(bodyOf(creates()[0]!).category).toBe('sales');
    expect(screen.getByRole('textbox', { name: strings['new.subject'] })).toHaveValue(SUBJECT);
  });

  it('a category without a fallback is never sent again, even when refused for its category', async () => {
    const refuseAll: FixtureRule[] = olderApi(fixtures.states.default!).map((rule) => rule.route !== routes.create ? rule : {
      ...rule,
      answer: (req: FixtureRequest) => {
        requestLog.push({ route: 'create', path: req.path, query: { ...req.query }, body: req.body });
        return { status: 400, body: { statusCode: 400, error: 'SUPPORT_FIELD_INVALID', message: 'refused', data: { field: 'category' } } };
      },
    });
    await newTicket('billing', refuseAll);
    await waitFor(() => expect(heldAttempts(CREATE_LOCK)).toHaveLength(0), { timeout: 10000 });
    await waitFor(() => expect(creates()).toHaveLength(1), { timeout: 10000 });
    expect(bodyOf(creates()[0]!).category).toBe('billing');
  });
});
