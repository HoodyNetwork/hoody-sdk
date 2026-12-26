// A paste in the SAME read as a Tab belongs to the field Tab reached, on a page and inside a layer. Shape: Email
// (TextField), Code (OtpField, submitOnEnter false), Note (TextField).
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { focusedNode, semanticsOf } from '../../term/prim/semantics';
import { Box, FocusRoot } from '../../term/prim';
import { Layer, OverlayHost } from '../../term/prim/Overlay';
import { TextField } from './fields';
import { OtpField } from './OtpField';

let t: TestTerm | null = null;
afterEach(async () => { await t?.dispose(); t = null; });

let now = { email: '', code: '', note: '' };
function Fields() {
  const [v, setV] = useState(now);
  now = v;
  return (
    <Box dir="column">
      <TextField label="Email" value={v.email} onChange={(x) => setV((o) => ({ ...o, email: x }))} />
      <OtpField label="Code" value={v.code} onChange={(x) => setV((o) => ({ ...o, code: x }))} submitOnEnter={false} />
      <TextField label="Note" value={v.note} onChange={(x) => setV((o) => ({ ...o, note: x }))} />
    </Box>
  );
}
async function draw(where: 'page' | 'layer', on: 'Email' | 'Code'): Promise<void> {
  now = { email: '', code: '', note: '' };
  t = await drawTest(
    <FocusRoot><OverlayHost>
      {where === 'layer' ? <Layer open kind="modal" place={{ at: 'center', width: 50 }} onEscape={() => {}}><Fields /></Layer> : <Fields />}
    </OverlayHost></FocusRoot>,
    { width: 70, height: 24 },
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
  test(`${where}, one read: Tab from Email into the code, then a paste: the code gets it`, async () => {
    await draw(where, 'Email');
    await oneRead('\t' + paste('123 456'));
    expect(now).toEqual({ email: '', code: '123456', note: '' });
  });

  test(`${where}, one read: Tab from the code to Note, then a paste: only Note gets it`, async () => {
    await draw(where, 'Code');
    await oneRead('12');
    await oneRead('\t' + paste('3456'));
    expect(now).toEqual({ email: '', code: '12', note: '3456' });
  });
}
