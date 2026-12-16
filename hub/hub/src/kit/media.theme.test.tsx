// useDocumentTheme: the theme the page is drawn in, from <html data-hx-theme>, followed as it changes (a pinned theme,
// the device's switch). A notice picture with a dark variant draws the one for this theme (one <img>, one fetch).
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useDocumentTheme } from './media';
import { useDocumentTheme as fromBarrel } from './index';

function Shown() {
  return <span data-testid="theme">{useDocumentTheme()}</span>;
}
const html = document.documentElement;
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

afterEach(() => {
  html.removeAttribute('data-hx-theme');
});

describe('useDocumentTheme', () => {
  it('reads the drawn theme, light unless it says dark', () => {
    html.setAttribute('data-hx-theme', 'dark');
    const { unmount } = render(<Shown />);
    expect(screen.getByTestId('theme').textContent).toBe('dark');
    unmount();
    html.setAttribute('data-hx-theme', 'light');
    render(<Shown />);
    expect(screen.getByTestId('theme').textContent).toBe('light');
  });

  it('follows the attribute as it changes, both ways', async () => {
    html.setAttribute('data-hx-theme', 'light');
    render(<Shown />);
    html.setAttribute('data-hx-theme', 'dark');
    await flush();
    expect(screen.getByTestId('theme').textContent).toBe('dark');
    html.setAttribute('data-hx-theme', 'light');
    await flush();
    expect(screen.getByTestId('theme').textContent).toBe('light');
    html.removeAttribute('data-hx-theme');
    await flush();
    expect(screen.getByTestId('theme').textContent).toBe('light');
  });

  it('is the kit barrel export', () => {
    expect(fromBarrel).toBe(useDocumentTheme);
  });
});
