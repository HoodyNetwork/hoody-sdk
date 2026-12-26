// TextInput's pastes (TextInput.ts), on a page and inside a layer (Overlay.ts runs an engine field's own paste hook before
// its paste there): a paste is inserted as editorText makes it (no BEL, C1 control or bidi override), already in the
// first onChange; inside a layer too, for TextInput and FieldInput alike.
//
// A paste in the same read as a Tab belongs to what the Tab reached. The todos: keys in the same read as a Tab.
import { afterEach, expect, test } from 'bun:test';
import { useState, type ReactElement, type ReactNode } from 'react';
import { drawTest, type TestTerm } from './testing';
import { Box } from './Box';
import { Text } from './Text';
import { Pressable } from './Pressable';
import { FocusRoot } from './focus';
import { Layer, OverlayHost } from './Overlay';
import { TextInput } from './TextInput';
import { FieldInput } from './FieldInput';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const ch = (n: number) => String.fromCharCode(n);
const BEL = ch(0x07);
const RLO = ch(0x202e);
// Bracketed paste text: no ESC (it would end the paste), but BEL, C1 controls and a bidi override; its TAB stays.
const PASTED = `a${BEL}b${ch(0x9d)}52;c;QQ${ch(0x9c)}c${RLO}d\te`;
const PASTED_SAFE = `a${ch(0x2407)}b${ch(0xfffd)}52;c;QQ${ch(0xfffd)}cd\te`;
// C0 (but TAB and LF) and C1 controls, and the bidi embeddings, overrides and isolates.
const STEERING = new RegExp(`[${ch(0)}-${ch(8)}${ch(0x0b)}-${ch(0x1f)}${ch(0x7f)}-${ch(0x9f)}${ch(0x202a)}-${ch(0x202e)}${ch(0x2066)}-${ch(0x2069)}]`);

type Seen = Record<string, string[]>;
type Where = 'page' | 'layer';

/** The page, or a modal layer. */
function Host({ where, children }: { where: Where; children: ReactNode }): ReactElement {
  return (
    <FocusRoot>
      <OverlayHost>
        {where === 'layer'
          ? <Layer open kind="modal" place={{ at: 'center', width: 40 }} frameTitle="Panel" initialFocus="first" onEscape={() => {}}>{children}</Layer>
          : children}
      </OverlayHost>
    </FocusRoot>
  );
}

/** Inputs a, b, c (TextInput, or FieldInput for `field`), then a button. */
function Fields({ seen, where, field = false }: { seen: Seen; where: Where; field?: boolean }): ReactElement {
  const [v, setV] = useState<Record<string, string>>({ a: '', b: '', c: '' });
  const one = (id: string) => {
    const onChange = (x: string) => { (seen[id] ??= []).push(x); setV((o) => ({ ...o, [id]: x })); };
    return field
      ? <FieldInput key={id} value={v[id]!} onChange={onChange} width={16} />
      : <TextInput key={id} value={v[id]!} onChange={onChange} width={16} />;
  };
  return (
    <Host where={where}>
      <Box dir="column">
        {one('a')}{one('b')}{one('c')}
        <Pressable onPress={() => {}}><Text>Done</Text></Pressable>
      </Box>
    </Host>
  );
}

async function draw(seen: Seen, where: Where, o: { field?: boolean } = {}): Promise<void> {
  t = await drawTest(<Fields seen={seen} where={where} {...o} />, { width: 60, height: 14 });
  await t.settle();
  // On the page nothing has the focus yet: Tab gives it to a. A layer opens on its first field.
  if (where === 'page') { t.mockInput.pressTab(); await t.settle(); }
}

for (const where of ['page', 'layer'] as const) {
  test(`${where}: a TextInput paste is filtered before the first onChange`, async () => {
    const seen: Seen = {};
    await draw(seen, where);
    await t!.mockInput.pasteBracketedText(PASTED);
    await t!.settle();
    expect(seen.a?.[0]).toBe(PASTED_SAFE);
    // The value written back to the engine then shows its TAB as a space (the host's text filter, as before); no value
    // the input ever reports holds a control or a bidi override.
    for (const v of seen.a ?? []) expect(STEERING.test(v)).toBe(false);
  });
}

test('layer: a FieldInput paste is filtered there too', async () => {
  const seen: Seen = {};
  await draw(seen, 'layer', { field: true });
  await t!.mockInput.pasteBracketedText(PASTED);
  await t!.settle();
  expect(seen.a?.[0]).toBe(PASTED_SAFE);
});

// One read, no redraw between the keys, page and layer alike:
test.todo('one read: Tab, 8, Tab over three TextInputs: the 8 is the second input\'s, the first keeps its text');
test.todo('one read: in a FilterChips range panel, From 2, Tab, 8, Enter: applies "2..8"');
test.todo('one read: Tab from the last TextInput to a button, then 9: no input is edited');
test.todo('one read: Tab, 8, Tab onto a button, then a paste: no input is edited');
test.todo('one read: Tab, 8, Tab onto a button inside a modal layer, then Enter: the button is pressed, not the layer\'s Enter-in-a-field action');

const oneRead = async (s: string): Promise<void> => {
  (t!.renderer as unknown as { stdin: { emit(e: string, b: Buffer): void } }).stdin.emit('data', Buffer.from(s));
  await new Promise((r) => setTimeout(r, 40));
  await t!.settle();
};
const paste = (s: string): string => `\x1b[200~${s}\x1b[201~`;

for (const where of ['page', 'layer'] as const) {
  test(`${where}, one read: Tab, then a paste: the second input gets it, the first keeps its text`, async () => {
    const seen: Seen = {};
    await draw(seen, where);
    await oneRead('\t' + paste('PASTED'));
    expect(seen).toEqual({ b: ['PASTED'] });
  });

  test(`${where}, one read: Tab from the last input to a button, then a paste: no input is edited`, async () => {
    const seen: Seen = {};
    await draw(seen, where);
    await oneRead('\t');
    await oneRead('\t');
    await oneRead('\t' + paste('PASTED'));
    expect(seen).toEqual({});
  });

  test(`${where}, one read: Tab from a visible field to a masked FieldInput, then a paste: the masked field gets it, the visible field never shows it`, async () => {
    const seen: Seen = {};
    function Two() {
      const [name, setName] = useState('');
      const [secret, setSecret] = useState('');
      return (
        <Host where={where}>
          <Box dir="column">
            <TextInput value={name} onChange={(x) => { (seen.name ??= []).push(x); setName(x); }} width={16} />
            <FieldInput mask value={secret} onChange={(x) => { (seen.secret ??= []).push(x); setSecret(x); }} width={16} />
          </Box>
        </Host>
      );
    }
    t = await drawTest(<Two />, { width: 60, height: 14 });
    await t.settle();
    if (where === 'page') { t.mockInput.pressTab(); await t.settle(); }
    await oneRead('\t' + paste('PASTED'));
    expect(seen).toEqual({ secret: ['PASTED'] });
    expect(await t.settle()).not.toContain('PASTED');
  });
}
