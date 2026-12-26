// Vitest: the setup panel's picture. Every free-server setup state with a scene draws one of the kit's drawings at the
// panel's end, never a map or lines; it is decorative (hidden from assistive technology, no words, nothing to press). Only
// the waiting pictures stay on a narrow screen.
import { afterEach, describe, expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import { artComputerOff, artKey, artSchedule, artServerWait } from '@kit';
import { resetActionHolds } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import strings from './strings.en.json';
import './testWaits';

afterEach(() => {
  resetActionHolds();
  resetFixtureServer();
});

const hero = () => document.querySelector('[data-setup] [data-art]') as HTMLElement | null;
const artBox = () => (hero()?.children[1] as HTMLElement | undefined) ?? null;
const boxOf = (art: { size: readonly [number, number] }) => `0 0 ${art.size[0]} ${art.size[1]}`;

describe('home: the setup panel picture', () => {
  it.each([
    ['review', 'setup.review.title', 'clock', artSchedule],
    ['held', 'setup.held.title', 'clock', artSchedule],
    ['heldEnded', 'setup.heldEnded.title', 'clock', artSchedule],
    ['heldClaim', 'setup.heldClaim.title', 'key', artKey],
    ['emailChange', 'setup.emailChange.title', 'clock', artSchedule],
    ['reviewDenied', 'setup.reviewDenied.title', 'muted', artComputerOff],
  ] as const)('%s: its drawing is there, hidden from assistive technology, with no words or controls', async (state, title, scene, art) => {
    await renderPage(page, { state, realm: 'all' });
    expect(await screen.findByText(strings[title])).toBeInTheDocument();
    const box = artBox();
    const svg = box?.querySelector('svg[data-drawing]') ?? null;
    expect(hero()?.getAttribute('data-art')).toBe(scene);
    expect(box?.className).not.toMatch(/artWait/);
    expect(svg?.getAttribute('viewBox')).toBe(boxOf(art));
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('focusable')).toBe('false');
    expect(svg?.textContent).toBe('');
    expect(svg?.querySelector('a, button, [tabindex], [style], animate, animateTransform, pattern, [stroke-dasharray]')).toBeNull();
    expect(document.querySelector('[data-world-art]')).toBeNull();
    // It comes after the copy and controls, so it sits at the panel's end in either direction.
    expect(box?.previousElementSibling).not.toBeNull();
    expect(box?.previousElementSibling?.textContent).toContain(strings[title]);
  });

  it('on the list for a free server: the server and the waiting Bot, on narrow screens too, at the same place', async () => {
    await renderPage(page, { state: 'waiting', realm: 'all' });
    expect(await screen.findByText(strings['setup.waiting.title'])).toBeInTheDocument();
    const box = artBox();
    const svg = box?.querySelector('svg[data-drawing]') ?? null;
    expect(hero()?.getAttribute('data-art')).toBe('list');
    expect(box?.className).toMatch(/artWait/);
    expect(svg?.getAttribute('viewBox')).toBe(boxOf(artServerWait));
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('focusable')).toBe('false');
    expect(svg?.textContent).toBe('');
    expect(svg?.querySelector('a, button, [tabindex], [style], pattern, [stroke-dasharray]')).toBeNull();
    // The Bot waves and blinks.
    expect(svg?.querySelector('[class*="wave"]')).not.toBeNull();
    expect(box?.previousElementSibling?.textContent).toContain(strings['setup.waiting.title']);
  });
});
