// Every program of the library has its maker's logo here, or a row "none" that says why. A program added without either
// fails this test. The logo files are pictures only: no script, no link to outside, small.
// drawn: which pictures AppLogo puts on the page, and that no letter is left, shows only in what it draws
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import library from '../github/library.json';
import { AppLogo } from '../shelf/AppLogo';
import { hasLogo, markOf } from '../shelf/things';
import list from './list.json';

const HERE = import.meta.dirname;
type Row = { file: string; dark?: string; plate?: string; also?: string[] };
const rows = Object.entries({ ...list.logos, ...list.services } as Record<string, Row>);
const none = list.none as Record<string, string>;
const files = readdirSync(HERE).filter((f) => /\.(svg|webp)$/.test(f));

describe('the logos of the programs', () => {
  it('has a logo, or a reason why not, for every program of the library', () => {
    expect(library.programs.filter((p) => !hasLogo(p.id) && !none[p.id]?.trim()).map((p) => p.name)).toEqual([]);
    // By its name too: some lists know nothing else.
    expect(library.programs.filter((p) => !hasLogo(p.name) && !none[p.id]).map((p) => p.name)).toEqual([]);
    expect(Object.keys(none).filter((id) => hasLogo(id) || !library.programs.some((p) => p.id === id))).toEqual([]);
  });

  it('gives a program its own logo, never the one of another', () => {
    for (const p of library.programs) if (!none[p.id]) expect(markOf(p.name), p.name).toEqual(markOf(p.id));
  });

  it('has exactly the files its list names', () => {
    expect(files.sort()).toEqual(rows.flatMap(([id, r]) => [`${id}.${r.file}`, ...(r.dark && r.dark !== 'white' && r.dark !== 'invert' ? [`${id}.dark.${r.dark}`] : [])]).sort());
  });

  it('keeps each file small and only a picture', () => {
    for (const f of files) {
      expect(statSync(join(HERE, f)).size, f).toBeLessThan(6_000);
      if (!f.endsWith('.svg')) continue;
      const text = readFileSync(join(HERE, f), 'utf8');
      expect(text, f).toMatch(/^<svg [^>]*viewBox=/);
      expect(text, f).not.toMatch(/<(script|foreignObject|image|iframe|a|animate|set)\b|\son\w+=|javascript:|data:|@import|<!|href="(?!#)|url\((?!["']?#)/i);
    }
    expect(files.reduce((sum, f) => sum + statSync(join(HERE, f)).size, 0)).toBeLessThan(256_000); // all of them stand in the one-file Hub
  });

  it('names a source for every logo', () => {
    const sources = readFileSync(join(HERE, 'SOURCES.md'), 'utf8').split('\n').filter((l) => /^\| .+ \| https:\/\/\S+ \| .+ \|$/.test(l));
    expect(sources.length).toBeGreaterThanOrEqual(rows.length);
  });

  it('draws the logo, both versions where there are two, one where the style makes the other, and one calm sign for a program without one, never a letter', () => {
    const trello = render(<AppLogo names={['trello']} size={32} />).container;
    expect([...trello.querySelectorAll('img')].map((i) => i.dataset.on)).toEqual(['light', 'dark']);
    const dify = render(<AppLogo names={['dify']} size={32} />).container;
    expect(dify.querySelectorAll('img')).toHaveLength(1);
    expect(dify.querySelector('[data-made="white"]')).not.toBeNull();
    const other = render(<AppLogo names={['lazygit']} size={32} />).container;
    expect(other.querySelector('img')).toBeNull();
    expect(other.textContent).toBe('');
    expect(other.innerHTML).toBe(render(<AppLogo names={['someone/their-program']} size={32} />).container.innerHTML);
  });
});
