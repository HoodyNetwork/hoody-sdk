// Reading email answers 503 MAIL_UNAVAILABLE while the email service is down, which has lasted hours: the list says that
// Email isn't available and to try later, as a refused action does, never "The server had a problem. Try again in a moment."
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor } from '@app/testing';
import { answers, errorInfo, reply } from '@core';
import { errorWords } from '@kit/states/errorWords';
import kitStates from '@kit/states/strings.en.json';
import { makeT } from '@kit';
import page from './page';
import { refusalText } from './parts/common';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const SAID = kitStates['err.mailUnavailable'];
afterEach(cleanup);

describe('Email is not available', () => {
  it('the map from codes to words has its own sentence, the one of a refused action, and promises no moment', () => {
    const info = errorInfo({ status: 503, code: 'MAIL_UNAVAILABLE' }, { page: 'mail', now: new Date('2026-12-24T12:00:00Z') });
    expect(errorWords(info).key).toBe('err.mailUnavailable');
    expect(refusalText(makeT(strings), 'MAIL_UNAVAILABLE')).toBe(SAID);
    expect(SAID).not.toMatch(/moment|shortly|briefly/i);
  });

  it.each(['/mail', '/mail?group=0'])('%s: the list says so, with Try again', { timeout: 40_000 }, async (path) => {
    const down = [routes.threads, routes.messages].map((r) => reply(r, () => answers.refused(503, 'MAIL_UNAVAILABLE')));
    await renderPage(page, { path, rules: down });
    await waitFor(() => expect(document.body.textContent).toContain(SAID), WAIT);
    expect(document.body.textContent).not.toContain(kitStates['err.server']);
    expect(screen.getAllByRole('button', { name: /Try again/ }).length).toBeGreaterThan(0);
  });
});
