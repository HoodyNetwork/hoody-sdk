// TextInput's pastes (TextInput.ts), on a page and inside a layer (Overlay.ts runs an engine field's own paste hook before
// its paste there): a paste is inserted as editorText makes it (no BEL, C1 control or bidi override), already in the
// first onChange; inside a layer too, for TextInput and FieldInput alike.
//
// Keys and pastes in the SAME read as a Tab (the terminal burst class): the focus moves in the store at once, but the
// engine's focused editor follows it only at the next React commit, so until then they reach the field Tab LEFT. The todos
// below name what an ordered input model for keys, pastes and clicks must make true. An engine focus kept in step with the
// store alone is not enough: it lets a dialog's Enter, scrim click or second Enter in the same read act on the wrong state.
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

// The burst class (one read, no redraw between the keys), page and layer alike:
test.todo('one read: Tab, 8, Tab over three TextInputs: the 8 is the second input\'s, the first keeps its text (today the first gets it)');
test.todo('one read: in a FilterChips range panel, From 2, Tab, 8, Enter: applies "2..8" (today From gets "28" and "28.." is applied)');
test.todo('one read: Tab from the last TextInput to a button, then 9: no input is edited');
test.todo('one read: Tab, 8, Tab onto a button, then a paste: no input is edited');
test.todo('one read: Tab, 8, Tab onto a button inside a modal layer, then Enter: the button is pressed, not the layer\'s Enter-in-a-field action');
test.todo('one read: Tab from a visible field to a masked FieldInput, then a paste: the masked field gets it, the visible field never shows it');
