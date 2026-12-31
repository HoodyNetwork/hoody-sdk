// Vitest: the pictures of the setup. On a web page each of the three first steps has its picture (parts/StartHere.tsx), so the
// setup panel under them draws none of its own: the same server would stand there twice. The pictures are decorative: hidden
// from assistive technology, no words, nothing to press.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import { resetActionHolds } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import start from './parts/start.strings.en.json';
import strings from './strings.en.json';
import './testWaits';

vi.mock('./door', () => ({ withoutServer: () => false })); // the setup itself, behind the closed door (door.ts)

afterEach(() => {
  resetActionHolds();
  resetFixtureServer();
});

const panel = () => document.querySelector('[data-setup]') as HTMLElement;

/** One picture on each step, and none of them says or offers anything. */
async function steps() {
  const items = within(await screen.findByRole('list', { name: start.title })).getAllByRole('listitem');
  expect(items).toHaveLength(3);
  for (const li of items) {
    // Its place stands before the words from the first moment, whatever is drawn in it later (parts/Picture.tsx).
    const hidden = li.firstElementChild?.querySelector('[aria-hidden="true"]') ?? null;
    expect(hidden).not.toBeNull();
    expect(hidden!.textContent).toBe('');
    expect(hidden!.querySelector('a, button, [tabindex]')).toBeNull();
  }
}

describe('home: the pictures of the setup', () => {
  it.each([
    ['review', 'setup.review.title'],
    ['held', 'setup.held.title'],
    ['heldEnded', 'setup.heldEnded.title'],
    ['heldClaim', 'setup.heldClaim.title'],
    ['emailChange', 'setup.emailChange.title'],
    ['waiting', 'setup.waiting.title'],
  ] as const)('%s: the steps have their pictures, the panel under them has none', async (state, title) => {
    await renderPage(page, { state, realm: 'all' });
    expect(await screen.findByText(strings[title])).toBeInTheDocument();
    await steps();
    expect(panel().querySelector('[data-drawing]')).toBeNull();
    expect(document.querySelector('[data-world-art]')).toBeNull();
  });

  it('a refused request with servers on sale under it: no drawing, it would lie over the last server', async () => {
    await renderPage(page, { state: 'reviewDenied', realm: 'all' });
    expect(await screen.findByText(strings['setup.reviewDenied.title'])).toBeInTheDocument();
    expect(panel().querySelector('[data-offers]')).not.toBeNull();
    expect(panel().querySelector('[data-art]')?.getAttribute('data-art')).toBe('offers');
    expect(panel().querySelector('[data-drawing]')).toBeNull();
  });
});
