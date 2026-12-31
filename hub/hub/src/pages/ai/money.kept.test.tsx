// Models & keys: the AI credit that is left stays on the page also when the spending could not be read.
import { renderPage, screen, waitFor } from '@app/testing';
import { beforeAll, expect, it } from 'vitest';
import allowance from './Allowance.strings.en.json';
import page from './page';

beforeAll(async () => { await import('./tab'); }, 120_000);

it('the spending could not be read: the credit that is left still shows', async () => {
  await renderPage(page, { state: 'partial', path: '/ai/models' });
  const label = await screen.findByText(allowance['credit.title'], undefined, { timeout: 8000 });
  await waitFor(() => expect(label.parentElement).toHaveTextContent(/\$\d/));
}, 30_000);
