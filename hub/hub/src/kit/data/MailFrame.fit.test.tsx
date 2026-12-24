// MailFrame `fit`: an email in a conversation is as tall as its text suggests (the frame's document is never read),
// between 64 px and its cap, with Show more; it never asks for the page's free height.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';

vi.mock('@core', async (orig) => ({ ...(await orig<typeof Core>()), isStandalone: () => false }));

import { fitHeight, MailFrame } from './MailFrame';
import frameStrings from './MailFrame.strings.en.json';

afterEach(() => { cleanup(); });
const never = () => new Promise<string>(() => undefined);
/** A view link at once (the test never loads it: the frame's load event is fired by hand). */
const ready = () => Promise.resolve('https://frame.example.test/view');
/** Waits for the frame, fires its load, and waits for the loaded state (where the bar holds its controls). */
async function loaded(el: HTMLElement): Promise<void> {
  const frame = await waitFor(() => {
    const f = el.querySelector('iframe');
    if (!f) throw new Error('no frame yet');
    return f;
  });
  fireEvent.load(frame);
  await waitFor(() => expect(el.querySelector('[data-mail-frame="loaded"]')).not.toBeNull());
}

describe('fitHeight', () => {
  it('a one-word email is the least height', () => {
    expect(fitHeight('test', 640, 384)).toBe(64);
  });
  it('no text, or a shortened formatted part, takes the cap', () => {
    expect(fitHeight('', 640, 384)).toBe(384);
    expect(fitHeight('   \n ', 640, 384)).toBe(384);
    expect(fitHeight('short', 640, 384, { clipped: true })).toBe(384);
  });
  it('pictures give it room, still under the cap', () => {
    expect(fitHeight('hi', 640, 384, { remote: true })).toBe(240);
    expect(fitHeight('hi', 640, 200, { remote: true })).toBe(200);
  });
  it('counts wrapped and blank lines, and stops at the cap', () => {
    // A 600 px frame holds 71 columns: 150 characters wrap to 3 lines, then a blank line and one more.
    expect(fitHeight(`${'a'.repeat(150)}\n\nend`, 600, 384)).toBe(40 + 22 * 5);
    expect(fitHeight('line\n'.repeat(500), 640, 384)).toBe(384);
  });
  it('a narrow frame wraps sooner (never under 20 columns)', () => {
    expect(fitHeight('a'.repeat(100), 100, 384)).toBe(40 + 22 * 5);
  });
});

describe('MailFrame fit', () => {
  it('takes no free height of the page, and sizes its frame by the guess', () => {
    const { container } = render(<MailFrame mint={never} title="Quick test" text="test" fit={{}} />);
    expect(container.querySelector('[data-detail-fill]')).toBeNull();
    const root = container.querySelector<HTMLElement>('[data-mail-frame]')!;
    expect(root.style.getPropertyValue('--mail-fit-h')).toBe('64px');
  });
  it('without fit, the loaded framed view still fills the page as before, with no height control', async () => {
    const { container } = render(<MailFrame mint={ready} title="Quick test" text="test" />);
    await loaded(container);
    expect(container.querySelector('[data-detail-fill]')).not.toBeNull();
    expect(screen.queryByRole('button', { name: new RegExp(`${frameStrings.showMore}|${frameStrings.expandView}|${frameStrings.showLess}`) })).toBeNull();
  });
  it('with fit, a loaded short email offers Expand view, which opens and closes the frame', async () => {
    const { container } = render(<MailFrame mint={ready} title="Quick test" text="test" fit={{}} />);
    await loaded(container);
    const expand = screen.getByRole('button', { name: frameStrings.expandView });
    expect(expand).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(expand);
    const less = await screen.findByRole('button', { name: frameStrings.showLess });
    expect(less).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(less);
    expect(await screen.findByRole('button', { name: frameStrings.expandView })).toHaveAttribute('aria-expanded', 'false');
  });
  it('with fit, a loaded long email offers Show more', async () => {
    const { container } = render(<MailFrame mint={ready} title="Long" text={'line\n'.repeat(200)} fit={{}} />);
    await loaded(container);
    expect(screen.getByRole('button', { name: frameStrings.showMore })).toHaveAttribute('aria-expanded', 'false');
  });
});
