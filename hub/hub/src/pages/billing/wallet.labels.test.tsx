// Vitest: the wallet card heading uses the cardLabel typography class.
import { describe, expect, it } from 'vitest';
import { renderPage, waitFor } from '@app/testing';
import page from './page';

describe('the wallet card labels', () => {
  it('the wallet heading has the cardLabel class', async () => {
    await renderPage(page, { path: '/billing?view=wallet' });
    await waitFor(() => expect(document.querySelector('h2#bill-wallet')).not.toBeNull(), { timeout: 20000 });
    expect([...(document.querySelector('h2#bill-wallet') as HTMLElement).classList]).toEqual(['cardLabel']);
  });
});
