// How much of a section menu's item is drawn (`shown`): what a screen reader gets never changes, what is left out stands in the
// item's tip, and the item keeps its element, so a list that folds takes nobody's focus away.
// drawn: that the item keeps its element and its focus while the list folds is only known to the drawn list
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { SectionMenuItem, SectionMenuList, type SectionMenuItemProps } from './SectionMenu';

afterEach(cleanup);
const item = (p: Partial<SectionMenuItemProps> = {}) => (
  <SectionMenuList>
    <SectionMenuItem href="/files" monogram={{ name: 'MEGA', tintKey: 'k' }} summary="ada@example.com" {...(p as object)}>MEGA</SectionMenuItem>
  </SectionMenuList>
);
const link = () => screen.getByRole('link', { name: 'MEGA' });

describe('SectionMenuItem shown', () => {
  it.each(['full', 'brief', 'mark'] as const)('%s: the same name and description', (shown) => {
    render(item({ shown, tail: 'first folder', sign: { icon: 'warn', tone: 'warn' } }));
    expect(link()).toHaveAccessibleDescription('ada@example.com');
    expect(link()).toHaveAttribute('data-shown', shown);
  });

  it('draws the detail under the label, or leaves it to the tip; the quiet words at the end stand in one line alone', () => {
    const r = render(item({ shown: 'full', tail: 'first folder' }));
    expect(screen.getByText('ada@example.com')).toBeVisible();
    expect(screen.queryByText('first folder')).toBeNull();
    r.rerender(item({ shown: 'brief', tail: 'first folder' }));
    expect(screen.getByText('ada@example.com')).not.toBeVisible();
    expect(screen.getByText('first folder')).toBeVisible();
    r.rerender(item({ shown: 'mark', tail: 'first folder' }));
    expect(screen.queryByText('first folder')).toBeNull();
    expect(screen.queryByText('MEGA')).toBeNull();
  });

  it('keeps its element and its focus while the list folds and opens', () => {
    const r = render(item({ shown: 'full' }));
    const el = link();
    el.focus();
    for (const shown of ['brief', 'mark', 'full'] as const) {
      r.rerender(item({ shown }));
      expect(link()).toBe(el);
      expect(el).toHaveFocus();
    }
  });

  it('says what is not drawn in a tip on keyboard focus', async () => {
    const r = render(item({ shown: 'brief' }));
    await userEvent.tab();
    expect(await screen.findByRole('tooltip')).toHaveTextContent(/^ada@example\.com$/);
    r.unmount();
    render(item({ shown: 'mark' }));
    await userEvent.tab();
    expect(await screen.findByRole('tooltip')).toHaveTextContent(/^MEGA ada@example\.com$/);
  });

  it('has no tip where everything is drawn', async () => {
    // Two items of one name: the first is drawn whole. The tip of the second shows that a tip had the time to come.
    render(<>{item({ shown: 'full' })}{item({ shown: 'mark' })}</>);
    const [whole, mark] = screen.getAllByRole('link', { name: 'MEGA' });
    await userEvent.tab();
    expect(whole).toHaveFocus();
    act(() => mark!.focus());
    expect(await screen.findByRole('tooltip')).toHaveTextContent(/^MEGA ada@example\.com$/);
    act(() => whole!.focus());
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
  });

  it('has an arrow at its end where the list says every row leads on, and never in a folded one', () => {
    const arrow = () => link().lastElementChild?.matches('svg[data-icon-mirror]') === true;
    const r = render(item({ shown: 'full' }));
    expect(arrow()).toBe(false);
    r.rerender(item({ shown: 'full', chevron: 'always', sign: { icon: 'warn' } }));
    expect(arrow()).toBe(true);
    r.rerender(item({ shown: 'mark', chevron: 'always' }));
    expect(arrow()).toBe(false);
    r.rerender(item({ shown: 'full', current: true }));
    expect(arrow()).toBe(true);
    r.rerender(item({ shown: 'full', current: true, chevron: false }));
    expect(arrow()).toBe(false);
  });

  it('is as before for a caller that gives none of it', () => {
    render(<SectionMenuItem href="/x" icon="home" summary="line">Home</SectionMenuItem>);
    const el = screen.getByRole('link', { name: 'Home' });
    expect(el).not.toHaveAttribute('data-shown');
    expect(screen.getByText('line')).toBeVisible();
  });
});
