// A Combobox with a picked option, searched for another one: the picked one stays in the list, Enter takes the match.
import { expect, test } from 'bun:test';
import { useState } from 'react';
import { FocusRoot } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { drawTest } from '../../term/prim/testing';
import { Combobox } from './more';
import type { Option } from './more.pure';

const opts: Option[] = [
  { value: 's3', label: 'Amazon S3' },
  { value: 'drive', label: 'Google Drive' },
  { value: 'icloud', label: 'iCloud Drive' },
];

function picker(log: string[]) {
  return function P() {
    const [v, setV] = useState('s3');
    return (
      <FocusRoot><OverlayHost>
        <Combobox label="Storage" options={opts} value={v} onChange={(x) => { log.push(x); setV(x); }} />
      </OverlayHost></FocusRoot>
    );
  };
}

async function searched(words: string, pressDown = 0) {
  const log: string[] = [];
  const P = picker(log);
  const t = await drawTest(<P />, { width: 70, height: 20 });
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  // The picked option's words go first, as one who searches anew removes them.
  for (let i = 0; i < 'Amazon S3'.length; i++) t.mockInput.pressBackspace();
  await t.settle();
  await t.mockInput.typeText(words);
  await t.settle();
  for (let i = 0; i < pressDown; i++) { t.mockInput.pressArrow('down'); await t.settle(); }
  t.mockInput.pressEnter();
  const f = await t.settle();
  t.renderer.destroy();
  return { log, f };
}

test('Enter after a search takes the match, not the option picked before', async () => {
  const { log, f } = await searched('iCloud');
  expect(log).toEqual(['icloud']);
  expect(f).toContain('iCloud Drive');
});

test('several matches: Enter takes the first, an arrow goes on to the next', async () => {
  expect((await searched('Drive')).log).toEqual(['drive']);
  expect((await searched('Drive', 1)).log).toEqual(['icloud']);
});

test('nothing matches: Enter keeps the option picked before', async () => {
  const { log, f } = await searched('zzz');
  expect(log).toEqual([]);
  expect(f).toContain('Amazon S3');
});
