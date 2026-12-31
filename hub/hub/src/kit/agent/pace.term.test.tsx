// A reply that is being written, in the terminal: there is no animation frame to pace it by, so its words stand as they come.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { Box, Text } from '@term/prim';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { usePaced } from './pace';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

let say: (text: string) => void = () => undefined;
function Reply() {
  const [text, setText] = useState('First words');
  say = setText;
  const shown = usePaced(text, true, true);
  return <Text>{`${shown.text} ${shown.whole ? '(all)' : '(more)'}`}</Text>;
}

test('the words of a growing reply are drawn whole, at the start and as they come', async () => {
  t = await drawTest(<Box dir="column" width={80} height={3}><Reply /></Box>, { width: 80, height: 3 });
  expect(await t.settle()).toContain('First words (all)');
  say('First words and then some more of them');
  expect(await t.settle()).toContain('First words and then some more of them (all)');
});
