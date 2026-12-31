// Every sign name has a drawing of the one hand, and a name without one never stops a page: an empty box of the same size stands there.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Icon, PxIcon } from './icons';
import { PixelSign, type PixelSignName } from './PixelSign';
import { hasAction, hasSign } from './pro/HandSign';
import { handOf, SIGN_FOR, SIGN_NAMES } from './pro/signs/names';
import { marks } from './signMarks';

const SRC = join(import.meta.dirname, '..');
const names: readonly string[] = [...SIGN_NAMES, ...Object.keys(marks)];

/** The sign names written in a source file that draws signs: on the tag, and in the `sign`, `pixel` and `picture` of what draws one. */
function namesIn(text: string): string[] {
  if (!text.includes('PixelSign')) return [];
  const found: string[] = [];
  for (const [, plain, code = ''] of text.matchAll(/<PixelSign\b[^>]*?\bname=(?:"([^"]+)"|\{([^}]*)\})/g)) {
    if (plain) found.push(plain);
    for (const [, name] of code.matchAll(/(?:^|[?:])\s*'([\w-]+)'/g)) found.push(name!);
  }
  for (const [, name] of text.matchAll(/\b(?:sign|pixel|picture)(?:=|: )["']([a-z][\w-]*)["']/g)) found.push(name!);
  return found;
}

const look = (skin?: string) => { if (skin) document.documentElement.setAttribute('data-hx-skin', skin); };
const svgOf = (ui: React.ReactElement) => render(ui).container.querySelector('svg')!;
afterEach(() => { cleanup(); document.documentElement.removeAttribute('data-hx-skin'); });

describe('every sign', () => {
  it('has a drawing', () => {
    expect(SIGN_NAMES.filter((name) => !hasSign(handOf(name)) && !hasAction(handOf(name)))).toEqual([]);
    expect(Object.keys(SIGN_FOR).filter((name) => !names.includes(name))).toEqual([]);
  });
  it('every name a source file uses is a sign', () => {
    const used = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.tsx?$/.test(file) && !/\.(?:test|spec|scenario)\./.test(file))
      .flatMap((file) => namesIn(readFileSync(join(SRC, file), 'utf8')).map((name) => ({ file, name })));
    expect(used.length).toBeGreaterThan(100);
    expect(used.filter(({ name }) => !names.includes(name))).toEqual([]);
  });
  it('the marks of others stay their own', () => {
    for (const name of ['star', 'telegram', 'x-k'] as const) {
      const { container, unmount } = render(<PixelSign name={name} />);
      expect(container.querySelector('path')?.getAttribute('d')).toBe(marks[name].d);
      unmount();
    }
  });
  it('a name without a drawing is an empty box of the same size, no error', () => {
    for (const name of ['no-such-sign', 'constructor']) {
      const svg = render(<PixelSign name={name as PixelSignName} size={24} />).container.querySelector('svg');
      expect([svg?.getAttribute('width'), svg?.getAttribute('height'), svg?.childElementCount]).toEqual(['24', '24', 0]);
      cleanup();
    }
  });
});

describe.each([undefined, 'objects', 'precise', 'ink', 'tonal'])('look %s', (skin) => {
  it('an action is drawn on a grid of 16', () => {
    look(skin);
    expect(svgOf(<Icon name="copy" />)).toHaveAttribute('viewBox', '0 0 16 16');
  });
  it('a thing gets its few parts beside words and its full drawing at 20 px', () => {
    look(skin);
    expect(svgOf(<Icon name="computer" />)).toHaveAttribute('viewBox', '0 0 16 16');
    cleanup();
    expect(svgOf(<Icon name="computer" size="lg" />)).toHaveAttribute('viewBox', '0 0 24 24');
  });
  it.each(['plus', 'external', 'check', 'mic', 'dollar'] as const)('the end of a button, %s: 14 px', (name) => {
    look(skin);
    const end = svgOf(<PxIcon name={name} />);
    expect([end.getAttribute('viewBox'), end.getAttribute('width'), end.getAttribute('height')]).toEqual(['0 0 16 16', '14', '14']);
    expect(end).toHaveAttribute('data-px', name);
    expect(end.querySelector('path')).not.toBeNull();
  });
});
