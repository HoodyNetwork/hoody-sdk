// ExtLink showHost: an address masked for an id outside its host shows where it goes (`https://<host>/••••`), on screen
// and in its accessible name; an address whose host is the secret part still shows only the scheme and bullets.
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { CopyField } from '../index';
import { ExtLink, resetExtLinkNotes } from './Link';
import { hostLabel } from './Link.pure';

const ID = '0123456789abcdef01234567';
const IN_PATH = `https://shop.example.test/track/${ID}`;
const IN_HOST = `https://${ID}.apps.example.test/x`;

beforeEach(() => resetExtLinkNotes());

describe('hostLabel', () => {
  it('shows the parsed host before the bullets, and only the scheme when the host holds the id', () => {
    expect(hostLabel(IN_PATH)).toBe('https://shop.example.test/••••');
    expect(hostLabel('http://user:pw@shop.example.test:8080/a/' + ID)).toBe('http://shop.example.test:8080/••••');
    expect(hostLabel(IN_HOST)).toBe('https://••••');
    expect(hostLabel(`https://sh‮op.example.test/${ID}`)).not.toMatch(/‮/);
  });
});

describe('ExtLink showHost', () => {
  it('a masked address shows its host on screen and in its name, never the id', () => {
    render(<ExtLink url={IN_PATH} showHost />);
    const b = screen.getByRole('button', { name: /shop\.example\.test/ });
    expect(b.textContent).toContain('https://shop.example.test/••••');
    expect(b.getAttribute('aria-label')).toContain('https://shop.example.test/••••');
    expect(document.body.innerHTML).not.toContain(ID);
    expect(b.getAttribute('href')).toBeNull();
  });

  it('without the option the mask stays scheme and bullets', () => {
    render(<ExtLink url={IN_PATH} />);
    expect(screen.getByRole('button').textContent).toContain('https://••••');
    expect(document.body.innerHTML).not.toContain('shop.example.test');
  });

  it('an address whose host is the secret part shows no host even when asked', () => {
    render(<ExtLink url={IN_HOST} showHost />);
    expect(screen.getByRole('button').textContent).toContain('https://••••');
    expect(document.body.innerHTML).not.toContain('apps.example.test');
    expect(document.body.innerHTML).not.toContain(ID);
  });

  it('CopyField passes it on', () => {
    render(<CopyField label="Link" value={IN_PATH} showHost noCopy />);
    expect(screen.getByRole('button', { name: /shop\.example\.test/ }).textContent).toContain('https://shop.example.test/••••');
    expect(document.body.innerHTML).not.toContain(ID);
  });
});
