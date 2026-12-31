// Terminal: an answer with a piece missing is made whole in the open chat once its turn ended, and no line says that anything was
// missing (the web's twin: wholeText.view.test.tsx).
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { SessionView } from '@kit/agent/SessionView';
import { installShared, SHARED_NAMES } from '../core/session';
import { Box, FocusRoot } from '../term/prim';
import { drawTest } from '../term/prim/testing';
import strings from './strings.en.json';
import { HOLED, WHOLE, holedChat } from './fixtures.wholeText';

// Core reads who is signed in from the stored session: here nobody.
beforeAll(() => installShared(Object.fromEntries([...SHARED_NAMES, 'readAccessToken'].map((n) => [n, () => null])) as unknown as Parameters<typeof installShared>[0]));
afterAll(() => installShared(null));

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
