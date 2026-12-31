// The designer's gallery tab (themeDesigner.tsx): nothing while the build flag is off; with it on, the real entry opens
// the real panel over a canned session, and a send shows the first worked example's card with its layout summary.
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ThemeDesignerTab from './themeDesigner';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe('the designer gallery tab', () => {
  it('draws nothing while __HUB_DESIGNER__ is off', () => {
    vi.stubGlobal('__HUB_DESIGNER__', false);
    const { container } = render(<ThemeDesignerTab />);
    expect(container.textContent).toBe('');
  });

  it('with the flag on: the entry, the panel, and a card that says what the layout changes', async () => {
    vi.stubGlobal('__HUB_DESIGNER__', true);
    const user = userEvent.setup();
    render(<ThemeDesignerTab />);
    await user.click(screen.getByRole('button', { name: 'Make with AI' }));
    await user.click(await screen.findByRole('button', { name: /Model/ }));
    await user.click(screen.getByRole('option', { name: 'gallery/designer' }));
    await user.type(screen.getByRole('textbox', { name: /What would you like to change/ }), 'two columns on Home');
    await user.click(screen.getByRole('button', { name: 'Create draft' }));
    const card = await screen.findByText('Two by two', undefined, { timeout: 3000 });
    expect(card).toBeTruthy();
    for (const text of ['Compared with Hoody\'s standard layout', 'AI & Bots: cards in a dense grid', 'AI & Bots: 2 columns', 'AI & Bots: one part resized', 'AI & Bots: parts in a new order', 'AI & Bots: one screen arranged']) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    await act(async () => undefined);
  });
});
