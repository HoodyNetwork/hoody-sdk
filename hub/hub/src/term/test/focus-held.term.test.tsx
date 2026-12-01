// The held look on every kit control that keeps the focus while off (the KEPT rule): a Checkbox, a Radio and a Select
// that turn off under the focus are drawn through FocusInk heldFocusMark/heldWords, as the Button and the Switch mark
// (focus-recheck 3, 7); their brackets look like a cell drawn with heldFocusMark. In truecolor and in mono each held control differs from the same control enabled and focused
// (no plate on its words) and from it off and not focused (its focus mark: the brackets, or the field's gutter).
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | Checkbox: held ≠ enabled focused, held ≠ off unfocused | 'checkbox, <tier>' |
// | 2 | Radio (mark and words): the same, and its label on its own differs from the focused label | 'radio, <tier>' |
// | 3 | Select trigger (gutter and words): the same, and its value on its own differs from the focused value | 'select, <tier>' |
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../prim/testing';
import { Box, FocusRoot, setColourTier, Text } from '../prim';
import { heldFocusMark } from '../prim/FocusInk';
import { withArrival } from '../prim/arrival';
import { Checkbox } from '../../kit/forms/fields';
import { RadioGroup, Select } from '../../kit/forms/more';

let t: TestTerm | null = null;
let undo: (() => void) | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; undo?.(); undo = null; setColourTier('truecolor'); });
type Sp = { text: string; fg: unknown; bg: unknown; attributes: number };
const col = (c: unknown): string => JSON.stringify(typeof (c as { toInts?: () => number[] })?.toInts === 'function' ? (c as { toInts: () => number[] }).toInts() : c);
/** The looks (fg/bg/attributes) of `n` cells from `from` cells after the `nth` place where `word` stands on the screen. */
function looks(word: string, from: number, n: number, nth = 0): string {
  let seen = 0;
  for (const l of t!.captureSpans().lines) {
    const all: { ch: string; look: string }[] = [];
    for (const s of l.spans as unknown as Sp[]) for (const ch of s.text) all.push({ ch, look: `${col(s.fg)}/${col(s.bg)}/${s.attributes}` });
    const at = all.map((c) => c.ch).join('').indexOf(word);
    if (at >= 0 && seen++ === nth) return all.slice(at + from, at + from + n).map((c) => c.look).join(' ');
  }
  throw new Error(`no place ${nth} with ${word}`);
}

function Two({ api, kind }: { api: { off: () => void }; kind: 'checkbox' | 'radio' | 'select' }) {
  const [off, setOff] = useState(false);
  api.off = () => setOff(true);
  const opts = [{ value: 'a', label: 'One week' }, { value: 'b', label: 'One month' }];
  return (
    <FocusRoot><Box dir="column">
      <Text {...heldFocusMark()}>MARK</Text>
      {kind === 'checkbox' ? <><Checkbox autoFocus isDisabled={off} aria-label="Terms" isSelected={false} onChange={() => {}} /><Checkbox isDisabled aria-label="Other" isSelected={false} onChange={() => {}} /></> : null}
      {kind === 'radio' ? <><RadioGroup label="Extend by" value="a" onChange={() => {}} isDisabled={off} options={opts} /><RadioGroup label="Other by" value="a" onChange={() => {}} isDisabled options={[{ value: 'a', label: 'Two weeks' }]} /></> : null}
      {kind === 'select' ? <><Select label="Length" value="a" onChange={() => {}} isDisabled={off} options={opts} /><Select label="Other" value="b" onChange={() => {}} isDisabled options={opts} /></> : null}
    </Box></FocusRoot>
  );
}
// [word that finds the control's line, first cell relative to it, cells, the off unfocused control's word]
const where = { checkbox: ['[ ]', 0, 3], radio: ['(•) One week', 0, 12], select: ['One week', -2, 10] } as const;
const offWord = { checkbox: null, radio: '(•) Two weeks', select: 'One month' } as const;
for (const tier of ['truecolor', 'mono'] as const) {
  for (const kind of ['checkbox', 'radio', 'select'] as const) {
    test(`${kind}, ${tier}: held differs from enabled focused and from off unfocused`, async () => {
      setColourTier(tier); undo = withArrival(0);
      const api = { off: () => {} };
      t = await drawTest(<Two api={api} kind={kind} />, { width: 50, height: 12 });
      await t.settle();
      if (kind !== 'checkbox') { t.mockInput.pressTab(); await t.settle(); }
      await t.settle();
      const [w, from, n] = where[kind];
      const enabled = looks(w, from, n);
      const enabledWords = kind === 'checkbox' ? '' : looks('One week', 0, 8);
      api.off(); await t.settle(); await t.settle();
      const held = looks(w, from, n);
      expect(held).not.toBe(enabled);
      // The words on their own (the radio's label, the select's value): the disabled look, not the focus plate.
      if (kind !== 'checkbox') expect(looks('One week', 0, 8)).not.toBe(enabledWords);
      // The brackets are drawn through heldFocusMark: each looks like a cell drawn with it (the MARK line).
      const mark = looks('MARK', 0, 1);
      if (kind === 'checkbox') expect([looks('[ ]', 0, 1), looks('[ ]', 2, 1)]).toEqual([mark, mark]);
      if (kind === 'radio') expect([looks('(•) One week', 0, 1), looks('(•) One week', 2, 1)]).toEqual([mark, mark]);
      // Off and not focused: the second control (for the checkbox, the second mark on the screen).
      const off = kind === 'checkbox' ? looks(w, from, n, 1) : looks(offWord[kind]!, from, n);
      expect(held).not.toBe(off);
    });
  }
}
