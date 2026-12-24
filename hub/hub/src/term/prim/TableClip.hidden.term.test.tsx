// A ClipRow's "…" stands for words that are lost. A part that hides after it was laid out draws nothing, but its engine
// box keeps the place it had: the row then marked a loss and drew the "…" over the last letter of the part before it.
// Tunnels, a row's address before a "seen" field with nothing to say: "127.0.0.1:543…" in some runs, by whether the
// label was laid out once before the line knew that its field is empty.
import { useState } from 'react';
import { expect, test } from 'bun:test';
import { drawTest } from './testing';
import { Box, FocusRoot, Text } from './index';
import { ClipRow } from './TableClip';

let hide: (h: boolean) => void = () => {};
function Row({ start }: { start: boolean }): React.ReactElement {
  const [hidden, set] = useState(start);
  hide = set;
  return (
    <FocusRoot>
      <Box width={30} height={1} dir="row">
        <ClipRow><Text shrink={0}>127.0.0.1:5432</Text><Box dir="row" shrink={0} hidden={hidden}><Text>seen </Text></Box></ClipRow>
      </Box>
    </FocusRoot>
  );
}
const still = async (t: Awaited<ReturnType<typeof drawTest>>): Promise<string> => {
  let f = await t.settle();
  for (let i = 0; i < 4; i++) { await new Promise((r) => setTimeout(r, 20)); f = await t.settle(); }
  return f.split('\n')[0]!.trimEnd();
};

test('a part that hides after it was drawn leaves no mark; shown again, it is read again', async () => {
  const t = await drawTest(<Row start={false} />, { width: 40, height: 3 });
  expect(await still(t)).toBe('127.0.0.1:5432seen');
  hide(true);
  expect(await still(t)).toBe('127.0.0.1:5432');
  hide(false);
  expect(await still(t)).toBe('127.0.0.1:5432seen');
  t.renderer.destroy();
});
