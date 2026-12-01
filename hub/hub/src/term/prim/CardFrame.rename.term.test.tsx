// a mounted card renamed from a short title to a long one draws as the same card mounted with the long title.
import { expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest } from './testing';
import { Box, FocusRoot, Text } from '.';
import { CardFrame } from './CardFrame';

let setTitle: (s: string) => void = () => {};
function Card({ first }: { first: string }) {
  const [title, set] = useState(first); setTitle = set;
  return <Box width={50} dir="column"><CardFrame density="framed" title={<Text bold truncate>{title}</Text>} end={<Text>[⋯]</Text>}><Text>body</Text></CardFrame></Box>;
}
const LONG = 'A forty-four-cell widget name for this card x';
test('a card renamed in place draws as the card mounted with that title (a long title is not left cut beside the actions)', async () => {
  const a = await drawTest(<FocusRoot><Card first="Weather" /></FocusRoot>, { width: 80, height: 8 });
  await a.settle(); setTitle(LONG); await a.settle(); const renamed = await a.settle(); a.renderer.destroy();
  const b = await drawTest(<FocusRoot><Card first={LONG} /></FocusRoot>, { width: 80, height: 8 });
  const direct = await b.settle(); b.renderer.destroy();
  expect(renamed.split('\n').slice(0, 3).join('\n')).toBe(direct.split('\n').slice(0, 3).join('\n'));
});
