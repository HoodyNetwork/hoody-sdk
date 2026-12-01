// mono: the drawer's close control drawn while busy vs while free: text and attributes must differ.
import { expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot, Text, setColourTier } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { Drawer } from './Drawer';

const spansOf = (t: { renderer: unknown }) => (t.renderer as { currentRenderBuffer: { getSpanLines(): { spans: { text: string; attributes: number }[] }[] } }).currentRenderBuffer.getSpanLines();
async function closeFace(busy: boolean): Promise<string> {
  const t = await drawTest(<FocusRoot><OverlayHost><Drawer isOpen onOpenChange={() => {}} title="New schedule" resizeKey="busy-close-test" busy={busy}><Text>Body line</Text></Drawer></OverlayHost></FocusRoot>, { width: 80, height: 24 });
  const f = await t.settle();
  const lines = f.split('\n');
  const y = lines.findIndex((l) => l.includes('New schedule'));
  const out = `${lines[y]!.replace(/.*New schedule\s*/, '')} :: ${(spansOf(t)[y]?.spans ?? []).filter((s) => !s.text.includes('New schedule')).map((s) => `${s.attributes}:${JSON.stringify(s.text.trim())}`).join(' ')}`;
  t.renderer.destroy();
  return out;
}
test('mono: the busy Close of a drawer is drawn apart from the free one', async () => {
  setColourTier('mono');
  try {
    const free = await closeFace(false), busy = await closeFace(true);
    expect(busy).not.toBe(free);
  } finally { setColourTier('truecolor'); }
});
