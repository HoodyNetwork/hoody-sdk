// What a program's port answers, and what its card shows of it: a picture of the page, or "Not a web page" for a port the
// proxy gets no web answer from. The rule reads the answer, never the program's name.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import kit from '@kit/strings.en.json';
import { answers, reply, type FixtureRule } from '@core';
import { routes } from './data';
import { many } from './fixtures';
import page from './page';
import strings from './strings.en.json';
import { duration } from './logic';
import { portAnswerRoute, readPortAnswer } from './run/answer';
import run from './run/strings.en.json';

const edge = (code: string) => ({ 'x-hoody-error-code': code });
const NONE = { status_code: 502, headers: edge('BACKEND_GATEWAY_ERROR'), body: '' };

describe('programs: what a port answers', () => {
  it('any answer of the program is a web page here, an error of its own too', () => {
    expect(readPortAnswer({ status_code: 200, headers: {} })).toBe('web');
    expect(readPortAnswer({ status_code: 404, headers: {} })).toBe('web');
    expect(readPortAnswer({ status_code: 502, headers: { server: 'my gateway' } })).toBe('web');
  });

  it('only the proxy\'s own "no web answer" says that it is none; everything else says nothing', () => {
    expect(readPortAnswer(NONE)).toBe('none');
    for (const [status, code] of [[401, 'AUTH_REQUIRED'], [403, 'ACCESS_DENIED'], [503, 'COMPUTER_STOPPED'], [504, 'BACKEND_TIMEOUT']] as const) expect(readPortAnswer({ status_code: status, headers: edge(code) })).toBe('unknown');
    for (const raw of [null, undefined, 'x', [], {}, { status_code: 0, headers: {} }]) expect(readPortAnswer(raw)).toBe('unknown');
  });
});

/** The card of a program, once the list is there. */
const card = async (name: string) => waitFor(() => {
  const at = screen.getAllByText(name, { selector: 'article bdi' })[0]?.closest('article');
  if (!at) throw new Error(`no card ${name}`);
  return at as HTMLElement;
}, { timeout: 8000 });
const list = (answer: FixtureRule): FixtureRule[] => [reply(routes.overview, answers.ok(many)), answer];

describe('programs: the picture on a card', () => {
  it('Enter toggles the preview and facts independently of the inspector', async () => {
    const { router } = await renderPage(page, { state: 'many', path: '/programs' });
    // Its address comes with a second read; from then on the facts are behind the arrow.
    await waitFor(async () => expect(await card('web')).not.toHaveTextContent(strings.boot));
    const web = await card('web');
    const arrow = within(web).getByRole('button', { name: kit['table.expandRow'] });
    expect(arrow).toHaveAttribute('aria-expanded', 'false');
    const panel = document.getElementById(arrow.getAttribute('aria-controls')!);
    expect(panel).toHaveAttribute('hidden');
    expect(web.querySelector('iframe')).toBeNull();
    expect(web).not.toHaveTextContent(strings.boot);
    arrow.focus();
    await userEvent.keyboard('{Enter}');
    expect(arrow).toHaveAttribute('aria-expanded', 'true');
    expect(panel).toBeVisible();
    expect(panel).toHaveTextContent(strings.boot);
    expect(panel).toHaveTextContent(strings.since.replace('{{d}}', duration(3 * 86400 + 7200)));
    await waitFor(() => expect(panel?.querySelector('iframe')).not.toBeNull());
    await userEvent.keyboard('{Enter}');
    expect(panel).toHaveAttribute('hidden');
    expect(web.querySelector('iframe')).toBeNull();
    expect(router.state.location.search).not.toHaveProperty('sel');
  });

  it('a port that gives no web page: no picture, "Not a web page", and its address stays', async () => {
    const asked: string[] = [];
    await renderPage(page, { rules: list(reply(portAnswerRoute, (req) => { asked.push(`${req.query.method} ${req.query.url}`); return answers.ok(/-3000\.|\/my-app-web\./.test(req.query.url ?? '') ? NONE : { status_code: 200, headers: {}, body: '' }); })) });
    const web = await card('web');
    await userEvent.click(within(web).getByRole('button', { name: kit['table.expandRow'] }));
    await waitFor(() => expect(web).toHaveTextContent(run['live.plain']));
    expect(web.querySelector('iframe')).toBeNull();
    expect(within(web).getByRole('link', { name: run['addr.open'].replace('{{name}}', 'web') })).toBeInTheDocument();
    // The head only, of the site only: nothing of a path or a key goes along.
    expect(asked.length).toBeGreaterThan(0);
    for (const x of asked) expect(x).toMatch(/^HEAD https:\/\/[^/]+\/$/);
    const api = await card('api');
    await userEvent.click(within(api).getByRole('button', { name: kit['table.expandRow'] }));
    await waitFor(() => expect(api.querySelector('iframe')).not.toBeNull());
    expect(api).not.toHaveTextContent(run['live.plain']);
  });

  it('a check that could not be made leaves the picture as it is', async () => {
    await renderPage(page, { rules: list(reply(portAnswerRoute, answers.refused(500, 'INTERNAL'))) });
    const web = await card('web');
    await userEvent.click(within(web).getByRole('button', { name: kit['table.expandRow'] }));
    await waitFor(() => expect(web.querySelector('iframe')).not.toBeNull());
    expect(web).not.toHaveTextContent(run['live.plain']);
  });

  it('a program without an address has the same card with its presses, without the address line and the picture', async () => {
    await renderPage(page);
    const backup = await card('backup');
    expect(within(backup).getAllByRole('link')).toEqual([within(backup).getByRole('link', { name: 'Logs of backup' })]);
    expect(within(backup).queryByRole('button', { name: kit['table.expandRow'] })).toBeNull();
    expect(backup.querySelector('iframe')).toBeNull();
    expect(backup).not.toHaveTextContent(run['who.to']);
    expect(within(backup).getByRole('button', { name: 'Start backup' })).toBeInTheDocument();
    expect(within(backup).getByRole('button', { name: 'Row actions' })).toBeInTheDocument();
  });

  it('one row leads to the Apps page: what was opened, and all apps', async () => {
    await renderPage(page);
    await card('web');
    expect(screen.getByRole('link', { name: run['store.opened'] })).toHaveAttribute('href', expect.stringMatching(/\/apps\?app=opened$/));
    expect(screen.getByRole('link', { name: run['store.all'] })).toHaveAttribute('href', expect.stringMatching(/\/apps$/));
  });
});
