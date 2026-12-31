// Vitest: links to Servers that name a plan. A link that recommends one marks exactly that card and opens nothing; an old
// buy link without the exact mark still opens the first plan whose id or family it names, and sends nothing by itself.
import { act, renderPage, screen, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import words from './lineup/strings.en.json';
import { links } from './links';
import page from './page';

const WAIT = { timeout: 20_000 };
const T = 60_000;
const card = (name: string) => screen.findByRole('region', { name }, WAIT);

describe('a link that names a plan', () => {
  it('recommended: only that card says so, and no window opens', async () => {
    await renderPage(page, { path: links.plansFor('plan-pro-v2') });
    expect(within(await card('Pro')).getByText(words.suggested)).toBeInTheDocument();
    expect(within(await card('Plus')).queryByText(words.suggested)).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  }, T);

  it('an old link to the plans of a server that isn’t there: one line says so, over the plans', async () => {
    await renderPage(page, { path: `/billing?view=plans&sub=${'f'.repeat(24)}` });
    await screen.findByText(words['old.gone'], {}, WAIT);
    await card('Pro');
    expect(screen.queryByRole('dialog')).toBeNull();
  }, T);

  it('a server on hold is named in that line', async () => {
    await renderPage(page, { state: 'many', path: '/billing?view=plans&sub=a1b2c3d4e5f60718293a4b02' });
    expect(await screen.findByText(/ can't be upgraded right now\. These are the plans for a new server\.$/, {}, WAIT)).not.toHaveTextContent('The server in this link');
  }, T);

  it('one with a larger plan opens it, and no such line is there', async () => {
    await renderPage(page, { state: 'many', path: '/billing?view=plans&sub=a1b2c3d4e5f60718293a4b01' });
    await screen.findByRole('dialog', {}, WAIT);
    expect(screen.queryByText(/These are the plans for a new server/)).toBeNull();
  }, T);

  it('a second such link answers anew: the line of the first one is gone', async () => {
    const { router } = await renderPage(page, { state: 'many', path: '/billing?view=plans&sub=a1b2c3d4e5f60718293a4b02' });
    await screen.findByText(/These are the plans for a new server/, {}, WAIT);
    act(() => router.history.push('/billing?view=plans&sub=a1b2c3d4e5f60718293a4b01'));
    await screen.findByRole('dialog', {}, WAIT);
    expect(screen.queryByText(/These are the plans for a new server/)).toBeNull();
  }, T);

  it('no plan named: no card is recommended', async () => {
    await renderPage(page, { path: '/billing?view=plans' });
    await card('Pro');
    expect(screen.queryByText(words.suggested)).toBeNull();
  }, T);

  it('an old buy link without the exact mark: the first plan with that id or family', async () => {
    await renderPage(page, { state: 'plans-handle-collision', path: '/billing?checkout=buy&plan=plan-max-v1' });
    const win = await screen.findByRole('dialog', {}, WAIT);
    expect(await within(win).findByRole('button', { name: /^Get Odd( for |$)/ }, WAIT)).toBeInTheDocument();
  }, T);
});
