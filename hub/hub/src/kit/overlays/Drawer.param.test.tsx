// A form kept in the address (useDrawerParam) and its close. A save answers late: by then the person may have opened another
// form, the same form again, or another page. The late close belongs to the opening it was drawn with, so it closes nothing
// else; the form on screen still closes as before.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import { type ReactElement, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { usePathname } from '../nav';
import { useDrawerParam } from './Overlays';
import { takeAllowedNavigation } from './shared';
import { placeOnly } from '../windowParams';

type Api = ReturnType<typeof useDrawerParam>;

async function inRouter(Component: () => ReactElement, path: string) {
  const history = createMemoryHistory({ initialEntries: [path] });
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  return router;
}
const settle = (ms = 50) => act(async () => new Promise((r) => window.setTimeout(r, ms)));

/** A page with one form in ?new=, another page that keeps its own form there, and one that knows no form. */
async function page(path: string) {
  const api: { now: Api | null } = { now: null };
  function Page({ name }: { name: string }) {
    api.now = useDrawerParam('new');
    return <p>{`${name}: ${api.now[0] ?? 'none'}`}</p>;
  }
  const router = await inRouter(() => {
    const at = usePathname();
    if (at === '/plain') return <p>plain</p>;
    return at === '/other' ? <Page key="other" name="other" /> : <Page key="page" name="page" />;
  }, path);
  return { api, router, go: async (href: string) => { await act(async () => { router.history.push(href); }); await settle(); } };
}

describe('a late close', () => {
  it('leaves another form open that took the place of its own', async () => {
    const { api, router, go } = await page('/page');
    await act(async () => api.now?.[1]('mailbox'));
    await settle();
    const late = api.now![2];
    await go('/page?new=throwaway');
    await act(async () => late());
    await settle();
    expect(router.state.location.search).toEqual({ new: 'throwaway' });
    expect(screen.getByText('page: throwaway')).toBeInTheDocument();
  });

  it('leaves the same form open when it was closed and opened again meanwhile', async () => {
    const { api, router } = await page('/page');
    await act(async () => api.now?.[1]('mailbox'));
    await settle();
    const late = api.now![2];
    await act(async () => late());
    await settle();
    expect(router.state.location.search).toEqual({});
    await act(async () => api.now?.[1]('mailbox'));
    await settle();
    await act(async () => late());
    await settle();
    expect(router.state.location.search).toEqual({ new: 'mailbox' });
    // The opening on screen closes with its own close.
    await act(async () => api.now?.[2]());
    await settle();
    expect(router.state.location.search).toEqual({});
  });

  it('leaves the form of the page the person went to', async () => {
    const { api, router, go } = await page('/page?new=mailbox');
    const late = api.now![2];
    await go('/other?new=mailbox');
    await act(async () => late());
    await settle();
    expect(router.state.location.href).toBe('/other?new=mailbox');
    expect(screen.getByText('other: mailbox')).toBeInTheDocument();
  });

  it('leaves the same form open when the person left the page and opened it there again', async () => {
    const { api, router, go } = await page('/page?new=mailbox');
    const late = api.now![2];
    await go('/plain');
    await go('/page?new=mailbox');
    await act(async () => late());
    await settle();
    expect(router.state.location.href).toBe('/page?new=mailbox');
  });

  it('does not let the next way out pass a form that asks first', async () => {
    const { api, go } = await page('/page?new=mailbox');
    const late = api.now![2];
    await go('/page?new=alias');
    await act(async () => late());
    expect(takeAllowedNavigation()).toBe(false);
  });

  it('does nothing once the address has moved on, also before the next form is drawn', async () => {
    const { api, router } = await page('/page?new=mailbox');
    const late = api.now![2];
    await act(async () => {
      router.history.push('/page?new=alias');
      late();
    });
    await settle();
    expect(router.state.location.search).toEqual({ new: 'alias' });
  });
});

describe('a window a page opens under a name of its own', () => {
  it('is left out of the place a Board tile keeps', async () => {
    const href = '/window-param-page?keep=1&own=x';
    expect(placeOnly(href)).toBe(href);
    await inRouter(() => <p>{useDrawerParam('own')[0]}</p>, href);
    await settle();
    expect(placeOnly(href)).toBe('/window-param-page?keep=1');
  });
});

describe('the close of the form on screen', () => {
  it('still closes when the form was drawn anew meanwhile, in another place of the page', async () => {
    const api: { form: Api | null; redraw: () => void } = { form: null, redraw: () => undefined };
    function Form() {
      api.form = useDrawerParam('new');
      return <p>form</p>;
    }
    function Page() {
      const [wide, setWide] = useState(false);
      const [value, open] = useDrawerParam('new');
      api.redraw = () => setWide(true);
      return <><button type="button" onClick={() => open('mailbox')}>open</button>{value && (wide ? <aside><Form /></aside> : <Form />)}</>;
    }
    const router = await inRouter(Page, '/page');
    await act(async () => screen.getByRole('button', { name: 'open' }).click());
    await settle();
    // Drawn by the narrow page, pressed after the wide one took the form over: the same opening.
    const late = api.form![2];
    await act(async () => api.redraw());
    expect(screen.getByRole('complementary')).toHaveTextContent('form');
    await act(async () => late());
    await settle();
    expect(router.state.location.search).toEqual({});
  });

  it('still closes after other words of the address changed', async () => {
    const { api, router, go } = await page('/page?new=mailbox');
    const close = api.now![2];
    await go('/page?new=mailbox&tab=b');
    await act(async () => close());
    await settle();
    expect(router.state.location.search).toEqual({ tab: 'b' });
  });
});
