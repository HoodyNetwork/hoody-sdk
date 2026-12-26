// Terminal: an answer with a piece missing is made whole in the open chat once its turn ended, and no line says that anything was
// missing (the web's twin: wholeText.view.test.tsx).
import { expect, test } from 'bun:test';
import { SessionView } from '@kit/agent/SessionView';
import { Box, FocusRoot } from '../term/prim';
import { drawTest } from '../term/prim/testing';
import strings from './strings.en.json';
import { HOLED, WHOLE, holedChat } from './fixtures.wholeText';

test('the answer on screen becomes whole when its turn ends', async () => {
  const t = await holedChat(true);
  t.eng.decide('once');
  await t.run(1000);
  const source = t.source();
  const term = await drawTest(<FocusRoot><Box dir="column" width={90} height={30}>
    <SessionView source={source} size="m" typing={false} />
  </Box></FocusRoot>, { width: 90, height: 30 });
  try {
    expect(await term.settle()).toContain(HOLED);
    await t.end();
    const f = await term.settle();
    expect(f, f).toContain(WHOLE);
    expect(f, f).not.toContain(HOLED);
    expect(f, f).not.toContain(strings['ask.missedPart']);
  } finally { term.renderer.destroy(); source.release(); }
});
