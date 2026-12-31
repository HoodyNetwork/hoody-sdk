// Code in the terminal: every language of the kit CodeBlock is drawn in more than one colour with its text whole, a diff
// keeps the colour of its signs and reads the code behind them, and a read-only CodeEditor has the same colours.
// drawn: the colours of a terminal are in its cells, and only a drawn frame has cells to read
import { expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { Box, FocusRoot } from '../../term/prim';
import { drawTest } from '../../term/prim/testing';
import { CodeEditor, EDITOR_COLOUR_MAX } from '../forms/CodeEditor';
import { CODE_SAMPLES } from '../gallery/codeSamples';
import { routed } from '../layouts/termHarness';
import { CodeBlock } from './Ids';

interface Span { text: string; fg: { r: number; g: number; b: number } }
const colourOf = (x: Span) => [x.fg.r, x.fg.g, x.fg.b].map((n) => n.toFixed(2)).join(' ');

async function spansOf(node: ReactNode) {
  const t = await drawTest(<FocusRoot><Box dir="column">{node}</Box></FocusRoot>, { width: 120, height: 30 });
  await t.settle();
  const frame = t.captureCharFrame();
  const spans = (t.captureSpans().lines as unknown as { spans: Span[] }[]).flatMap((l) => l.spans).filter((x) => x.text.trim() !== '');
  t.renderer.destroy();
  return { frame, spans };
}
const inkOf = (spans: Span[], text: string) => {
  const hit = spans.find((x) => x.text.trim() === text);
  expect(hit, `"${text}" is drawn by itself`).toBeDefined();
  return colourOf(hit!);
};

for (const { name, lang, code } of CODE_SAMPLES) {
  test(`${name}: coloured, the text whole`, async () => {
    const { frame, spans } = await spansOf(<CodeBlock code={code} lang={lang} />);
    for (const line of code.split('\n')) expect(frame).toContain(line.replace(/\t/g, '').trim());
    const plain = await spansOf(<CodeBlock code={code} lang="plain" />);
    expect(new Set(spans.map(colourOf)).size).toBeGreaterThan(new Set(plain.spans.map(colourOf)).size);
  });
}

test('a diff: the signs in the colours of the change, the code in its own', async () => {
  const { spans } = await spansOf(<CodeBlock code={'-const a = 1;\n+const a = 2;'} lang="diff" diffOf="ts" />);
  expect(inkOf(spans, '-')).not.toBe(inkOf(spans, '+'));
  const words = spans.filter((x) => x.text.trim() === 'const');
  expect(words).toHaveLength(2);
  expect(colourOf(words[0]!)).toBe(colourOf(words[1]!));
  expect(colourOf(words[0]!)).not.toBe(inkOf(spans, '-'));
});

test('a read-only CodeEditor has the colours of its language', async () => {
  const code = 'const a = "x"; // note';
  const draw = async (lang?: 'ts') => {
    const t = await drawTest(routed(() => <CodeEditor value={code} onChange={() => undefined} label="Script" readOnly {...(lang ? { lang } : {})} />).element, { width: 80, height: 12 });
    await t.settle();
    const frame = t.captureCharFrame();
    const spans = (t.captureSpans().lines as unknown as { spans: Span[] }[]).flatMap((l) => l.spans);
    t.renderer.destroy();
    return { frame, spans };
  };
  const coloured = await draw('ts');
  expect(coloured.frame).toContain(code);
  expect(inkOf(coloured.spans, '"x"')).not.toBe(inkOf(coloured.spans, 'const'));
  expect((await draw()).spans.some((x) => x.text.trim() === '"x"')).toBe(false);
});

test('a read-only CodeEditor above the bound is plain and says so', async () => {
  const draw = async (n: number) => {
    const t = await drawTest(routed(() => <CodeEditor value={`"${'x'.repeat(n - 2)}"`} onChange={() => undefined} label="Script" readOnly lang="ts" />).element, { width: 2000, height: 60 });
    await t.settle();
    const frame = t.captureCharFrame();
    t.renderer.destroy();
    return frame;
  };
  expect(await draw(EDITOR_COLOUR_MAX + 1)).toContain('Too large for colors');
  expect(await draw(EDITOR_COLOUR_MAX)).not.toContain('Too large for colors');
});
