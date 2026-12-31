// HeaderReadout on the web: a named group that reads its label and value together and offers nothing to focus; each
// tone marks the plate; the note shows under it; reading keeps the plate, drops the value and says so for a screen
// reader; a failed read shows its message in place of the figure with a retry that is off while it runs; and inside a
// real PageHeader it stands in the actions, before the primary, with the actions kept to the plate's top.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { HeaderReadout } from './HeaderReadout';
import { PageHeader } from './PageHeader';

vi.mock('../nav', () => ({ useSearchParam: () => [undefined, () => undefined] }));
vi.mock('../ask', () => ({ useAskDock: () => ({ isOpen: false }) }));

const group = () => screen.getByRole('group', { name: 'Wallet balance' });

describe('HeaderReadout', () => {
  it('is a group named by aria-label that shows the label and the value, read together, with nothing to focus', () => {
    render(<HeaderReadout label="Balance" value={<bdi dir="ltr">$44.00</bdi>} aria-label="Wallet balance" />);
    const g = group();
    expect(g.textContent).toBe('Balance$44.00');
    expect(within(g).getByText('Balance')).toBeTruthy();
    expect(within(g).getByText('$44.00')).toBeTruthy();
    // The caller's left-to-right run stays whole inside the kit's own.
    expect(within(g).getByText('$44.00').closest('bdi[dir="ltr"]')).not.toBeNull();
    expect(within(g).queryByRole('button')).toBeNull();
    expect(g.querySelectorAll('[tabindex], button, a, input')).toHaveLength(0);
    expect(g.getAttribute('aria-busy')).toBeNull();
  });

  it.each([
    ['neutral', undefined],
    ['warn', 'warn'],
    ['pending', 'pending'],
  ] as const)('tone %s marks the plate', (want, tone) => {
    render(<HeaderReadout label="Balance" value="$44.00" aria-label="Wallet balance" {...(tone ? { tone } : {})} />);
    expect(group().getAttribute('data-tone')).toBe(want);
    expect(group().getAttribute('data-header-readout')).toBe('value');
  });

  it('shows the note under the plate, inside the group', () => {
    render(<HeaderReadout label="Balance" value="$4.50" tone="warn" note="Low · Next renewal $12.00 on Dec 9" aria-label="Wallet balance" />);
    const note = within(group()).getByText('Low · Next renewal $12.00 on Dec 9');
    expect(note.hasAttribute('data-readout-note')).toBe(true);
    // The note is not part of the plate: it is the line after it.
    expect(note.previousElementSibling?.textContent).toBe('Balance$4.50');
  });

  it('no note, no line', () => {
    const { container } = render(<HeaderReadout label="Balance" value="$4.50" note="" aria-label="Wallet balance" />);
    expect(container.querySelector('[data-readout-note]')).toBeNull();
  });

  it('reading: busy, the label stays, no value, a bar in its place and the reading words for a screen reader', () => {
    render(<HeaderReadout label="Balance" value="$44.00" loading loadingLabel="Reading balance…" aria-label="Wallet balance" />);
    const g = group();
    expect(g.getAttribute('aria-busy')).toBe('true');
    expect(g.getAttribute('data-header-readout')).toBe('loading');
    expect(within(g).getByText('Balance')).toBeTruthy();
    expect(within(g).queryByText('$44.00')).toBeNull();
    expect(g.querySelector('[data-readout-value]')).toBeNull();
    expect(g.querySelector('[data-readout-bar]')?.getAttribute('aria-hidden')).toBe('true');
    expect(within(g).getByText('Reading balance…').className).toBe('hxSrOnly');
  });

  it('a failed read: the message stands in for the label and the value; Try again calls onRetry', () => {
    const onRetry = vi.fn();
    render(<HeaderReadout label="Balance" value="$44.00" error="Balance unavailable" onRetry={onRetry} retryLabel="Try again" aria-label="Wallet balance" />);
    const g = group();
    expect(g.getAttribute('data-header-readout')).toBe('error');
    expect(within(g).getByRole('alert').textContent).toBe('Balance unavailable');
    expect(within(g).queryByText('Balance')).toBeNull();
    expect(within(g).queryByText('$44.00')).toBeNull();
    fireEvent.click(within(g).getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('while the retry runs the action is disabled and does not call again', () => {
    const onRetry = vi.fn();
    render(<HeaderReadout label="Balance" error="Balance unavailable" onRetry={onRetry} retryLabel="Try again" retrying aria-label="Wallet balance" />);
    const b = within(group()).getByRole('button', { name: 'Try again' });
    expect(b).toBeDisabled();
    fireEvent.click(b);
    expect(onRetry).not.toHaveBeenCalled();
  });

  it('a failed read without onRetry offers no retry', () => {
    render(<HeaderReadout label="Balance" error="Balance unavailable" retryLabel="Try again" aria-label="Wallet balance" />);
    expect(within(group()).getByText('Balance unavailable')).toBeTruthy();
    expect(within(group()).queryByRole('button')).toBeNull();
  });

  it('an error wins over loading: the message shows, the group is not busy', () => {
    render(<HeaderReadout label="Balance" loading error="Balance unavailable" aria-label="Wallet balance" />);
    expect(group().getAttribute('aria-busy')).toBeNull();
    expect(within(group()).getByText('Balance unavailable')).toBeTruthy();
  });
});

describe('HeaderReadout in a PageHeader', () => {
  it('stands in the actions, directly before the primary button', () => {
    const { container } = render(
      <PageHeader
        title="Plans & Billing"
        actions={<HeaderReadout label="Balance" value="$44.00" note="Top-up pending" tone="pending" aria-label="Wallet balance" />}
        primary={{ label: 'Add funds', onPress: () => undefined }}
        primaryAsFab={false}
      />,
    );
    const g = group();
    const primary = screen.getByRole('button', { name: 'Add funds' });
    // Each control has a place of its own in the row; between the two only the empty place of the page's questions.
    const place = g.closest('.row > *')!;
    const last = primary.closest('.row > *')!;
    expect(place).toHaveClass('actions');
    expect(last).toHaveClass('primary');
    expect(place.parentElement).toBe(last.parentElement);
    for (let el = place.nextElementSibling; el !== last; el = el!.nextElementSibling) expect(el).toBeEmptyDOMElement();
    expect(container.querySelector('header')?.contains(g)).toBe(true);
  });

  it('the header keeps its actions to the plate top, and where the title leaves them no room they get a line of their own', () => {
    const css = readFileSync(join(__dirname, 'PageHeader.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).toMatch(/\.actions:has\(> \[data-header-readout\]\) \{\s*align-items: flex-start;\s*\}/);
    expect(css).toMatch(/\.row\[data-crowded\] > :is\(\.actions, \.meta\) \{\s*order: 1;/);
    expect(css).toMatch(/\.row\[data-crowded\] > \.actions \{\s*min-inline-size: 0;\s*max-inline-size: 100%;\s*flex-wrap: wrap;/);
  });

  it('the plate is as tall as the button beside it on every pointer: a button height, raised to the touch size with it', () => {
    const css = readFileSync(join(__dirname, 'HeaderReadout.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const plate = /\.plate \{([^}]*)\}/.exec(css)?.[1] ?? '';
    // A kit button is max(--btn-h, --touch-min) tall (44 px on a coarse pointer). A plate left at --btn-h there is
    // shorter than Add funds, so the note under it runs into the button and the retry overflows the plate.
    expect(plate).toMatch(/\bblock-size: max\(var\(--btn-h\), var\(--touch-min\)\);/);
    expect(plate).not.toMatch(/\bblock-size: var\(--btn-h\);/);
    // The button's own rule, so the two cannot drift apart.
    const button = readFileSync(join(__dirname, '../controls/Button.module.css'), 'utf8');
    expect(button).toMatch(/min-block-size: var\(--touch-min\)/);
  });
});
