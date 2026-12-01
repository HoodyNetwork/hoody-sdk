// A focus the person did not move (handed on from a removed control, given back by a closing layer) is kept clear of the
// page's sticky footer, as one they moved there is (the web's scroll-padding). Without this, a stop handed on while on
// screen was told as needing no scroll, and the sticky footer drew over it: the focus was in the page but out of sight.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | The control taking over from a removed one, under the sticky footer, is scrolled clear of it | 'handed on under the footer' |
// | 2 | A focus a layer gave back, then pushed under the footer by a row drawn above it, is scrolled clear of it | 'given back, then pushed under the footer' |
// | 3 | A focus out of view that turns off is left out of view: only a covering sticky band moves the page | 'off out of view' |
import { afterEach, expect, test } from 'bun:test';
import { useRef, useState, type ReactNode } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot, Pressable, Text } from '../../term/prim';
import type { BoxRenderable } from '../../term/prim/otui';
import { useSticky, type StickySpec } from '../../term/jsx/sticky';
import { PageOutlet } from './termScroll';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const PAGE_DOWN = '\x1b[6~';
const rows = (n: number, p: string) => Array.from({ length: n }, (_, i) => <Text key={p + i}>{`${p} ${i + 1}`}</Text>);
const Btn = ({ label, off = false }: { label: string; off?: boolean }) => <Pressable sem={{ name: label }} disabled={off} onPress={() => {}}>{({ focused }) => <Text>{focused ? `>${label}<` : `[${label}]`}</Text>}</Pressable>;
function Sticky({ spec, children }: { spec: StickySpec; children: ReactNode }) {
  const ref = useRef<BoxRenderable | null>(null);
  useSticky(ref, spec);
  return <Box shrink={0} bg="bg" boxRef={ref}>{children}</Box>;
}
const Foot = () => <Sticky spec={{ bottom: 0 }}><Box dir="column"><Text>FOOT 1</Text><Text>FOOT 2</Text></Box></Sticky>;
/** The row (0-based) of the frame line holding `s`, or -1. */
const rowOf = (f: string, s: string): number => f.split('\n').findIndex((l) => l.includes(s));
const settle = async (n = 3): Promise<string> => { let f = ''; for (let i = 0; i < n; i++) f = await t!.settle(); return f; };

test('handed on under the footer: the control taking over is scrolled clear of the sticky footer', async () => {
  const api = { rm: () => {} };
  function Page() {
    const [rm, setRm] = useState(true);
    api.rm = () => setRm(false);
    return <FocusRoot><Box dir="column" height={10}><PageOutlet>{rows(6, 'line')}{rm ? <Btn label="Rm" /> : null}{rows(2, 'gap')}<Btn label="Next" />{rows(20, 'more')}<Foot /></PageOutlet></Box></FocusRoot>;
  }
  t = await drawTest(<Page />, { width: 40, height: 10 });
  await settle(1);
  t.mockInput.pressTab(); let f = await settle();
  expect(f).toContain('>Rm<');
  api.rm(); f = await settle();
  const at = rowOf(f, '>Next<');
  expect(at).toBeGreaterThanOrEqual(0);
  expect(at).toBeLessThan(rowOf(f, 'FOOT 1'));
  expect(rowOf(f, 'FOOT 2')).toBe(9);
});

test('given back, then pushed under the footer: the focus a layer gave back is scrolled clear of the sticky footer', async () => {
  const api = { cover: () => {}, uncover: () => {}, band: () => {} };
  function Page() {
    const [active, setActive] = useState(true);
    const [band, setBand] = useState(false);
    api.cover = () => setActive(false); api.uncover = () => setActive(true); api.band = () => setBand(true);
    return <FocusRoot active={active}><Box dir="column" height={10}><PageOutlet>{rows(6, 'line')}{band ? <><Text>BAND 1</Text><Text>BAND 2</Text></> : null}<Btn label="Target" />{rows(20, 'more')}<Foot /></PageOutlet></Box></FocusRoot>;
  }
  t = await drawTest(<Page />, { width: 40, height: 10 });
  await settle(1);
  t.mockInput.pressTab(); let f = await settle();
  expect(rowOf(f, '>Target<')).toBe(6);
  api.cover(); await settle(); api.uncover(); await settle();
  api.band(); f = await settle();
  const at = rowOf(f, '>Target<');
  expect(at).toBeGreaterThanOrEqual(0);
  expect(at).toBeLessThan(rowOf(f, 'FOOT 1'));
});

test('off out of view: a focus scrolled out of view that turns off leaves the page where the person put it', async () => {
  const api = { off: () => {} };
  function Page() {
    const [off, setOff] = useState(false);
    api.off = () => setOff(true);
    return <FocusRoot><Box dir="column" height={10}><PageOutlet>{rows(2, 'line')}<Btn label="Hold" off={off} />{rows(40, 'more')}<Foot /></PageOutlet></Box></FocusRoot>;
  }
  t = await drawTest(<Page />, { width: 40, height: 10 });
  await settle(1);
  t.mockInput.pressTab(); await settle();
  t.mockInput.pressKey(PAGE_DOWN); const away = await settle();
  expect(away).not.toContain('>Hold<');
  api.off(); const f = await settle();
  expect(f).toBe(away);
});
