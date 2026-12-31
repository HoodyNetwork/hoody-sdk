// Vitest: an address of the old Apps tab leads to the Apps page with what it named, a window that starts something stays on
// Programs, and no link of the two pages names the tab any more.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, waitFor } from '@app/testing';
import { links as appLinks } from '../apps/links';
import { appsGo } from './appsMoved';
import { links } from './links';
import page from './page';

describe('programs: an address of the old Apps tab', () => {
  it('alone leads to the list of opened apps, and its filter goes along', () => {
    expect(appsGo({})).toBe('/apps?app=opened');
    for (const f of ['running', 'stopped', 'attention']) expect(appsGo({ appf: f })).toBe(`/apps?app=opened&appf=${f}`);
    expect(appsGo({ appf: 'something-else' })).toBe('/apps?app=opened');
    // A question without the app it is about is not carried.
    expect(appsGo({ win: 'app-stop' })).toBe('/apps?app=opened');
  });

  it('with an app leads to that app, and a question about it goes along', () => {
    expect(appsGo({ appsel: 'a1b2c3' })).toBe('/apps?app=run%3Aa1b2c3');
    expect(appsGo({ appsel: 'a1b2c3', win: 'app-stop' })).toBe('/apps?app=run%3Aa1b2c3&win=app-stop');
    expect(appsGo({ appsel: 'a1b2c3', win: 'app-dismiss' })).toBe('/apps?app=run%3Aa1b2c3&win=app-dismiss');
    expect(appsGo({ appsel: 'a1b2c3', win: 'something-else', appf: 'running' })).toBe('/apps?app=run%3Aa1b2c3');
  });

  it('with a window that starts something stays on Programs', () => {
    for (const ask of [{ win: 'run' }, { win: 'keep' }, { launch: '1' }, { new: '1' }, { appsel: 'a1b2c3', win: 'run' }]) expect(appsGo(ask), JSON.stringify(ask)).toBe('stay');
  });

  it('the page moves on by itself', async () => {
    const { router } = await renderPage(page, { path: '/programs?tab=apps&appf=attention' });
    await waitFor(() => expect(router.state.location).toMatchObject({ pathname: '/apps', search: { app: 'opened', appf: 'attention' } }), { timeout: 8000 });
  }, 40000);

  it.each([['win=run', 'Run a program'], ['launch=1', 'Run a program'], ['win=keep', 'Keep a program running'], ['new=1', 'Keep a program running']])('%s opens on Programs, without the tab', async (ask, name) => {
    const { router } = await renderPage(page, { path: `/programs?tab=apps&${ask}` });
    expect(await screen.findByRole('dialog', { name }, { timeout: 15000 })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/programs');
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty('tab'));
  }, 60000);

  it('this page\'s own links, and the list of opened apps, do not name the tab', () => {
    expect([links.apps, links.list, appLinks.list, appLinks.app('k'), appLinks.launch, appLinks.run('github')].filter((x) => x.includes('tab=apps'))).toEqual([]);
  });
});
