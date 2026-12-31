// The Servers page sells paid servers. An account that already pays for a server reads nothing of a Free plan it can't have; one
// that pays for nothing reads once, over the plans, where Free is offered (free/FreeCard.tsx). The paid servers stand there for both.
import { describe, expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import free from './free/strings.en.json';
import page from './page';

describe('the Servers page and the Free plan', () => {
  for (const [state, lines] of [['buyerRenting', 0], ['buyer', 1]] as const) {
    it.each(['/billing?view=plans', '/billing?view=servers'])(`${state} at %s: the paid servers, and ${lines ? 'one card' : 'no word'} about Free`, async (path) => {
      await renderPage(page, { path, state, realm: 'all', computer: false });
      expect(await screen.findByRole('region', { name: 'Plus' }, { timeout: 20000 })).toBeVisible();
      await new Promise((r) => setTimeout(r, 1500));
      expect(screen.queryAllByRole('region', { name: free['not.title'] })).toHaveLength(lines);
    }, 60000);
  }
});
