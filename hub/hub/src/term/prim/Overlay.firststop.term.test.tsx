// A window that opens gives the focus to its first control. An info mark is passed over: its note would open over the
// field beside it (New computer: "About Name" stood over the Name field). A mark that is alone still takes it.
import { expect, test } from 'bun:test';
import { drawTest } from './testing';
import { FocusRoot, Pressable, Text } from './index';
import { Layer, OverlayHost } from './Overlay';

const wait = () => new Promise((r) => setTimeout(r, 20));
const Window = ({ field, seen }: { field: boolean; seen: string[] }) => (
  <FocusRoot>
    <OverlayHost>
      <Layer open kind="modal" place={{ at: 'full' }} frame="none" initialFocus="first" sem={{ role: 'dialog', name: 'New' }}>
        <Pressable aside onFocusChange={(on) => { if (on) seen.push('mark'); }}>{() => <Text>(i)</Text>}</Pressable>
        {field && <Pressable onFocusChange={(on) => { if (on) seen.push('field'); }}>{() => <Text>[Name]</Text>}</Pressable>}
      </Layer>
    </OverlayHost>
  </FocusRoot>
);

test('an info mark in front of the first field does not take the opening focus', async () => {
  const seen: string[] = [];
  const t = await drawTest(<Window field seen={seen} />, { width: 60, height: 12 });
  await wait(); await t.settle();
  expect(seen).toEqual(['field']);
});

test('a window whose only control is a mark still opens with a focus', async () => {
  const seen: string[] = [];
  const t = await drawTest(<Window field={false} seen={seen} />, { width: 60, height: 12 });
  await wait(); await t.settle();
  expect(seen).toEqual(['mark']);
});
