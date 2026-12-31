// Vitest: the drawing over the message box. The height of the window alone decides whether it stands there, from the first frame on; it is
// decoration, and only where there is a box to stand on.
import { afterEach, beforeEach, expect, it } from 'vitest';
import { renderPage, screen, waitFor } from '@app/testing';
import { setAskForFixtures } from '@kit/ask';
import page from '../page';
import '../testWaits';
import file from './band.svg?raw';
import strings from './strings.en.json';

it('the file: as high as its room, light and dark in one, still where motion is not wanted, and nothing from elsewhere', () => {
  expect(file).toMatch(/viewBox='0 0 1440 176'/);
  expect(file).toContain('@media(prefers-color-scheme:dark)');
  const [still, moving] = file.split('@media(prefers-reduced-motion:no-preference)');
  expect(moving).toContain('animation');
  expect(still).not.toContain('animation');
  expect(file).not.toMatch(/<(script|text|image|foreignObject)|href=['"](?!#)|url\((?!#)/);
  expect(file.length).toBeLessThan(24 * 1024);
});

const real = window.matchMedia;
const windowOf = (height: number) => {
  window.matchMedia = ((query: string) => {
    const least = /height >= (\d+)px/.exec(query)?.[1];
    return { matches: least ? height >= Number(least) : false, media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} };
  }) as unknown as typeof window.matchMedia;
};
const band = () => document.querySelector<HTMLElement>('[data-band]');

beforeEach(() => setAskForFixtures(true));
afterEach(() => { window.matchMedia = real; setAskForFixtures(false); });

it('a high window: it stands over the box, says nothing and takes no press', async () => {
  windowOf(1305);
  await renderPage(page, { state: 'attention' });
  await screen.findByRole('list', { name: strings.computers });
  const drawing = band()!, box = document.querySelector('textarea')!;
  expect(drawing.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(drawing).toHaveAttribute('aria-hidden', 'true');
  expect(drawing.querySelector('a, button, [tabindex]')).toBeNull();
  for (const img of drawing.querySelectorAll('img')) expect(img.getAttribute('alt')).toBe('');
});

it('it has its room while the computers are still read, so the box does not move', async () => {
  windowOf(1305);
  await renderPage(page, { state: 'loading' });
  await waitFor(() => expect(band()).not.toBeNull());
});

it('a window of an ordinary height: none', async () => {
  windowOf(1099);
  await renderPage(page, { state: 'attention' });
  await screen.findByRole('list', { name: strings.computers });
  expect(band()).toBeNull();
});

it('no computer yet: none, there is no box to stand on', async () => {
  windowOf(1305);
  await renderPage(page, { state: 'emptyRealm' });
  await screen.findByText(/has no computers yet/);
  expect(band()).toBeNull();
});
