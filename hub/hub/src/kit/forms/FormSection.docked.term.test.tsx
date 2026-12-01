// DOCKED_SCROLLS in the terminal: the terminal never pins a summary on the footer, so the question "does the docked
// summary scroll with the form?" is yes at every size, the standard 80x24 and 120x40 included. A page that keeps its
// primary off then names what is missing in the footer, beside the off button.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Text } from '@term/prim';
import { useMedia } from '../media';
import { DOCKED_SCROLLS } from './FormSection';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

function Probe() {
  return <Text>{useMedia(DOCKED_SCROLLS) ? 'SCROLLS' : 'PINNED'}</Text>;
}

for (const [width, height] of [[80, 24], [120, 40], [200, 60], [50, 20]] as const) {
  test(`the docked summary scrolls with the form at ${width}x${height}`, async () => {
    t = await drawTest(<Probe />, { width, height });
    await t.settle();
    expect(await t.settle()).toContain('SCROLLS');
  });
}
