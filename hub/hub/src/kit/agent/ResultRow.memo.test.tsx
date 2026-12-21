// Vitest: the transcript draws every finished reply again while a new one streams. A finished reply's result row reads
// its site once (siteMark parses the reply), and a code block colours its code once, until the text, the host or the
// language changes.
import type * as PureMod from './Reply.pure';
import type * as HlMod from '../data/highlight';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const count = vi.hoisted(() => ({ site: 0, hl: 0 }));
vi.mock('./Reply.pure', async (orig) => {
  const real = await orig<typeof PureMod>();
  return { ...real, siteMark: (...a: Parameters<typeof real.siteMark>) => { count.site += 1; return real.siteMark(...a); } };
});
vi.mock('../data/highlight', async (orig) => {
  const real = await orig<typeof HlMod>();
  return { ...real, highlightLines: (...a: Parameters<typeof real.highlightLines>) => { count.hl += 1; return real.highlightLines(...a); } };
});
import { CodeBlock } from '../data/Ids';
import { LinkHost, type LinkHostValue } from './linkHost';
import { ResultRow } from './ResultRow';

const C = { id: 'b'.repeat(24), project: 'a'.repeat(24), name: 'atlas' };
const host: LinkHostValue = { realm: 'global', lives: C, runs: C, computers: { rows: [], complete: true, failed: false }, openHub: () => undefined };

afterEach(() => { cleanup(); count.site = 0; count.hl = 0; });

describe('a finished reply drawn again does no work again', () => {
  it('ResultRow reads the site once over five redraws; new text reads it again', () => {
    const row = (text: string) => <LinkHost value={host}><ResultRow text={text} files={2} /></LinkHost>;
    const r = render(row('Done, see the notes.'));
    for (let i = 0; i < 5; i++) r.rerender(row('Done, see the notes.'));
    expect(count.site).toBe(1);
    r.rerender(row('Done, see the other notes.'));
    expect(count.site).toBe(2);
  });
  it('CodeBlock colours its code once over five redraws; another language colours it again', () => {
    const block = (lang: 'ts' | 'js') => <CodeBlock code={'const a = 1;\nexport { a };'} lang={lang} />;
    const r = render(block('ts'));
    for (let i = 0; i < 5; i++) r.rerender(block('ts'));
    expect(count.hl).toBe(1);
    r.rerender(block('js'));
    expect(count.hl).toBe(2);
  });
});
