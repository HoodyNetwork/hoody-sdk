// QrPanel's Open opens only an absolute http(s) address (webAddress), as the kit Link does: any other url ('//host', another
// scheme, a relative path) leaves Open disabled and opens nothing.
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QrPanel } from './Qr';
import strings from './strings.en.json';

afterEach(() => vi.restoreAllMocks());

const panel = (url: string) => render(<QrPanel url={url} name="Terminal" secret={false} revealed onRevealedChange={() => {}} onClose={() => {}} />);
const openButton = () => screen.getByRole('button', { name: strings['qr.open'] });

describe('QrPanel: Open', () => {
  it('opens an https address in a new tab without opener', () => {
    const opened = vi.spyOn(window, 'open').mockImplementation(() => null);
    panel('https://quiet-owl-01.example/');
    expect(openButton()).toBeEnabled();
    fireEvent.click(openButton());
    expect(opened).toHaveBeenCalledWith('https://quiet-owl-01.example/', '_blank', 'noopener,noreferrer');
  });

  it.each(['//evil.example/phish', 'javascript:alert(1)', 'hoody://x', '/computers', ' https://a.example/'])('%j: Open is disabled and opens nothing', (url) => {
    const opened = vi.spyOn(window, 'open').mockImplementation(() => null);
    panel(url);
    expect(openButton()).toBeDisabled();
    fireEvent.click(openButton());
    expect(opened).not.toHaveBeenCalled();
  });
});
