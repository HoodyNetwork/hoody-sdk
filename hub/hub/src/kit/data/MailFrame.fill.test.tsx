// MailFrame fills the reader: the framed view (minting, loading, loaded) asks the DetailPage it is in for the free height
// (data-detail-fill), and the frame takes all of the paper with no percentage height, never under 320 px. A failed link,
// a text-only email and the one-file Hub's text part keep their own height. The DetailPage side is opt-in: the pane's
// body grows only when a part asks, so no other page's layout changes.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';

const standalone = vi.hoisted(() => ({ on: false }));
vi.mock('@core', async (orig) => ({ ...(await orig<typeof Core>()), isStandalone: () => standalone.on }));

import { MailFrame } from './MailFrame';

const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const frameCss = strip(readFileSync(join(import.meta.dirname, 'MailFrame.module.css'), 'utf8'));
const layoutCss = strip(readFileSync(join(import.meta.dirname, '../layouts/Layouts.module.css'), 'utf8'));
const ruleOf = (css: string, sel: string) =>
  new RegExp(`(?:^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? null;
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const mint = () => Promise.resolve('https://api.example.test/mail/render/1');
const root = () => document.querySelector('[data-mail-frame]');

beforeEach(() => { standalone.on = false; });
afterEach(() => { cleanup(); });

describe('MailFrame takes the reader\'s free height', () => {
  it('the framed view asks for the free height while it makes the link and while it loads', async () => {
    render(<MailFrame mint={() => new Promise<string>(() => undefined)} title="Your order" />);
    expect(root()?.getAttribute('data-mail-frame')).toBe('minting');
    expect(root()?.hasAttribute('data-detail-fill')).toBe(true);
    cleanup();
    render(<MailFrame mint={mint} title="Your order" />);
    await flush();
    expect(root()?.getAttribute('data-mail-frame')).toBe('loading');
    expect(root()?.hasAttribute('data-detail-fill')).toBe(true);
  });

  it('a failed link, a text-only email and the one-file Hub\'s text part keep their own height', async () => {
    render(<MailFrame mint={() => Promise.reject(new Error('no link'))} title="Your order" />);
    await flush();
    expect(root()?.getAttribute('data-mail-frame')).toBe('failed');
    expect(document.querySelector('[data-detail-fill]')).toBeNull();
    cleanup();
    render(<MailFrame mint={mint} title="Your order" text="Hello Ada" plain />);
    expect(root()?.getAttribute('data-mail-frame')).toBe('plain');
    expect(document.querySelector('[data-detail-fill]')).toBeNull();
    cleanup();
    standalone.on = true;
    render(<MailFrame mint={mint} title="Your order" text="Hello Ada" />);
    expect(root()?.getAttribute('data-mail-frame')).toBe('text');
    expect(document.querySelector('[data-detail-fill]')).toBeNull();
  });

  it('the frame takes the whole paper as a flex item, never under 320 px, with no percentage height', () => {
    const paper = ruleOf(frameCss, '.paper');
    expect(paper).toMatch(/display:\s*flex;/);
    expect(paper).toMatch(/flex-direction:\s*column;/);
    expect(paper).toMatch(/min-block-size:\s*320px;/);
    const frame = ruleOf(frameCss, '.frame');
    expect(frame).toMatch(/flex:\s*1 1 auto;/);
    expect(frame).toMatch(/min-block-size:\s*320px;/);
    expect(frame).not.toMatch(/block-size:\s*100%/);
    // The root's height comes from the flex column it is in: a percentage there would be the whole column's height.
    expect(ruleOf(frameCss, '.root')).not.toMatch(/block-size:\s*100%/);
  });

  it('a DetailPage grows its pane body only when a part asks (opt-in) or it ends in questions, and the parts down to it grow', () => {
    // The pane body itself stays a plain block: other pages' panes are unchanged.
    expect(ruleOf(layoutCss, '.paneBody')).not.toMatch(/display|flex/);
    const asked = ruleOf(layoutCss, '.paneBody:has([data-detail-fill]),\n.paneBody:has(.faq)');
    expect(asked).toMatch(/display:\s*flex;/);
    expect(asked).toMatch(/flex:\s*1 0 auto;/);
    expect(asked).toMatch(/flex-direction:\s*column;/);
    expect(ruleOf(layoutCss, '.detailMain :has([data-detail-fill]),\n.detailMain [data-detail-fill]')).toMatch(/flex:\s*1 0 auto;/);
  });
});
