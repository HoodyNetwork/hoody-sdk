// The sample account's Bot Support has cards of its own, so the Feed beside its chat is never empty there.
import { afterEach, beforeEach, expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import { links } from './links';
import page from './page';

beforeEach(() => { resetFixtureServer(); dropDecks(); });
afterEach(() => { dropDecks(); });

it('the Bot Support of the sample has a Feed of its own with a question that waits', async () => {
  await renderPage(page, { state: 'crew', path: links.list });
  await screen.findAllByRole('button', undefined, { timeout: 5000 });
  const its = engineOf('crew')!.feeds.filter((f) => f.cards.some((c) => c.bot === 'support'));
  expect(its.map((f) => f.wire.name)).toEqual(['my-app deploys']);
  expect(its[0]!.cards.some((c) => c.bot === 'support' && c.state === 'waiting')).toBe(true);
}, 20_000);
