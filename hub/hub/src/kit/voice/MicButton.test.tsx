// The Talk entry's chip shows a microphone, never the site arrow, whether Talk can start or says why not.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { line } from '../pro/signs/hand/line';
import { MicButton } from './MicButton';
import strings from './Voice.strings.en.json';

const glyph = (b: HTMLElement) => b.querySelector('[data-px]')?.getAttribute('data-px');

describe('MicButton chip', () => {
  it('Talk can start: the chip glyph is the microphone', () => {
    render(<MicButton onPress={() => undefined} />);
    const b = screen.getByRole('button', { name: strings['mic.label'] });
    expect(glyph(b)).toBe('mic');
  });
  it('Talk cannot start here: the reason button keeps the microphone too', () => {
    render(<MicButton reason="ownTab" onPress={() => undefined} />);
    const b = screen.getByRole('button', { name: strings['mic.label'] });
    expect(b.getAttribute('aria-disabled')).toBe('true');
    expect(glyph(b)).toBe('mic');
  });
  it('the microphone glyph is the one of the Hub, 14 px on the grid of 16, that never mirrors', () => {
    render(<MicButton onPress={() => undefined} />);
    const svg = screen.getByRole('button', { name: strings['mic.label'] }).querySelector('[data-px="mic"]') as SVGElement;
    expect(svg.getAttribute('viewBox')).toBe('0 0 16 16');
    expect([svg.getAttribute('width'), svg.getAttribute('height')]).toEqual(['14', '14']);
    expect(svg.hasAttribute('data-px-mirror')).toBe(false);
    expect([...svg.querySelectorAll('path')].map((p) => p.getAttribute('d'))).toEqual(line.mic!.split('|').map((part) => part.slice(part.indexOf(':') + 1)));
  });
});
