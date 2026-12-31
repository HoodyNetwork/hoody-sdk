// Vitest: the visitor address with its country flag (parts/IpBadge.tsx): known countries show IP + flag (without
// repeating the 2-letter code), and an address the platform does not know stands cleanly alone.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@app/testing';
import { IpBadge } from './IpBadge';
import strings from '../strings.en.json';

const table = strings as Record<string, string>;
const t = ((k: string, o?: Record<string, unknown>) => (table[k] ?? k).replace(/\{\{(\w+)\}\}/g, (_, x: string) => String(o?.[x] ?? ''))) as never;

const badge = (c: HTMLElement) => c.firstElementChild as HTMLElement;

describe('IpBadge', () => {
  afterEach(cleanup);

  it('a known country: the address followed by its flag, with no repeated 2-letter code', () => {
    const { container } = render(<IpBadge t={t} ip="8.8.8.8" geo={{ s: 'known', ip: '8.8.8.8', country: 'US' }} />);
    const root = badge(container);
    const [text, flag] = Array.from(root.children) as HTMLElement[];
    expect(text?.textContent).toBe('8.8.8.8');
    expect(flag?.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe('From United States');
    expect(flag?.textContent).toBe('🇺🇸');
    expect(root.textContent).toBe('8.8.8.8\u00a0🇺🇸');
    expect(root.textContent).not.toContain('US');
    expect(root.children).toHaveLength(2);
  });

  it('a lookup still out: the address stands alone with no flag or code', () => {
    const { container } = render(<IpBadge t={t} ip="8.8.8.8" geo={{ s: 'pending' }} />);
    const root = badge(container);
    expect(root.getAttribute('data-geo')).toBe('pending');
    expect(root.textContent).toBe('8.8.8.8');
    expect(root.children).toHaveLength(1);
  });

  it('a country the platform does not hold says so on hover; the address stands alone', () => {
    const { container } = render(<IpBadge t={t} ip="8.8.4.4" geo={{ s: 'unknown' }} />);
    const root = badge(container);
    const text = root.firstElementChild as HTMLElement;
    expect(text.textContent).toBe('8.8.4.4');
    expect(text.getAttribute('title')).toBe('Country unknown');
    expect(root.children).toHaveLength(1);
  });

  it('an address that is never looked up (private, IPv6, text) is shown as it is, with no hover claim about its country', () => {
    const { container } = render(<IpBadge t={t} ip="10.0.0.5" geo={{ s: 'skip' }} />);
    const root = badge(container);
    const text = root.firstElementChild as HTMLElement;
    expect(text.textContent).toBe('10.0.0.5');
    expect(text.hasAttribute('title')).toBe(false);
    expect(root.children).toHaveLength(1);
  });
});
