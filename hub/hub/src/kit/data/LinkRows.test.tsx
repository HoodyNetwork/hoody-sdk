// LinkRows: a named list; the whole row is one link, named by its words and its note; icons are decoration. Tokens only.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { boot } from '@core/test/env';
import { LinkRows } from './LinkRows';

const css = readFileSync(join(__dirname, 'LinkRows.module.css'), 'utf8');

beforeEach(() => {
  boot();
});

describe('LinkRows', () => {
  it('is a list named by its label; each row holds one link, which is the whole row', () => {
    render(
      <LinkRows
        label="First steps"
        rows={[
          { id: 'chat', icon: 'message', label: 'Connect a Bot', note: 'Telegram or Slack', href: '/bots' },
          { id: 'guide', icon: 'guide', label: 'Read the Guide', href: '/guide' },
          { id: 'key', icon: 'key', label: 'Create an API key', href: '/keys' },
        ]}
      />,
    );
    const list = screen.getByRole('list', { name: 'First steps' });
    const items = within(list).getAllByRole('listitem');
    expect(items.map((i) => i.children.length)).toEqual([1, 1, 1]);
    // The words and the note are read apart, never glued together.
    const chat = within(items[0]!).getByRole('link', { name: 'Connect a Bot Telegram or Slack' });
    expect(chat).toHaveAttribute('href', expect.stringMatching(/\/bots$/));
    expect(items[0]!.firstElementChild).toBe(chat);
    expect(within(items[1]!).getByRole('link', { name: 'Read the Guide' })).toBeTruthy();
    // Two columns: both filled, and the odd last row over both. Three rows may stand side by side.
    expect(list.style.getPropertyValue('--link-rows-half')).toBe('1');
    expect(items.map((i) => i.hasAttribute('data-last-odd'))).toEqual([false, false, true]);
    expect(list).toHaveAttribute('data-link-rows', 'three');
  });

  it('an even list fills both columns, no row over them; one row alone is a column', () => {
    const row = (id: string) => ({ id, icon: 'guide' as const, label: id, href: `/${id}` });
    const { rerender } = render(<LinkRows label="Places" rows={['a', 'b', 'c', 'd'].map(row)} />);
    const list = screen.getByRole('list', { name: 'Places' });
    expect(list.style.getPropertyValue('--link-rows-half')).toBe('2');
    expect(list.querySelector('[data-last-odd]')).toBeNull();
    expect(list).toHaveAttribute('data-link-rows', '');
    rerender(<LinkRows label="Places" rows={[row('a')]} />);
    expect(list.style.getPropertyValue('--link-rows-half')).toBe('1');
  });

  it('CSS: one column, then two filled downwards; a finger-sized row; tokens only', () => {
    expect(css).toMatch(/list-style: none;/);
    expect(css).toMatch(/min-block-size: var\(--touch-min\);/);
    expect(css).toMatch(/@container link-rows \(width >= 720px\)[\s\S]*grid-auto-flow: column;/);
    expect(css).toMatch(/@container link-rows \(width >= 960px\)[\s\S]*repeat\(3, minmax\(0, 1fr\)\)/);
    // No raw px (the container widths aside) or colour values.
    expect(css.replace(/\(width >= (720|960)px\)/g, '')).not.toMatch(/\d+px|#[0-9a-f]{3,6}\b|rgb\(/i);
  });
});
