// Use your own domain, HTTPS state: the drawer lists each domain pointed at the alias with its state and one plain
// reason, offers Check again only where the API takes one, says what a check's answer meant (started, checked a
// moment ago, waits until a time), never asks twice after a lost answer (the row then only reads the list again), and
// hides the whole list on an API without the route (404).
import { within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { formatDateTime, interpolate } from '@kit';
import { DOMAIN_ROWS, domainServer, resetDomainServer } from './fixtures';
import { resetCheckNotes } from './parts/customDomains';
import { pillOf } from './parts/DomainHttps';
import page from './page';
import strings from './strings.en.json';

async function openDrawer(): Promise<HTMLElement> {
  await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=advanced' });
  await userEvent.click(await screen.findByRole('button', { name: strings['alias.domain'] }, { timeout: 30000 }));
  return screen.findByRole('dialog', { name: interpolate(strings['domaind.title'], { name: 'shop' }) });
}
const rowOf = async (d: HTMLElement, domain: string): Promise<HTMLElement> => {
  const list = await within(d).findByRole('list', { name: strings['domaind.https.list'] }, { timeout: 15000 });
  return within(list).getByText(domain).closest('li') as HTMLElement;
};
const checkName = (domain: string) => interpolate(strings['domaind.https.checkName'], { domain });

describe('computers: HTTPS state of your own domains', () => {
  beforeEach(() => { resetDomainServer(); resetCheckNotes(); });
  afterEach(() => { resetDomainServer(); resetCheckNotes(); });

  it('lists each domain with its state and one plain reason; Check again only where the API takes one', async () => {
    const d = await openDrawer();
    const ready = await rowOf(d, 'app.example.com');
    expect(ready).toHaveTextContent(strings['domaind.https.state.ok']);
    expect(within(ready).queryByRole('button', { name: checkName('app.example.com') })).toBeNull();
    const limit = await rowOf(d, 'shop.example.net');
    expect(limit).toHaveTextContent(interpolate(strings['domaind.https.reason.weekly_limit'], { time: formatDateTime(DOMAIN_ROWS[1]!.retry_at!) }));
    expect(within(limit).queryByRole('button', { name: checkName('shop.example.net') })).toBeNull();
    const setup = await rowOf(d, 'docs.example.org');
    expect(setup).toHaveTextContent(strings['domaind.https.reason.setting_up']);
    expect(within(setup).getByRole('button', { name: checkName('docs.example.org') })).toBeInTheDocument();
    expect(await rowOf(d, 'blog.example.com')).toHaveTextContent(strings['domaind.https.reason.cloudflare_proxy']);
    const cname = await rowOf(d, 'www.example.org');
    expect(cname).toHaveTextContent(strings['domaind.https.reason.cname_not_here']);
    // A reason only the person can fix shows the action pill, whatever the state (cname_not_here arrives as pending).
    expect(cname).toHaveTextContent(strings['domaind.https.state.failed']);
    expect(cname).not.toHaveTextContent(strings['domaind.https.state.pending']);
    expect(await rowOf(d, 'blog.example.com')).toHaveTextContent(strings['domaind.https.state.failed']);
    expect(setup).toHaveTextContent(strings['domaind.https.state.pending']);
    expect(within(cname).queryByRole('button', { name: checkName('www.example.org') })).toBeNull();
    // The steps to connect a domain are still there under it.
    expect(within(d).getByRole('group', { name: strings['domaind.steps'] })).toBeInTheDocument();
    // The route card points at the status above instead of saying nothing can be checked.
    const route = within(d).getByRole('group', { name: strings['domaind.routeLabel'] });
    expect(route).toHaveTextContent(strings['domaind.blind']);
    expect(strings['domaind.blind']).toMatch(/HTTPS status above/);
    expect(strings['domaind.blind']).not.toMatch(/cannot check/);
  }, 60000);

  it('Check again asks once for that alias and domain, then says it is checking', async () => {
    const d = await openDrawer();
    await userEvent.click(within(await rowOf(d, 'docs.example.org')).getByRole('button', { name: checkName('docs.example.org') }));
    await waitFor(() => expect(d).toHaveTextContent(strings['domaind.https.started']));
    expect(domainServer.checks).toEqual([{ alias: 'al1', domain: 'docs.example.org' }]);
  }, 60000);

  it('a check made a moment ago (429) says so; a domain waiting (409) names the time it tries again', async () => {
    domainServer.check = 'soon';
    const d = await openDrawer();
    await userEvent.click(within(await rowOf(d, 'docs.example.org')).getByRole('button', { name: checkName('docs.example.org') }));
    await waitFor(() => expect(d).toHaveTextContent(strings['domaind.https.soon']));
    resetCheckNotes();
    domainServer.check = 'wait';
    await userEvent.click(within(await rowOf(d, 'docs.example.org')).getByRole('button', { name: checkName('docs.example.org') }));
    await waitFor(() => expect(d).toHaveTextContent(interpolate(strings['domaind.https.wait'], { time: formatDateTime('2026-12-05T12:00:00Z') })));
  }, 60000);

  it('a lost answer may have gone through: the row then only reads the list again, never asks a second time', async () => {
    domainServer.check = 'lost';
    const d = await openDrawer();
    await userEvent.click(within(await rowOf(d, 'docs.example.org')).getByRole('button', { name: checkName('docs.example.org') }));
    await waitFor(() => expect(d).toHaveTextContent(strings['domaind.https.unsure']));
    expect(domainServer.checks).toHaveLength(1);
    domainServer.check = 'started';
    await userEvent.click(within(await rowOf(d, 'docs.example.org')).getByRole('button', { name: checkName('docs.example.org') }));
    await waitFor(() => expect(d).toHaveTextContent(strings['domaind.https.unsure']));
    expect(domainServer.checks).toHaveLength(1);
  }, 60000);

  it('an API without the route (404) shows no HTTPS list; a failed read says so', async () => {
    domainServer.list = 'old';
    const d = await openDrawer();
    expect(within(d).getByRole('group', { name: strings['domaind.steps'] })).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 300));
    expect(within(d).queryByText(strings['domaind.https.title'])).toBeNull();
    expect(within(d).queryByRole('list', { name: strings['domaind.https.list'] })).toBeNull();
  }, 60000);

  it('a read that fails shows the section with its error, not an empty list', async () => {
    domainServer.list = 'fail';
    const d = await openDrawer();
    await within(d).findByText(strings['domaind.https.title'], undefined, { timeout: 15000 });
    expect(within(d).queryByText('docs.example.org')).toBeNull();
  }, 60000);

  it('the pill: action needed for every reason the person must fix, else the state', () => {
    for (const reason of ['cname_not_here', 'cloudflare_proxy', 'ca_refused', 'alias_off'] as const) for (const state of ['pending', 'backoff', 'failed', 'unknown'] as const) expect(pillOf({ state, reason }), `${state} ${reason}`).toBe('failed');
    expect(pillOf({ state: 'pending', reason: 'setting_up' })).toBe('pending');
    expect(pillOf({ state: 'backoff', reason: 'weekly_limit' })).toBe('backoff');
    expect(pillOf({ state: 'backoff', reason: 'temporary_problem' })).toBe('backoff');
    expect(pillOf({ state: 'ok', reason: 'https_ready' })).toBe('ok');
    // A turned-off alias may still hold a valid certificate: ok with alias_off still asks for action.
    expect(pillOf({ state: 'ok', reason: 'alias_off' })).toBe('failed');
  });

  it.each([['404', 'old', true], ['403', 'forbidden', false]] as const)('a fresh %s on a reread wins over the rows read before: no row and no Check again stays', async (_s, mode, gone) => {
    const d = await openDrawer();
    await rowOf(d, 'docs.example.org');
    domainServer.list = mode;
    // The check's answer reads the list again (the same reread the 30 s timer makes).
    await userEvent.click(within(await rowOf(d, 'docs.example.org')).getByRole('button', { name: checkName('docs.example.org') }));
    await waitFor(() => expect(within(d).queryByRole('list', { name: strings['domaind.https.list'] })).toBeNull(), { timeout: 15000 });
    expect(within(d).queryByRole('button', { name: checkName('blog.example.com') })).toBeNull();
    if (gone) expect(within(d).queryByText(strings['domaind.https.title'])).toBeNull();
    else expect(within(d).getByText(strings['domaind.https.title'])).toBeInTheDocument();
  }, 60000);

  it('any other failed reread keeps the last rows', async () => {
    const d = await openDrawer();
    await rowOf(d, 'docs.example.org');
    domainServer.list = 'fail';
    await userEvent.click(within(await rowOf(d, 'docs.example.org')).getByRole('button', { name: checkName('docs.example.org') }));
    await waitFor(() => expect(d).toHaveTextContent(strings['domaind.https.started']));
    await new Promise((r) => setTimeout(r, 500));
    expect(within(d).getByRole('list', { name: strings['domaind.https.list'] })).toBeInTheDocument();
  }, 60000);

  it('temporary_problem names when a check can be made again when the API gives a retry time, else says soon', async () => {
    const at = '2026-12-05T14:00:00Z';
    DOMAIN_ROWS.push(
      { domain: 'api.example.com', state: 'backoff', reason_code: 'temporary_problem', retry_at: at, not_after: null, last_attempt_at: '2026-12-05T10:00:00Z', can_check_again: false },
      { domain: 'mail.example.com', state: 'backoff', reason_code: 'temporary_problem', retry_at: null, not_after: null, last_attempt_at: '2026-12-05T10:00:00Z', can_check_again: false },
    );
    try {
      const d = await openDrawer();
      const timed = await rowOf(d, 'api.example.com');
      expect(timed).toHaveTextContent(interpolate(strings['domaind.https.reason.temporary_problem'], { time: formatDateTime(at) }));
      expect(strings['domaind.https.reason.temporary_problem']).toMatch(/You can check again after \{\{time\}\}/);
      expect(await rowOf(d, 'mail.example.com')).toHaveTextContent(strings['domaind.https.reason.temporary_problem_later']);
      // No text promises a retry the platform makes by itself.
      for (const k of Object.keys(strings).filter((k) => k.startsWith('domaind.https.'))) expect(strings[k as keyof typeof strings], k).not.toMatch(/by itself|we'll retry|tries again/i);
    } finally {
      DOMAIN_ROWS.splice(-2, 2);
    }
  }, 60000);
});
