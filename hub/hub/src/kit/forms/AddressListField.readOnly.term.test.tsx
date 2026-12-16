// AddressListField.term read-only: the fixed list keeps its description and its error under the label (no entry box).
import { expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { AddressListField } from './AddressListField';

test('read-only draws the label, the description, the error and the addresses', async () => {
  const t = await drawTest(
    <AddressListField label="To" value={['ada@hoody.com']} onChange={() => undefined} isReadOnly description="Who gets it." errorMessage="Pick again." />, { width: 60, height: 8 });
  const f = t.captureCharFrame();
  expect(f).toContain('To');
  expect(f).toContain('Who gets it.');
  expect(f).toContain('Pick again.');
  expect(f).toContain('ada@hoody.com');
  t.renderer.destroy();
});
