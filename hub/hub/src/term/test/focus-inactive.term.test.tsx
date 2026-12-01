// A scope that is not the active one (the Ask pane beside the page has the keys) never moves its focus as the person's:
// the shell's watcher (TermShell PageFocusWatch) takes a person-asked move on the page as a click there and leaves the
// pane, so the next letter would go to the page.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | An explicit autoFocus control that mounts while inactive takes no focus as the person's | 'autoFocus' |
// | 2 | The focused row removed and an autoFocus control mounted in the same commit: the same | 'removed and autoFocus' |
// | 3 | The focused row hidden in place: nothing moves until the scope is active again | 'hidden in place' |
// | 4 | A control asked for while off that turns on while inactive: given once the scope is active again, not before | 'enabled' |
// | 5 | A tab strip's carry is not taken while inactive | 'carry' |
// | 6 | A carry ends with the person's next key: a strip drawn after the person moved on takes nothing back | 'moved on' |
import { afterEach, expect, test } from 'bun:test';
import { useRef, useState } from 'react';
import { drawTest, type TestTerm } from '../prim/testing';
import { Box, FocusRegion, FocusRoot, Pressable, Text, useFocusable, useFocusControl, useFocusedNode, type FocusControl } from '../prim';
import { Tabs, type TabItem } from '../../kit/controls/Tabs';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

function P({ n, seen, autoFocus }: { n: string; seen: string[]; autoFocus?: boolean }) {
  return <Pressable onPress={() => {}} autoFocus={autoFocus} onKey={(k) => { if (k.name === 'x') seen.push(n); return k.name === 'x'; }}>{({ focused }) => <Text inverse={focused}>[{n}]</Text>}</Pressable>;
}
function Off({ off, api, seen }: { off: boolean; api: Api; seen: string[] }) {
  const f = useFocusable({ disabled: off, onKey: (k) => { if (k.name === 'x') seen.push('offbtn'); return k.name === 'x'; } });
  api.askOff = () => f.focus();
  return <Box boxRef={f.ref}><Text inverse={f.focused}>[offbtn]</Text></Box>;
}
function Ctl({ into }: { into: { c: FocusControl | null } }): null { into.c = useFocusControl(); return null; }
// TermShell's PageFocusWatch: a person-asked move to another id (or a re-ask) is a steal.
function Watch({ steals }: { steals: string[] }): null {
  const ctl = useFocusControl();
  const last = useRef<number | null>(null);
  const lastReasks = useRef(0);
  useFocusedNode((_node, how, reasks) => {
    const id = ctl.current() as number | null;
    const again = reasks !== lastReasks.current;
    lastReasks.current = reasks;
    if (id === last.current && !again) return;
    last.current = id;
    if (how === 'asked' && id !== null) steals.push(`steal:${id}`);
  });
  return null;
}
interface Api { ctl: { c: FocusControl | null }; active: (on: boolean) => void; set: (s: Partial<St>) => void; askOff: () => void }
interface St { rows: string[]; late: boolean; hide: string | null; off: boolean }
function Page({ seen, steals, api }: { seen: string[]; steals: string[]; api: Api }) {
  const [active, setActive] = useState(true);
  const [st, setSt] = useState<St>({ rows: ['row1', 'row2', 'row3'], late: false, hide: null, off: true });
  api.active = setActive;
  api.set = (s) => setSt((o) => ({ ...o, ...s }));
  return (
    <FocusRoot active={active}>
      <Ctl into={api.ctl} />
      <Watch steals={steals} />
      <FocusRegion order={2}>
        <Box dir="column">
          {st.rows.map((n) => <Box key={n} hidden={st.hide === n}><P n={n} seen={seen} /></Box>)}
          {st.late ? <P n="late" seen={seen} autoFocus /> : null}
          <Off off={st.off} api={api} seen={seen} />
        </Box>
      </FocusRegion>
    </FocusRoot>
  );
}
const mk = (): Api => ({ ctl: { c: null }, active: () => {}, set: () => {}, askOff: () => {} });
async function settle(n = 3): Promise<void> { for (let i = 0; i < n; i++) await t!.settle(); }
async function tabTo(seen: string[], name: string): Promise<void> {
  for (let i = 0; i < 20; i++) {
    t!.mockInput.pressTab(); await t!.settle();
    seen.length = 0; t!.mockInput.pressKey('x'); await t!.settle();
    if (seen[0] === name) return;
  }
  throw new Error(`never reached ${name}`);
}
async function start(): Promise<{ api: Api; seen: string[]; steals: string[] }> {
  const seen: string[] = []; const steals: string[] = []; const api = mk();
  t = await drawTest(<Page seen={seen} steals={steals} api={api} />, { width: 40, height: 10 });
  await settle();
  await tabTo(seen, 'row2');
  api.active(false); await settle();
  steals.length = 0;
  return { api, seen, steals };
}

test('autoFocus: an explicit autoFocus control mounting while inactive takes no focus as the person\'s', async () => {
  const { api, steals } = await start();
  api.set({ late: true }); await settle();
  expect(steals).toEqual([]);
});

test('removed and autoFocus: the focused row removed and an autoFocus control mounted while inactive', async () => {
  const { api, steals } = await start();
  api.set({ rows: ['row1', 'row3'], late: true }); await settle();
  expect(steals).toEqual([]);
});

test('hidden in place: the focused row hidden while inactive moves nothing until the scope is active again', async () => {
  const { api, steals, seen } = await start();
  api.set({ hide: 'row2' }); await settle();
  expect(steals).toEqual([]);
  api.active(true); await settle();
  seen.length = 0; t!.mockInput.pressKey('x'); await t!.settle();
  expect(seen[0]).toBe('row3');
});

test('enabled: a control asked for while off that turns on while inactive is given once the scope is active again', async () => {
  const seen: string[] = []; const steals: string[] = []; const api = mk();
  t = await drawTest(<Page seen={seen} steals={steals} api={api} />, { width: 40, height: 10 });
  await settle();
  // Nothing focused yet (an opening), the page asks for its control while it is off (an approval's Deny arming).
  api.askOff(); await settle();
  api.active(false); await settle();
  steals.length = 0;
  api.set({ off: false }); await settle();
  expect(steals).toEqual([]);
  api.active(true); await settle();
  seen.length = 0; t!.mockInput.pressKey('x'); await t!.settle();
  expect(seen[0]).toBe('offbtn');
});

const tabs: TabItem[] = [{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }, { id: 'c', label: 'Gamma' }];
function Side({ seen }: { seen: string[] }) {
  return <Pressable onPress={() => {}} onKey={(k) => { if (k.name === 'x') seen.push('side'); return k.name === 'x'; }}>{({ focused }) => <Text inverse={focused}>[side]</Text>}</Pressable>;
}
// A strip of links whose next page draws a moment later (a route still loading).
function Late({ got, seen, steals, api }: { got: string[]; seen: string[]; steals: string[]; api: { active: (on: boolean) => void } }) {
  const [v, setV] = useState('a');
  const [active, setActive] = useState(true);
  api.active = setActive;
  return (
    <FocusRoot active={active}><Watch steals={steals} /><Box dir="column"><Side seen={seen} />
      {v === 'a'
        ? <Box key="a" dir="column"><Tabs label="Views" items={tabs} value={v} onChange={(x) => { got.push(x); setTimeout(() => setV(x), 300); }}><Text>body a</Text></Tabs></Box>
        : <Box key={v} dir="column"><Text>head</Text><Tabs label="Views" items={tabs} value={v} onChange={(x) => { got.push(x); setV(x); }}><Text>{`body ${v}`}</Text></Tabs></Box>}
    </Box></FocusRoot>
  );
}
test('carry: a strip drawn while the scope is inactive does not take the carry', async () => {
  const got: string[] = []; const seen: string[] = []; const steals: string[] = []; const api = { active: (_: boolean) => {} };
  t = await drawTest(<Late got={got} seen={seen} steals={steals} api={api} />, { width: 60, height: 8 });
  await t.settle();
  t.mockInput.pressTab(); await t.settle();
  t.mockInput.pressTab(); await t.settle();
  t.mockInput.pressArrow('right'); await t.settle();
  api.active(false); await t.settle();
  steals.length = 0;
  await new Promise((r) => setTimeout(r, 450)); await t.settle(); await t.settle();
  expect(got).toEqual(['b']);
  expect(steals).toEqual([]);
});
test('moved on: a carry ends with the person\'s next key, so a strip drawn later takes nothing back', async () => {
  const got: string[] = []; const seen: string[] = []; const steals: string[] = []; const api = { active: (_: boolean) => {} };
  t = await drawTest(<Late got={got} seen={seen} steals={steals} api={api} />, { width: 60, height: 8 });
  await t.settle();
  t.mockInput.pressTab(); await t.settle();
  t.mockInput.pressTab(); await t.settle();
  t.mockInput.pressArrow('right'); await t.settle();
  t.mockInput.pressTab({ shift: true }); await t.settle();
  await new Promise((r) => setTimeout(r, 450)); await t.settle(); await t.settle();
  seen.length = 0; t.mockInput.pressKey('x'); await t.settle();
  expect(seen[0]).toBe('side');
});
