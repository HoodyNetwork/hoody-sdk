// TextField.term with an `action`: the field and its button share one row whenever the row has room for both, however
// the row came to its width. A masked field (type="password" or autoComplete="one-time-code", drawn by FieldInput's
// DrawnField) drew its empty fill as `_` repeated to the width it was last measured at, and that text was the field's
// own content width. A row that narrowed after the first frame (a step opened by a press in a short drawer: its
// scrollbar takes a column once the step overflows) then wrapped the button under the field; on that row the field
// grew to the whole width, measured it, drew that much fill again and kept the button there. In the terminal Hub's
// connect drawer (77 columns) that row was under the drawer's foot: Send code was hidden. Which press (mouse or
// keyboard) ended that way depended only on the frames in between. A plain field's fill never claims room, so it kept
// the button beside it: the control here.
import { afterEach, expect, test } from 'bun:test';
import { useEffect, useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot, Scroll, Text } from '../../term/prim';
import { Button } from '../controls/Button';
import { TextField } from './fields';

const OPEN = 'Open a terminal to sign in';
const SEND = '[Send code]';

let term: TestTerm | null = null;
afterEach(() => { term?.renderer.destroy(); term = null; });

/** A short drawer's body (78 columns, 8 rows): a press opens the step with its code field; a moment later the step's
 *  link arrives (read from a terminal on the web page) and the step overflows the drawer, so its scrollbar takes the
 *  last column and the step's rows are 77 wide from then on. */
function Drawer({ secret }: { secret: boolean }) {
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState(false);
  const [code, setCode] = useState('');
  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => setLink(true), 40);
    return () => clearTimeout(id);
  }, [open]);
  return (
    <FocusRoot>
      <Scroll width={78} height={8}>
        {open ? null : <Button onPress={() => setOpen(true)}>{OPEN}</Button>}
        {open ? (
          <>
            <TextField
              label="Paste the code"
              type={secret ? 'password' : undefined}
              autoComplete={secret ? 'one-time-code' : undefined}
              mono
              value={code}
              onChange={setCode}
              action={{ id: 'send', label: 'Send code', onPress: () => undefined }}
            />
            {link ? Array.from({ length: 10 }, (_, i) => <Text key={i}>Step line {i + 1}</Text>) : null}
          </>
        ) : null}
      </Scroll>
    </FocusRoot>
  );
}

async function opened(secret: boolean, how: 'key' | 'mouse'): Promise<string[]> {
  term = await drawTest(<Drawer secret={secret} />, { width: 80, height: 10 });
  const rows = (await term.settle()).split('\n');
  const y = rows.findIndex((r) => r.includes(OPEN));
  expect(y, rows.join('\n')).toBeGreaterThan(-1);
  if (how === 'key') { term.mockInput.pressTab(); await term.settle(); term.mockInput.pressEnter(); }
  else await term.mockMouse.click(rows[y]!.indexOf(OPEN) + 2, y);
  await term.settle();
  await new Promise((r) => setTimeout(r, 80));
  return (await term.settle()).split('\n');
}

/** The field's row (the one `isField` picks) holds Send code inside the 77 cells, and the row under it does not. */
function beside(rows: string[], isField: (row: string) => boolean): void {
  const frame = rows.join('\n');
  const field = rows.findIndex(isField);
  expect(field, frame).toBeGreaterThan(-1);
  expect(rows[field], frame).toContain(SEND);
  expect(rows[field]!.indexOf(SEND) + SEND.length, frame).toBeLessThanOrEqual(77);
  expect(rows[field + 1], frame).not.toContain(SEND);
}

for (const secret of [true, false]) {
  for (const how of ['key', 'mouse'] as const) {
    test(`${secret ? 'masked' : 'plain (control)'} field, ${how} press: Send code stays beside the field in 77 columns`, async () => {
      const rows = await opened(secret, how);
      const frame = rows.join('\n');
      // The step is open and overflows: the scrollbar is drawn in the drawer's last column, the step's rows are 77 wide.
      expect(frame).not.toContain(OPEN);
      expect(frame).toContain('Step line 1');
      // The press removed the button that held the focus, so the focus was handed on to the step's first stop, the
      // field: it is drawn focused (the heavy rail, a caret, no fill). The button is beside it all the same.
      beside(rows, (r) => r.startsWith('┃'));
      // Tab leaves the field for its button: idle again, the field draws its fill (a run that must not claim the row's
      // whole width) on a row that is 77 wide by now, and the button is still beside it.
      term!.mockInput.pressTab();
      const idle = (await term!.settle()).split('\n');
      beside(idle, (r) => r.startsWith('│ ') && r.includes('___'));
    }, 60_000);
  }
}

/** The row itself narrows after the first frame (80 to 77 cells): the field gives way and the button stays beside it. */
function Narrowing({ secret }: { secret: boolean }) {
  const [narrow, setNarrow] = useState(false);
  const [code, setCode] = useState('');
  return (
    <FocusRoot>
      <Box dir="column" width={narrow ? 77 : 80}>
        <Button onPress={() => setNarrow(true)}>Narrow</Button>
        <TextField label="Code" type={secret ? 'password' : undefined} value={code} onChange={setCode} action={{ id: 'send', label: 'Send code', onPress: () => undefined }} />
      </Box>
    </FocusRoot>
  );
}

test.each([[true], [false]])('a row that narrows after the first frame keeps the action beside the field (masked: %p)', async (secret) => {
  term = await drawTest(<Narrowing secret={secret} />, { width: 80, height: 6 });
  term.mockInput.pressTab();
  await term.settle();
  term.mockInput.pressEnter();
  const rows = (await term.settle()).split('\n');
  const field = rows.findIndex((r) => r.startsWith('│ '));
  expect(rows[field], rows.join('\n')).toContain(SEND);
  expect(rows[field]!.trimEnd().length, rows.join('\n')).toBeLessThanOrEqual(77);
}, 60_000);
