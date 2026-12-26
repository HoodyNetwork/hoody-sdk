// A paste in the SAME read as a Tab belongs to the field Tab reached, on a page and inside a layer. Shape: Host name
// (TextField), Private key (multiline SecretInput, no Show), Passphrase.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { focusedNode, semanticsOf } from '../../term/prim/semantics';
import { Box, FocusRoot } from '../../term/prim';
import { Layer, OverlayHost } from '../../term/prim/Overlay';
import { TextField } from './fields';
import { SecretInput } from './Secret';

let t: TestTerm | null = null;
afterEach(async () => { await t?.dispose(); t = null; });

let now = { host: '', key: '', pass: '' };
function Fields() {
  const [v, setV] = useState(now);
  now = v;
  return (
    <Box dir="column">
      <TextField label="Host name" value={v.host} onChange={(x) => setV((o) => ({ ...o, host: x }))} />
      <SecretInput label="Private key" multiline reveal={false} value={v.key} onChange={(x) => setV((o) => ({ ...o, key: x }))} />
      <SecretInput label="Passphrase" reveal={false} value={v.pass} onChange={(x) => setV((o) => ({ ...o, pass: x }))} />
    </Box>
  );
}
async function draw(where: 'page' | 'layer', on: 'Host name' | 'Private key'): Promise<void> {
  now = { host: '', key: '', pass: '' };
  t = await drawTest(
    <FocusRoot><OverlayHost>
      {where === 'layer' ? <Layer open kind="modal" place={{ at: 'center', width: 50 }} onEscape={() => {}}><Fields /></Layer> : <Fields />}
    </OverlayHost></FocusRoot>,
    { width: 70, height: 30 },
  );
  await t.settle();
  const at = (): string => focusedNode(semanticsOf(t!.renderer as never))?.name ?? '';
  for (let i = 0; i < 8 && !at().startsWith(on); i++) { t.mockInput.pressTab(); await t.settle(); }
  expect(at()).toStartWith(on);
}
const oneRead = async (s: string): Promise<void> => {
  (t!.renderer as unknown as { stdin: { emit(e: string, b: Buffer): void } }).stdin.emit('data', Buffer.from(s));
  await new Promise((r) => setTimeout(r, 40));
  await t!.settle();
};
const paste = (s: string): string => `\x1b[200~${s}\x1b[201~`;

for (const where of ['page', 'layer'] as const) {
  test(`${where}, one read: Tab from Host into the multiline private key, then a paste: the key gets it`, async () => {
    await draw(where, 'Host name');
    await oneRead('\t' + paste('LINE1\nLINE2'));
    expect(now).toEqual({ host: '', key: 'LINE1\nLINE2', pass: '' });
  });

  test(`${where}, one read: Tab from the multiline private key to Passphrase, then a paste: only Passphrase gets it`, async () => {
    await draw(where, 'Private key');
    await oneRead('abc');
    await oneRead('\t' + paste('hunter2'));
    expect(now).toEqual({ host: '', key: 'abc', pass: 'hunter2' });
  });
}
