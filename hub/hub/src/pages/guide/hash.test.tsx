// Guide opens the part the URL names: on arrival, and on every later change while it stays open (the account
// menu's "Ways to connect" reaches an open Guide by navigation, which remounts nothing and fires no hashchange).
// One part stands on the page at a time; a part opened later puts the reading place on the page's title.
import { describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { PARTS, type PartId } from './parts/parts';
import page from './page';
import strings from './strings.en.json';

// The first render of a file loads the page cold: up to 30 s for it to appear (the cold load can be slow on a busy machine).
const SLOW = { timeout: 30_000 };
const shown = () => PARTS.filter((id) => document.getElementById(`guide-${id}`));
const only = (id: PartId) => waitFor(() => expect(shown()).toEqual([id]), SLOW);
const firstScreen = () => screen.findByRole('region', { name: strings['aims.title'] }, SLOW);
type Router = Awaited<ReturnType<typeof renderPage>>['router'];
const goTo = (router: Router, href: string) =>
  act(async () => {
    await router.navigate({ href } as never);
  });

describe('guide parts by hash', () => {
  it('opens on the part the link names, alone, and takes no focus into it', async () => {
    await renderPage(page, { path: '/guide#bots' });
    await only('bots');
    expect(document.activeElement?.closest('#guide-bots') ?? null).toBeNull();
  }, 45_000);

  it('follows every later hash change while open, with the reading place on the title', async () => {
    const { router } = await renderPage(page, { path: '/guide#bots' });
    await only('bots');
    await goTo(router, '/guide#connect');
    await only('connect');
    expect(document.activeElement).toHaveAttribute('data-hub-title');
    await goTo(router, '/guide?door=cli#keys');
    await only('keys');
    expect(document.activeElement).toHaveAttribute('data-hub-title');
  });

  it('opens a part again after the hash was cleared', async () => {
    const { router } = await renderPage(page, { path: '/guide#connect' });
    await only('connect');
    await goTo(router, '/guide');
    await firstScreen();
    expect(shown()).toEqual([]);
    await goTo(router, '/guide#connect');
    await only('connect');
  });

  it('a hash naming a part that is not there shows the first screen and does not stop the next one (Topics absent, then Connect)', async () => {
    const { router } = await renderPage(page, { path: '/guide#connect' });
    await only('connect');
    await goTo(router, '/guide#topics');
    await firstScreen();
    expect(shown()).toEqual([]);
    await goTo(router, '/guide#connect');
    await only('connect');
  });

  it('hash changes made while the facts still load are not lost (J, absent Topics, back to Connect)', async () => {
    const { router } = await renderPage(page, { latency: 'slow', path: '/guide#connect' });
    await only('connect');
    await userEvent.keyboard('j');
    await only('skills');
    await goTo(router, '/guide#topics');
    await goTo(router, '/guide#connect');
    await only('connect');
    await act(async () => {
      await new Promise((r) => setTimeout(r, 2_000));
    });
    expect(shown()).toEqual(['connect']);
  });

  it('of two changes in a row the last one stands', async () => {
    const { router } = await renderPage(page, { path: '/guide#connect' });
    await only('connect');
    await act(async () => {
      void router.navigate({ href: '/guide#bots' } as never);
      await router.navigate({ href: '/guide#tools' } as never);
    });
    await only('tools');
  });

  it('a pick from "Look it up" opens its part', async () => {
    await renderPage(page, { path: '/guide#lookup' });
    const all = await screen.findByRole('region', { name: strings['sections.label'] }, SLOW);
    await userEvent.click(within(all).getByRole('link', { name: strings['ix.tools'] }));
    await only('tools');
  });

  it('a hash that names no part shows the first screen', async () => {
    const { router } = await renderPage(page, { path: '/guide#nope' });
    await firstScreen();
    await goTo(router, '/guide#also-nope');
    await firstScreen();
    expect(shown()).toEqual([]);
  });
});

describe('guide: picking a way to connect', () => {
  const pick = async (name: string) => userEvent.click((await screen.findAllByRole('button', { name, pressed: false }))[0] as HTMLElement);

  it('stays in Connect, with every way, the first one too', async () => {
    const { router } = await renderPage(page, { path: '/guide#connect' });
    await only('connect');
    await pick(strings['door.cli']);
    expect(await screen.findByRole('region', { name: strings['door.cli'] })).toBeInTheDocument();
    expect(shown()).toEqual(['connect']);
    expect(router.state.location.hash).toBe('connect');
    await pick(strings['door.ai']);
    expect(await screen.findByRole('region', { name: strings['door.ai'] })).toBeInTheDocument();
    expect(shown()).toEqual(['connect']);
  }, 45_000);

  it('stays in Bots', async () => {
    await renderPage(page, { path: '/guide#bots' });
    await only('bots');
    await pick(strings['door.models']);
    expect(await screen.findByRole('region', { name: strings['door.models'] })).toBeInTheDocument();
    expect(shown()).toEqual(['bots']);
  });

  it('an address with a way and no part, as older links have it, opens that way', async () => {
    await renderPage(page, { path: '/guide?bdoor=models' });
    await only('bots');
    expect(screen.getByRole('region', { name: strings['door.models'] })).toBeInTheDocument();
  });
});
