// build-single-assemble.ts: a worklet's code reaches its blob URL unchanged, whatever replacement-pattern text it holds; a
// text of the bundle that would end or open something for the HTML parser is written so that it reads the same in the script.
import { expect, test } from 'bun:test';
import { assemble, rawTextProblem } from './build-single-assemble';

const STAGE = `<!DOCTYPE html>
<html data-hub-standalone="">
<head>
  <meta charset="UTF-8">
  <title>Hub</title>
  <!-- hub:single-head -->
  <script type="module" crossorigin src="../../assets/hub-AAA.js"></script>
</head>
<body><div id="root"></div></body>
</html>`;

test('a worklet holding $&, $$, $`, $\' and $1 is inlined as written', () => {
  const worklet = 'const a="$&",b="$$",c="$`",d="$\'",e="$1",f="$<x>";registerProcessor("x",class{})';
  const { html, problems } = assemble({
    stageHtml: STAGE,
    assets: new Map(Object.entries({ 'hub-AAA.js': 'const w=new URL(`voice-x.worklet-1.js`,import.meta.url).href;', 'voice-x.worklet-1.js': worklet })),
    scripts: [['shared.js', 'var a = 1;']] as const,
    fontsCss: '',
    faviconSvg: Buffer.from('<svg/>'),
    faviconPng: Buffer.from('png'),
    loopback: false,
    notices: [['THIRD-PARTY-NOTICES.md', 'n'], ['LICENSE', 'l']] as const,
  });
  expect(problems).toEqual([]);
  const m = /new Blob\(\[("(?:[^"\\]|\\.)*")\]/.exec(html);
  expect(m).not.toBeNull();
  expect(JSON.parse(m![1]!)).toBe(worklet);
});

test('<!-- and </script> in a string, a template and a regex of the bundle keep their meaning and mean nothing to the HTML', () => {
  const bundle = 'globalThis.__held=["a<!--b</script>c",`d<!--e`,/<!--[\\s\\S]*?-->/gu.source,/<!--x-->/.test("<!--x-->")];';
  const { html, problems } = assemble({
    stageHtml: STAGE, assets: new Map(Object.entries({ 'hub-AAA.js': bundle })), scripts: [['shared.js', 'var a = 1;']] as const,
    fontsCss: '', faviconSvg: Buffer.from('<svg/>'), faviconPng: Buffer.from('png'), loopback: false, notices: [['THIRD-PARTY-NOTICES.md', 'n'], ['LICENSE', 'l']] as const,
  });
  expect(problems).toEqual([]);
  const js = /<script type="module"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '';
  expect(js).toContain('__held');
  expect(rawTextProblem(js, 'script')).toBeNull();
  const held = globalThis as { __held?: unknown[] };
  new Function(js)();
  expect(held.__held?.slice(0, 2)).toEqual(['a<!--b</script>c', 'd<!--e']);
  // The pattern is written another way and finds the same.
  expect('1<!-- 2 -->3'.replace(new RegExp(String(held.__held?.[2]), 'gu'), '')).toBe('13');
  expect(held.__held?.[3]).toBe(true);
  delete held.__held;
});
