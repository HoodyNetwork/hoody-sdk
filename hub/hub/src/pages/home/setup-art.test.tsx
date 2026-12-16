// Vitest: the setup panel's picture. Every free-server setup state with a scene draws it at the panel's end; it is
// decorative (hidden from assistive technology, no words, nothing to press). Only the waiting scenes animate.
import { afterEach, describe, expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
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

describe('home: the setup panel picture', () => {
  it.each([
    ['review', 'setup.review.title', 'clock'],
    ['held', 'setup.held.title', 'clock'],
    ['heldEnded', 'setup.heldEnded.title', 'clock'],
    ['heldClaim', 'setup.heldClaim.title', 'key'],
    ['emailChange', 'setup.emailChange.title', 'clock'],
  ] as const)('%s: the still picture is there, hidden from assistive technology, with no words or controls', async (state, title, scene) => {
    await renderPage(page, { state, realm: 'all' });
    expect(await screen.findByText(strings[title])).toBeInTheDocument();
    const h = hero();
    const box = artBox();
    const svg = box?.querySelector('svg') ?? null;
    expect(h?.getAttribute('data-art')).toBe(scene);
    expect(box).not.toBeNull();
    expect(box?.className).not.toMatch(/artWait/);
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('focusable')).toBe('false');
    // Still server artwork: only the waiting scenes animate.
    expect(svg?.hasAttribute('data-wait-art')).toBe(false);
    expect(svg?.textContent).toBe('');
    expect(svg?.querySelector('a, button, [tabindex], [style], animate, animateTransform')).toBeNull();
    // It comes after the copy and controls, so it sits at the panel's end in either direction.
    expect(box?.previousElementSibling).not.toBeNull();
    expect(box?.previousElementSibling?.textContent).toContain(strings[title]);
  });

  it('on the list for a free server: the waiting picture moves, stays visible on narrow screens, at the same place', async () => {
    await renderPage(page, { state: 'waiting', realm: 'all' });
    expect(await screen.findByText(strings['setup.waiting.title'])).toBeInTheDocument();
    const h = hero();
    const box = artBox();
    const svg = box?.querySelector('[data-wait-art="list"]') ?? null;
    expect(h?.getAttribute('data-art')).toBe('list');
    expect(box?.className).toMatch(/artWait/);
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('focusable')).toBe('false');
    expect(svg?.textContent).toBe('');
    expect(svg?.querySelector('a, button, [tabindex], [style]')).toBeNull();
    expect(svg?.querySelector('animate, animateTransform')).not.toBeNull();
    expect(box?.previousElementSibling?.textContent).toContain(strings['setup.waiting.title']);
  });

  it('a declined review keeps the muted still picture so the hero frame stays balanced', async () => {
    await renderPage(page, { state: 'reviewDenied', realm: 'all' });
    expect(await screen.findByText(strings['setup.reviewDenied.title'])).toBeInTheDocument();
    expect(document.querySelector('[data-setup="reviewDenied"]')).not.toBeNull();
    const h = hero();
    const svg = artBox()?.querySelector('svg') ?? null;
    expect(h?.getAttribute('data-art')).toBe('muted');
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.querySelector('animate, animateTransform')).toBeNull();
    expect(document.querySelector('[data-wait-art]')).toBeNull();
    expect(document.querySelector('[data-world-art]')).toBeNull();
  });
});
