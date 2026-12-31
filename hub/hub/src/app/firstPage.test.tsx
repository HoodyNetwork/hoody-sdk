// Where the Hub's first page is reached from: "/", the addresses of the former page Home, and the bare address of the Bots. What an
// address asks for goes along or stays where it is; Back never leads into an address that only leads on.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { FIRST_PAGE, pageIdOf } from '@kit/firstPage';
import { definePage, type PageManifest } from '@kit/page';
import { returnRouteOf } from '@shell/hubUrl';
import { servesPath } from '@shell/pageLinks';
import { pageOfHash } from './pageOfHash';
import { buildPageRouter } from './pageRouter';

afterEach(cleanup);

function made(id: string, path: PageManifest['path']): PageManifest {
  const View = (): ReactElement => <h1 data-hub-title tabIndex={-1}>{`page ${id}`}</h1>;
  return definePage({
    id, path, title: 'title', layout: 'settings', load: () => Promise.resolve({ default: View }), status: 'ready', sensitive: false,
    strings: { title: id, nav: id }, nav: { group: 'main', order: 10, icon: 'apps', label: 'nav' },
  });
}
const FIRST = made(FIRST_PAGE, '/overview');
const BOTS = made('bots', '/bots');
const FILES = made('files', '/files');
const ALL = [FILES, FIRST, BOTS];

async function open(at: string | string[], pages: readonly PageManifest[] = ALL) {
  const history = createMemoryHistory({ initialEntries: [at].flat() });
  const router = buildPageRouter(pages, { queryClient: new QueryClient(), history });
  await act(async () => {
    render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router} /></QueryClientProvider>);
    await router.load();
  });
  return { router, history };
}
const stands = (history: { location: { href: string } }, href: string) => waitFor(() => expect(history.location.href).toBe(href));

describe('the first page', () => {
  it.each([
    ['/', '/overview'],
    ['/home', '/overview'],
    ['/home/any/thing', '/overview'],
    ['/home?setup=1', '/overview?setup=1'],
    ['/home?intro=1&x=2', '/overview?intro=1'],
    ['/home?customize=1', '/overview?customize=1'],
    ['/home?setup=2', '/overview'],
    ['/home?open_realm=0123456789abcdef01234567', '/overview?open_realm=0123456789abcdef01234567'],
    ['/home?setup=1&open_realm=all', '/overview?setup=1&open_realm=all'],
    ['/?open_realm=0123456789abcdef01234567', '/overview?open_realm=0123456789abcdef01234567'],
    ['/home?open_realm=Personal', '/overview'],
    ['/bots', '/overview'],
  ])('%s leads to %s', async (from, to) => {
    const { history } = await open(from);
    await stands(history, to);
    expect(await screen.findByRole('heading', { level: 1, name: `page ${FIRST_PAGE}` })).toBeTruthy();
  });

  it.each(['/bots?view=all', '/bots?view=list', '/bots?sel=a~b~c', '/bots?drawer=new', '/bots?computer=x', '/bots/ready', '/bots#faq-x'])('%s stays with the Bots', async (at) => {
    const { history } = await open(at);
    expect(await screen.findByRole('heading', { level: 1, name: 'page bots' })).toBeTruthy();
    expect(history.location.href).toBe(at);
  });

  it('a Bot closed to the bare address leads on too, and Back goes to the page before', async () => {
    const { router, history } = await open('/files');
    await act(async () => { await router.navigate({ href: '/bots?sel=a~b~c' } as never); });
    expect(await screen.findByRole('heading', { level: 1, name: 'page bots' })).toBeTruthy();
    await act(async () => { await router.navigate({ href: '/bots', replace: true } as never); });
    await stands(history, '/overview');
    await act(async () => { history.back(); });
    await stands(history, '/files');
  });

  // The Bots' file is there long before the overview's: their page showed for that time (30 Dec, Firefox on a slow network).
  it.each([['the first load', '/bots'], ['a press on another page', '/files']])('the Bots page is not drawn on the way while the overview still loads: %s', async (_, from) => {
    let come = () => {};
    const file = new Promise<void>((go) => { come = go; });
    let drawn = 0;
    const late: PageManifest = { ...FIRST, load: () => file.then(() => FIRST.load()) };
    const bots: PageManifest = { ...BOTS, load: () => Promise.resolve({ default: () => { drawn += 1; return <h1>page bots</h1>; } }) };
    const { router, history } = await open(from, [FILES, late, bots]);
    if (from !== '/bots') await act(async () => { await router.navigate({ href: '/bots' } as never); });
    await stands(history, '/overview');
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(drawn).toBe(0);
    expect(screen.queryByRole('heading', { name: 'page files' }) !== null).toBe(from === '/files');
    await act(async () => { come(); await file; });
    expect(await screen.findByRole('heading', { level: 1, name: `page ${FIRST_PAGE}` })).toBeTruthy();
    expect(drawn).toBe(0);
  });

  it('where the load has no first page, the Bots keep their address', async () => {
    const { history } = await open('/bots', [FILES, BOTS]);
    expect(await screen.findByRole('heading', { level: 1, name: 'page bots' })).toBeTruthy();
    expect(history.location.href).toBe('/bots');
  });
});

it('an address of the former Home is kept over the sign-in, and a link to it still shows', () => {
  const kept = (route: string) => returnRouteOf(JSON.stringify({ route, at: 1 }), ALL, null, 2);
  expect(kept('/home?setup=1')).toBe('/home?setup=1');
  expect(kept('/homes')).toBeNull();
  expect(servesPath(ALL, '/home?setup=1')).toBe(true);
  expect(servesPath(ALL, '/homes')).toBe(false);
});

it('a link names its page by the address, the overview too', () => {
  for (const href of ['/', '/overview', '/overview?setup=1', '/overview#x']) expect(pageIdOf(href)).toBe(FIRST_PAGE);
  expect(pageIdOf('/bots?view=all')).toBe('bots');
  expect(pageIdOf('/files/a#b')).toBe('files');
});

it('the page loaded ahead is the one the address leads to', () => {
  const id = (hash: string) => pageOfHash(ALL, hash)?.id;
  for (const hash of ['', '#/', '#/home', '#/home?setup=1', '#/bots', '#/overview']) expect(id(hash)).toBe(FIRST_PAGE);
  for (const hash of ['#/bots?view=all', '#/bots/ready', '#/bots#faq-x']) expect(id(hash)).toBe('bots');
  expect(id('#/homes')).toBeUndefined();
});
