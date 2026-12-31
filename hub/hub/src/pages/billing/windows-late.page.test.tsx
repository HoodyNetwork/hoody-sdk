// Vitest: the windows money moves through come after the page (frame.tsx, windows.tsx). While that file is on its way a press on "Get Plus"
// says "Loading…"; when it does not come a drawer says so, with Try again, and closing it leads back to the page.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import kit from '@kit/strings.en.json';
import page from './page';
import type * as Windows from './windows';

const file = vi.hoisted(() => ({ state: 'lost' as 'lost' | 'slow', arrive: () => {} }));
vi.mock('./windows', async (original) => {
  if (file.state === 'lost') throw new TypeError('Failed to fetch dynamically imported module: /windows.js');
  await new Promise<void>((done) => { file.arrive = done; });
  return original<typeof Windows>();
});

beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

const WAIT = { timeout: 20_000 };
const lost = () => screen.findByRole('dialog', { name: kit['state.errorTitle'] }, WAIT);
const close = async (dialog: HTMLElement) => {
  await userEvent.click(within(dialog).getAllByRole('button', { name: kit['action.close'] })[0]!);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
};

// First, while the file has not come once: a file that is there stays there.
it.each([
  ['Add funds', '/plans?sheet=funds&from=%2Fplans', '/plans'],
  ['a purchase', '/plans?checkout=buy&plan=fam-plus', '/plans'],
  ['a larger plan', '/plans?get=servers&gsub=a1b2c3d4e5f60718293a4b01', '/plans'],
  ['the billing term', '/billing?view=wallet&termSwitch=a1b2c3d4e5f60718293a4b01', '/billing?view=wallet'],
  ['a longer rental', '/billing?view=documents&extend=a1b2c3d4e5f60718293a4b01&from=%2Fbilling%3Fview%3Ddocuments', '/billing?view=documents'],
])('%s does not load: a drawer says it, and closing it leads back', async (_, path, back) => {
  const { router } = await renderPage(page, { path, state: 'many' });
  await close(await lost());
  expect(router.state.location.href).toBe(back);
}, 60_000);

it('Get Plus: not there, then slow, then open', async () => {
  const { router } = await renderPage(page, { path: '/plans' });
  await userEvent.click(await screen.findByRole('button', { name: /^Get Plus/ }, WAIT));
  const said = await lost();
  file.state = 'slow';
  await userEvent.click(within(said).getByRole('button', { name: kit['action.retry'] }));
  await close(said);
  expect(router.state.location.search).not.toHaveProperty('checkout');
  await userEvent.click(await screen.findByRole('button', { name: /^Get Plus/ }, WAIT));
  // The button answers at once, before the words come; only the pressed one.
  const busy = () => [...document.querySelectorAll('button[data-pending]')].map((x) => x.textContent);
  expect(busy()).toEqual(['Get Plus']);
  await waitFor(() => expect(document.querySelector('[data-panel-waits]')).toHaveTextContent(kit['state.loading']), WAIT);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(busy()).toEqual(['Get Plus']);
  file.arrive();
  expect(await screen.findByRole('dialog', { name: /Plus/ }, WAIT)).toBeInTheDocument();
  await waitFor(() => expect(busy()).toEqual([]), WAIT);
}, 60_000);
