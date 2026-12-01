// Where a card's actions stand (beside its title or inside the card) is a function of the card as it is now: a rename
// in any direction, and a page on the edge of its view reached from more or less content, draw as the same card mounted
// directly. Exact fits included (a title that just fits beside the actions, and one cell more).
import { expect, test } from 'bun:test';
import { useState } from 'react';
import { changedAndFresh } from './testing';
import { Box, FocusRoot, Scroll, Text } from '.';
import { CardFrame } from './CardFrame';

let setTitle: (s: string) => void = () => {};
function Card({ first }: { first: string }) {
  const [t, set] = useState(first); setTitle = set;
  return <FocusRoot><Box dir="column" width={32}><CardFrame density="framed" title={<Text bold truncate>{t}</Text>} end={<Text>[Review]</Text>}><Text>x</Text></CardFrame></Box></FocusRoot>;
}
const top3 = (f: string) => f.split('\n').slice(0, 3).map((l) => l.trimEnd()).join('\n');
for (const [from, to] of [['Security settings', 'Security settings!'], ['Security', 'Security settings'], ['Security settings!', 'Security settings'], ['Security settings', 'Security']] as const) {
  test(`renamed "${from}" -> "${to}" at 32 cells = mounted as "${to}"`, async () => {
    const r = await changedAndFresh({ size: { width: 40, height: 6 }, pick: top3, changed: <Card first={from} />, change: () => setTitle(to), fresh: <Card first={to} /> });
    expect(r.changed).toBe(r.fresh);
  });
}
test('at 32 cells: "Security settings" just fits beside [Review]; one cell more and Review goes inside, the title whole', async () => {
  const fits = await changedAndFresh({ size: { width: 40, height: 6 }, pick: top3, changed: <Card first="Security" />, change: () => setTitle('Security settings'), fresh: <Card first="Security settings" /> });
  expect(fits.fresh.split('\n')[0]).toBe('┌ Security settings ─ [Review] ┐');
  const over = await changedAndFresh({ size: { width: 40, height: 6 }, pick: top3, changed: <Card first="Security" />, change: () => setTitle('Security settings!'), fresh: <Card first="Security settings!" /> });
  expect(over.fresh.split('\n')[0]).toContain('Security settings!');
  expect(over.fresh.split('\n')[0]).not.toContain('[Review]');
  expect(over.fresh).toContain('[Review]');
});

let setN: (n: number) => void = () => {};
function Page({ first, H }: { first: number; H: number }) {
  const [n, set] = useState(first); setN = set;
  return (
    <FocusRoot><Box width={32} height={H} dir="column"><Scroll dir="column" grow={1}>
      <CardFrame density="framed" title={<Text bold truncate>Security settings</Text>} end={<Text>[Review]</Text>}><Text>x</Text></CardFrame>
      {Array.from({ length: n }, (_, i) => <Text key={i}>{`filler ${i}`}</Text>)}
    </Scroll></Box></FocusRoot>
  );
}
for (const F of [1, 2, 3]) test(`a card on the edge of its scroll's view (${F} filler rows): from more content = from less = mounted directly`, async () => {
  const H = 3 + F;
  const size = { width: 40, height: H + 1 };
  const pick = (f: string) => f.split('\n').slice(0, 3).map((l) => l.trimEnd()).join('\n');
  const fromOver = await changedAndFresh({ size, pick, changed: <Page first={F + 1} H={H} />, change: () => setN(F), fresh: <Page first={F} H={H} /> });
  const fromSpare = await changedAndFresh({ size, pick, changed: <Page first={0} H={H} />, change: () => setN(F), fresh: <Page first={F} H={H} /> });
  expect(fromOver.changed).toBe(fromOver.fresh);
  expect(fromSpare.changed).toBe(fromSpare.fresh);
});
