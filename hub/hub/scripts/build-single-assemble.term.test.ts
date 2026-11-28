// build-single-assemble.ts: a worklet's code reaches its blob URL unchanged, whatever replacement-pattern text it holds.
import { expect, test } from 'bun:test';
import { assemble } from './build-single-assemble';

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
