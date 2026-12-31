// A Widget with `fit` is as high as its content (a one-line handoff card); without it the body keeps its
// usual minimum height above the phone tier. Pages ask for it instead of reaching into the card (layout.cssReach).
import { render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Widget } from './Layouts';

const css = readFileSync(join(__dirname, 'Layouts.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (sel: string) => css.match(new RegExp(`^${sel.replace(/\./g, '\\.')} \\{([^}]*)\\}`, 'm'))?.[1] ?? '';
const body = () => document.querySelector('section > div:last-child')!;

describe('Widget fit', () => {
  it('keeps the usual body without fit', () => {
    render(<Widget>x</Widget>);
    expect(body().className).not.toMatch(/widgetFit/);
  });

  it('marks the body with fit', () => {
    render(<Widget fit>x</Widget>);
    expect(body().className).toMatch(/widgetFit/);
  });

  it('drops the minimum height for a fitted body', () => {
    expect(rule('.widgetFit')).toMatch(/min-height:\s*0;/);
  });
});

// A tall card shows all its content even on a wide page.
describe('Widget tall', () => {
  it('marks the body only when tall is set', () => {
    render(<Widget>x</Widget>);
    expect(body().className).not.toMatch(/widgetTall/);
    document.body.innerHTML = '';
    render(<Widget tall>x</Widget>);
    expect(body().className).toMatch(/widgetTall/);
  });

  it('lets tall widget actions wrap while wide dashboard rows stay level', () => {
    render(<Widget tall title="Accounts" actions={<button type="button">Add account</button>}>Connections</Widget>);
    const header = body().previousElementSibling!;
    expect(header.className).toMatch(/widgetHead/);
    expect(header.querySelector('button')).toHaveTextContent('Add account');
    expect(rule('.widgetHead')).toMatch(/flex-wrap:\s*nowrap;/);
    expect(css).toMatch(/\.widgetHead:has\(\+ \.widgetTall\)\s*\{\s*flex-wrap:\s*wrap;/);
    expect(css).toMatch(/\.widgetHead:has\(\+ \.widgetTall\) \.widgetTitle\s*\{\s*white-space:\s*normal;/);
    // On a phone its actions go under the heading too: the one-line grid there would leave the heading no width.
    expect(css.indexOf('.widgetHead:has(> .panelActions):has(+ .widgetTall) {\n    display: flex;')).toBeGreaterThan(css.indexOf('.widgetHead:has(> .widgetMenu, > .panelActions) {\n    display: grid;'));
  });

  it('lifts the height cap, after the rule that sets it', () => {
    expect(rule('.widgetBody')).toMatch(/max-height:\s*360px;/);
    expect(rule('.widgetTall')).toMatch(/max-block-size:\s*none;/);
    expect(css.indexOf('.widgetTall {')).toBeGreaterThan(css.indexOf('.widgetBody {'));
  });
});
