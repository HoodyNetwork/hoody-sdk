// Vitest: the setup panel's picture. Every free-server setup state draws it at the panel's end; it is decorative
// (hidden from assistive technology, no words, nothing to press).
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

const art = () => document.querySelector('[data-setup]')?.parentElement?.parentElement?.querySelector(':scope > [data-world-art]') ?? null;

describe('home: the setup panel picture', () => {
  it.each([
    ['review', 'setup.review.title'],
    ['held', 'setup.held.title'],
    ['heldEnded', 'setup.heldEnded.title'],
    ['heldClaim', 'setup.heldClaim.title'],
    ['emailChange', 'setup.emailChange.title'],
  ] as const)('%s: the picture is there, hidden from assistive technology, with no words or controls', async (state, title) => {
    await renderPage(page, { state, realm: 'all' });
    expect(await screen.findByText(strings[title])).toBeInTheDocument();
    const el = art();
    expect(el).not.toBeNull();
    expect(el?.getAttribute('aria-hidden')).toBe('true');
    // The still computer: only the list for a free server has the picture that moves.
    expect(el?.getAttribute('data-world-art')).toBe('computer');
    expect(el?.className).not.toMatch(/sideWide/);
    expect(el?.textContent).toBe('');
    expect(el?.querySelector('a, button, [tabindex], [style]')).toBeNull();
    // The card keeps its usual height cap.
    expect(el?.closest('section')?.querySelector(':scope > div:last-child')?.className).not.toMatch(/widgetTall/);
    // It comes after the text and its controls, so it sits at the panel's end in either direction.
    expect(el?.previousElementSibling?.querySelector(':scope > [data-setup]')).not.toBeNull();
  });

  it('on the list for a free server: the picture that moves, larger, at the same place', async () => {
    await renderPage(page, { state: 'waiting', realm: 'all' });
    expect(await screen.findByText(strings['setup.waiting.title'])).toBeInTheDocument();
    const el = art();
    expect(el?.getAttribute('data-world-art')).toBe('waiting');
    expect(el?.getAttribute('aria-hidden')).toBe('true');
    expect(el?.className).toMatch(/sideWide/);
    expect(el?.previousElementSibling?.querySelector(':scope > [data-setup]')).not.toBeNull();
  });

  it('a declined review shows no picture', async () => {
    await renderPage(page, { state: 'reviewDenied', realm: 'all' });
    expect(await screen.findByText(strings['setup.reviewDenied.title'])).toBeInTheDocument();
    expect(document.querySelector('[data-setup]')).not.toBeNull();
    expect(document.querySelector('[data-world-art]')).toBeNull();
  });
});
