// Vitest: how many computers a server takes, said at its left on the page of all computers, and its free place, which never goes
// missing without a word: it makes a computer, or says why it cannot and what helps.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import { interpolate } from '@kit';
import kit from '@kit/strings.en.json';
import page from './page';
import all from './parts/inside/all/strings.en.json';
import detail from './parts/ServerDetail.strings.en.json';
import strings from './strings.en.json';

const LONG = { timeout: 20000 };
const LIMIT = 60_000;
const server = async (name: string) => within(await screen.findByRole('region', { name }, LONG));

describe('computers: the limit of a server and its free place', () => {
  it('a full server says so at its left and in the free place, with a way to more room', async () => {
    await renderPage(page, { path: '/computers', state: 'slotsFull' });
    const at = await server('Swift Otter');
    expect(await at.findByText(interpolate(all['plate.allOf'], { used: 8, max: 8 }), undefined, LONG)).toBeInTheDocument();
    expect(at.getByText(interpolate(all['full.of'], { used: 8, max: 8 }))).toBeInTheDocument();
    expect(at.queryByRole('button', { name: (n) => n.startsWith(interpolate(all['free.newOn'], { server: 'Swift Otter' })) })).toBeNull();
  }, LIMIT);

  it('one place left is counted at both', async () => {
    await renderPage(page, { path: '/computers', state: 'slotsNear' });
    const at = await server('Swift Otter');
    expect(await at.findByText(interpolate(all['plate.of'], { used: 7, max: 8 }), undefined, LONG)).toBeInTheDocument();
    expect(at.getByText(interpolate(all['free.left_one'], { count: 1 }))).toBeInTheDocument();
  }, LIMIT);

  it('an unpaid server with places left says why it takes none', async () => {
    await renderPage(page, { path: '/computers', state: 'world' });
    const at = await server('Bright Lynx');
    expect(await at.findByText(interpolate(all['plate.of'], { used: 2, max: 12 }), undefined, LONG)).toBeInTheDocument();
    expect(at.getByText(all['free.none'])).toBeInTheDocument();
  }, LIMIT);

  it('a whole machine has no fixed limit, said once', async () => {
    await renderPage(page, { path: '/computers', state: 'world' });
    const at = await server('Swift Otter');
    expect(await at.findByText(interpolate(all['plate.asMany'], { used: 2 }), undefined, LONG)).toBeInTheDocument();
    expect(at.queryByText(all['free.whole'])).toBeNull();
  }, LIMIT);

  it('a server on hold says that it is, and leads to its window', async () => {
    await renderPage(page, { path: '/computers', state: 'serverExtendHold' });
    const place = within((await screen.findByText(detail['sd.status.hold'], undefined, LONG)).closest('li')!);
    expect(place.getByText(all['free.none'])).toBeInTheDocument();
    expect(place.getByRole('link', { name: strings['wall.server'] })).toHaveAttribute('href', expect.stringContaining('server'));
    // A row of the server's menu is no step out of it.
    expect(place.queryByRole('button', { name: kit['action.copy'] })).toBeNull();
    expect(screen.queryByText(all['free.unknown'])).toBeNull();
  }, LIMIT);
});
