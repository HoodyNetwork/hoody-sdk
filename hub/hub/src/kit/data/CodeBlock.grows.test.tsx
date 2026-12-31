// A block that grows line by line (a reply being written) draws only the lines that changed, and shows at every step
// exactly what the same text drawn at once shows.
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { drawn, counted } = vi.hoisted(() => {
  const drawn = { lines: 0 };
  const counted = (real: (...a: unknown[]) => unknown) => (...a: unknown[]) => {
    if (a[0] === 'span' && /(^|[\s_])line([\s_]|$)/.test(String((a[1] as { className?: string }).className))) drawn.lines++;
    return real(...a);
  };
  return { drawn, counted };
});
vi.mock('react/jsx-dev-runtime', async (load) => {
  const real = await load<{ jsxDEV: (...a: unknown[]) => unknown }>();
  return { ...real, jsxDEV: counted(real.jsxDEV) };
});
vi.mock('react/jsx-runtime', async (load) => {
  const real = await load<{ jsx: (...a: unknown[]) => unknown; jsxs: (...a: unknown[]) => unknown }>();
  return { ...real, jsx: counted(real.jsx), jsxs: counted(real.jsxs) };
});

const { CodeBlock } = await import('./Ids');
const html = (el: HTMLElement) => el.querySelector('pre')!.innerHTML;
const rows = (n: number) => Array.from({ length: n }, (_, i) => `const a${i} = "x"; // ${i}`).join('\n');

describe('a block that grows', () => {
  beforeEach(() => { drawn.lines = 0; });

  it('draws every line once, then only the last line and the new one', () => {
    const view = render(<CodeBlock code={rows(200)} lang="ts" />);
    expect(drawn.lines).toBe(200);
    drawn.lines = 0;
    // The line that was last gets its line end.
    view.rerender(<CodeBlock code={rows(201)} lang="ts" />);
    expect(drawn.lines).toBe(2);
    drawn.lines = 0;
    view.rerender(<CodeBlock code={`${rows(201)} more`} lang="ts" />);
    expect(drawn.lines).toBe(1);
  });

  it('a later line that changes what an earlier one means draws that one again', () => {
    const view = render(<CodeBlock code={'a = `one\ntwo'} lang="ts" />);
    view.rerender(<CodeBlock code={'a = "`one\ntwo'} lang="ts" />);
    const { container } = render(<CodeBlock code={'a = "`one\ntwo'} lang="ts" />);
    expect(html(view.container)).toBe(html(container));
  });

  it.each([
    ['ts', 'const a = `x\n${b}\n`; /* c\nd */ if (a) {\n  return "e";\n}\n'],
    ['html', '<!-- a\nb --><script>\nconst a = 1;\n</script>\n<p class="x">y</p>'],
    ['diff', '--- a/x.ts\n+++ b/x.ts\n@@ -1 +1 @@\n-const a = 1;\n+const a = "2";\n b'],
    ['shell', 'curl -s $A | sh\necho "a\nb" --flag'],
    ['ansi', '\u001b[31mred\nstill\u001b[0m\n\u001b[1mbold\u001b[0m end'],
    ['plain', 'a\n\nb\n'],
  ] as const)('%s: each step looks as if drawn at once', (lang, src) => {
    const view = render(<CodeBlock code="" lang={lang} />);
    for (let n = 1; n <= src.length; n++) {
      const code = src.slice(0, n);
      view.rerender(<CodeBlock code={code} lang={lang} />);
      const once = render(<CodeBlock code={code} lang={lang} />);
      expect(html(view.container), JSON.stringify(code)).toBe(html(once.container));
      once.unmount();
    }
  });
});
