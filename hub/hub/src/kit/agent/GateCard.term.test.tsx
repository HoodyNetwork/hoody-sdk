// GateCard.term: the approval must be impossible to miss and safe. Arrival focus on the card itself (typed words decide
// nothing), the arming window, y / n only on the card's buttons, nothing decided by keys typed into the composer, the card's
// frame and words, a lost answer.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot, TextInput } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { act, focusedNode, getByRole, queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import { Button } from '../controls/Button';
import { DecidedLine, GateCard, type GateChoice, type GateView } from './GateCard';
import modeStrings from './ApprovalMode.strings.en.json';
import german from './ApprovalMode.strings.de.json';
import { withGateArm } from './gateArm';
import { GateAskedContext } from './gateBring';

const GATE: GateView = { kind: 'confirm', risk: 'writes files', tool: 'bash', params: { command: 'rm -rf build && npm run build', cwd: '/home/ada/dash' }, offerSession: true };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let restore: (() => void) | null = null;
afterEach(() => { restore?.(); restore = null; });

// The kit Stop question opens on Cancel: Tab to its yes (Stop tracking anyway) and press it.
async function stopYes(t: TestTerm): Promise<void> {
  t.mockInput.pressTab();
  await t.settle();
  t.mockInput.pressEnter();
  await t.settle();
}
/** Tab until the focused node is named `name` (at most 6 presses); fails when it never is. */
async function tabTo(t: TestTerm, name: string): Promise<void> {
  for (let i = 0; i < 6; i++) {
    t.mockInput.pressTab();
    await t.settle();
    if (focusedNode(semanticsOf(t.renderer as never))?.name === name) return;
  }
  throw new Error(`Tab never reached "${name}"`);
}

function Harness({ typing, decided }: { typing: boolean; decided: Array<[GateChoice, string | undefined]> }) {
  const [draft, setDraft] = useState('');
  return (
    <FocusRoot>
      <Box dir="column" width={78}>
        <GateCard gate={GATE} pending={false} unknown={false} typing={typing}
          onDecide={(c, r) => decided.push([c, r])} onAnswer={() => {}} onCheck={() => {}} />
        <TextInput value={draft} onChange={setDraft} autoFocus={typing} sem={{ name: 'Message' }} />
      </Box>
    </FocusRoot>
  );
}

test('a decline that was refused says so on the question', async () => {
  restore = withGateArm(0);
  const got: string[] = [];
  const q: GateView = { kind: 'question', risk: '', question: 'Which port?', options: ['3000', '8080'] };
  const t = await drawTest(
    <FocusRoot><Box width={76}><GateCard gate={q} pending={false} unknown={false} typing={false} onDecide={() => {}} onAnswer={() => {}} onCheck={() => {}}
      onDecline={async (text) => { got.push(text); return { k: 'refused', code: 'not_sent' }; }} /></Box></FocusRoot>,
    { width: 80, height: 22 },
  );
  try {
    await t.settle();
    await tabTo(t, 'Cancel');
    t.mockInput.pressEnter();
    expect(await t.settle()).toContain('Comment (optional)');
    await tabTo(t, 'Decline to answer');
    t.mockInput.pressEnter();
    expect(await t.settle()).toContain("Your reply wasn't sent.");
    expect(got).toEqual(['I decline to answer.']);
  } finally { t.renderer.destroy(); }
});

// Every field of the card is off while the decline is on its way, so Show goes to the card itself.
test('Show for a question whose decline is on its way puts the keyboard on the card', async () => {
  restore = withGateArm(0);
  const q: GateView = { kind: 'question', risk: '', question: 'Which port?', options: [] };
  let ask: (n: number) => void = () => {};
  function Asked() {
    const [n, setN] = useState(0);
    ask = setN;
    return (
      <Box dir="column" width={76}>
        <GateAskedContext.Provider value={n}>
          <GateCard gate={q} pending={false} unknown={false} typing={false} onDecide={() => {}} onAnswer={() => {}} onCheck={() => {}} onDecline={() => new Promise(() => {})} />
        </GateAskedContext.Provider>
        <Button onPress={() => {}}>Beside</Button>
      </Box>
    );
  }
  const t = await drawTest(<FocusRoot><Asked /></FocusRoot>, { width: 80, height: 22 });
  const on =() => focusedNode(semanticsOf(t.renderer as never))?.role;
  try {
    await t.settle();
    await tabTo(t, 'Cancel');
    t.mockInput.pressEnter();
    await t.settle();
    await tabTo(t, 'Decline to answer');
    t.mockInput.pressEnter();
    await t.settle();
    // The decline sent, the keyboard is on the card already (GateCard.next.term.test.tsx): the person goes elsewhere first.
    act(queryAllByRole(semanticsOf(t.renderer as never), 'button').find((b) => b.name === 'Beside')!, 'focus');
    await t.settle();
    expect(on()).not.toBe('region');
    ask(1);
    await t.settle();
    expect(on()).toBe('region');
  } finally { t.renderer.destroy(); }
});

test('Stop tracking restores a lost decline on the same question, cancelling the dialog keeps the hold', async () => {
  restore = withGateArm(0);
  const q: GateView = { kind: 'question', risk: '', question: 'Which port?', options: ['3000', '8080'] };
  let dismissed = 0;
  function Question() {
    const [unknown, setUnknown] = useState(false);
    return <GateCard gate={q} pending={false} unknown={unknown} typing={false} onDecide={() => {}} onAnswer={() => {}} onCheck={() => {}}
      onDecline={async () => { setUnknown(true); return { k: 'unknown' }; }}
      checkUnavailable={unknown ? undefined : 'Nothing to check'}
      onDismiss={unknown ? () => { dismissed++; setUnknown(false); } : undefined} dismissAttempt={unknown ? 'k:1' : undefined} />;
  }
  const t = await drawTest(<FocusRoot><OverlayHost><Box width={76}><Question /></Box></OverlayHost></FocusRoot>, { width: 80, height: 26 });
  try {
    await t.settle();
    await tabTo(t, 'Cancel');
    t.mockInput.pressEnter();
    await t.settle();
    await tabTo(t, 'Decline to answer');
    t.mockInput.pressEnter();
    expect(await t.settle()).toContain('Check again');
    await tabTo(t, 'Stop tracking');
    t.mockInput.pressEnter();
    expect(await t.settle()).toContain('Stop tracking this?');
    t.mockInput.pressEnter();
    expect(await t.settle()).toContain('Check again');
    expect(dismissed).toBe(0);
    await tabTo(t, 'Stop tracking');
    t.mockInput.pressEnter();
    await t.settle();
    await stopYes(t);
    expect(dismissed).toBe(1);
    const frame = await t.settle();
    expect(frame).toContain('[Cancel]');
    expect(frame).toContain('Send answer');
    expect(frame).not.toContain('Check again');
    await tabTo(t, 'Cancel');
  } finally { t.renderer.destroy(); }
});

test('a queued decline refused by the agent says so on the terminal card', async () => {
  const q: GateView = { kind: 'question', risk: '', question: 'Which port?', options: ['3000', '8080'] };
  const t = await drawTest(<FocusRoot><Box width={76}><GateCard gate={q} pending={false} unknown={false} typing={false}
    onDecide={() => {}} onAnswer={() => {}} onCheck={() => {}} declineRefused /></Box></FocusRoot>, { width: 80, height: 22 });
  try { expect(await t.settle()).toContain("Your reply wasn't sent."); }
  finally { t.renderer.destroy(); }
});

test('the card: framed, titled, the exact command, focused itself on arrival; Tab reaches Deny before Allow', async () => {
  restore = withGateArm(0);
  const decided: Array<[GateChoice, string | undefined]> = [];
  const t = await drawTest(<Harness typing={false} decided={decided} />, { width: 80, height: 20 });
  const f = await t.settle();
  expect(f).toContain('! Needs you');
  expect(f).toContain('Allow this action?');
  expect(f).toContain('Run a command');
  expect(f).toContain('rm -rf build && npm run build');
  expect(f).toContain('in /home/ada/dash');
  expect(f.indexOf('[Deny n]')).toBeLessThan(f.indexOf('[Allow once y]'));
  const at = (): string | undefined => focusedNode(semanticsOf(t.renderer as never))?.name;
  expect(at()).toBe('Your agent needs your approval');
  t.mockInput.pressEnter();
  await t.settle();
  expect(decided).toEqual([]);
  const stops: (string | undefined)[] = [];
  while (stops.length < 6 && at() !== 'Deny') { t.mockInput.pressTab(); await t.settle(); stops.push(at()); }
  expect(stops).toEqual(['Copy', 'Deny']); // the command's own Copy, then the answers
  t.mockInput.pressEnter();
  await t.settle();
  expect(decided).toEqual([['deny', undefined]]);
  t.renderer.destroy();
});

test('typed words decide nothing on arrival; y allows once only after Tab to a button', async () => {
  restore = withGateArm(0);
  const decided: Array<[GateChoice, string | undefined]> = [];
  const t = await drawTest(<Harness typing={false} decided={decided} />, { width: 80, height: 20 });
  await t.settle();
  await t.mockInput.typeText('yes, but not now');
  t.mockInput.pressEnter();
  await t.settle();
  expect(decided).toEqual([]);
  await tabTo(t, 'Deny');
  t.mockInput.pressKey('y');
  await t.settle();
  expect(decided).toEqual([['once', undefined]]);
  t.renderer.destroy();
});

test('a card that arrives while the person types in another field leaves the keyboard there', async () => {
  restore = withGateArm(0);
  for (const gate of [GATE, { kind: 'question', risk: '', question: 'What should it be called?', options: [] } as GateView]) {
    const decided: GateChoice[] = [];
    let show: () => void = () => {};
    function Page() {
      const [text, setText] = useState('');
      const [open, setOpen] = useState(false);
      show = () => setOpen(true);
      return (
        <FocusRoot><Box dir="column" width={78}>
          <TextInput value={text} onChange={setText} autoFocus sem={{ name: 'Search' }} />
          {/* `typing` false: the host knows its own message box only. */}
          {open ? <GateCard gate={gate} pending={false} unknown={false} typing={false} onDecide={(c) => decided.push(c)} onAnswer={() => {}} onCheck={() => {}} /> : null}
        </Box></FocusRoot>
      );
    }
    const t = await drawTest(<Page />, { width: 80, height: 20 });
    await t.mockInput.typeText('yes');
    show();
    await t.settle();
    await t.mockInput.typeText('terday');
    expect(await t.settle()).toContain('yesterday');
    expect(focusedNode(semanticsOf(t.renderer as never))?.name).toBe('Search');
    expect(decided).toEqual([]);
    t.renderer.destroy();
  }
});

test('a question answered in a field starts there: the typed words are the answer', async () => {
  restore = withGateArm(0);
  const got: unknown[] = [];
  const q: GateView = { kind: 'question', risk: '', question: 'What should it be called?', options: [] };
  const t = await drawTest(
    <FocusRoot><Box width={60}><GateCard gate={q} pending={false} unknown={false} typing={false} onDecide={() => {}} onAnswer={(a) => got.push(a)} onCheck={() => {}} /></Box></FocusRoot>,
    { width: 62, height: 20 },
  );
  await t.settle();
  await t.mockInput.typeText('yes, but shorter');
  expect(await t.settle()).toContain('yes, but shorter');
  expect(got).toEqual([]);
  await tabTo(t, 'Send answer');
  t.mockInput.pressEnter();
  await t.settle();
  expect(got).toEqual(['yes, but shorter']);
  t.renderer.destroy();
});

test('a question whose field cannot be used yet: the card itself takes the keyboard, not the page', async () => {
  restore = withGateArm(0);
  const q: GateView = { kind: 'question', risk: '', question: 'What should it be called?', options: [], blocked: 'policy' };
  const t = await drawTest(
    <FocusRoot><Box width={60}><GateCard gate={q} pending={false} unknown={false} typing={false} onDecide={() => {}} onAnswer={() => {}} onCheck={() => {}} /></Box></FocusRoot>,
    { width: 62, height: 20 },
  );
  await t.settle();
  expect(focusedNode(semanticsOf(t.renderer as never))?.role).toBe('region');
  t.renderer.destroy();
});

test('arming: presses in the first moment after the card appears do nothing', async () => {
  let now = 1_000;
  restore = withGateArm(600, () => now);
  const decided: Array<[GateChoice, string | undefined]> = [];
  const t = await drawTest(<Harness typing={false} decided={decided} />, { width: 80, height: 20 });
  expect(await t.settle()).toContain('a key already on its way');
  await tabTo(t, 'Deny');
  t.mockInput.pressEnter();
  t.mockInput.pressKey('y');
  t.mockInput.pressKey('n');
  await t.settle();
  expect(decided).toEqual([]);
  now += 600;
  await wait(650);
  const f = await t.settle();
  expect(f).not.toContain('a key already on its way');
  t.mockInput.pressKey('n');
  // A letter answers once its own moment is over with nothing typed after it.
  await t.settle();
  expect(decided).toEqual([]);
  await wait(650);
  expect(decided).toEqual([['deny', undefined]]);
  t.renderer.destroy();
});

test('typing in the composer: focus stays there, y and Enter are text, nothing is decided', async () => {
  restore = withGateArm(0);
  const decided: Array<[GateChoice, string | undefined]> = [];
  const t = await drawTest(<Harness typing decided={decided} />, { width: 80, height: 20 });
  await t.settle();
  await t.mockInput.typeText('yes');
  t.mockInput.pressEnter();
  await t.settle();
  expect(decided).toEqual([]);
  t.renderer.destroy();
});

test('pending, lost and decided', async () => {
  restore = withGateArm(0);
  const t = await drawTest(
    <FocusRoot>
      <Box dir="column" width={78}>
        <GateCard gate={GATE} pending unknown={false} typing={false} onDecide={() => {}} onAnswer={() => {}} onCheck={() => {}} />
        <GateCard gate={GATE} pending={false} unknown gone sent="once" typing onDecide={() => {}} onAnswer={() => {}} onCheck={() => {}} onDismiss={() => {}} />
        <DecidedLine d={{ kind: 'deny', tool: 'bash', text: 'rm -rf /' }} />
        <DecidedLine d={{ kind: 'once', tool: 'bash', text: 'npm test' }} />
      </Box>
    </FocusRoot>,
    { width: 80, height: 40 },
  );
  const f = await t.settle();
  expect(f).toContain('[… Allow once y]');
  expect(f).toContain('We lost the answer to your Allow');
  expect(f).toContain('[Check again]');
  expect(f).toContain('✗ Denied');
  expect(f).toContain('✓ Allowed once · Run a command · npm test');
  t.renderer.destroy();
});

test('a question: pick an option, send the answer', async () => {
  restore = withGateArm(0);
  const got: unknown[] = [];
  const q: GateView = { kind: 'question', risk: '', question: 'Which port?', options: ['3000', '8080'] };
  const t = await drawTest(
    <FocusRoot><Box width={60}><GateCard gate={q} pending={false} unknown={false} typing={false} onDecide={() => {}} onAnswer={(a) => got.push(a)} onCheck={() => {}} /></Box></FocusRoot>,
    { width: 62, height: 20 },
  );
  let f = await t.settle();
  expect(f).toContain('Which port?');
  expect(f).toContain('3000');
  // This test once sent nothing and asserted only the words. Nothing picked: Send answer is off
  // (GateCard.term.tsx line 308, `!ready`); ↓ in the options picks 8080, Tab reaches Send answer, Enter sends "8080"
  // (lines 272-283: value() and send()).
  getByRole(semanticsOf(t.renderer as never), 'button', { name: 'Send answer', disabled: true });
  t.mockInput.pressTab(); // the options: one stop
  await t.settle();
  t.mockInput.pressArrow('down');
  f = await t.settle();
  expect(f).toContain('(•) 8080');
  expect(got).toEqual([]);
  t.mockInput.pressTab();
  await t.settle();
  t.mockInput.pressEnter();
  await t.settle();
  expect(got).toEqual(['8080']);
  t.renderer.destroy();
});

// Catches the "Something else" branch (lines 272-276: the typed text is the answer; empty text is not ready).
test('a question: Something else opens a field; the typed words are the answer', async () => {
  restore = withGateArm(0);
  const got: unknown[] = [];
  const q: GateView = { kind: 'question', risk: '', question: 'Which port?', options: ['3000', '8080'] };
  const t = await drawTest(
    <FocusRoot><Box width={60}><GateCard gate={q} pending={false} unknown={false} typing={false} onDecide={() => {}} onAnswer={(a) => got.push(a)} onCheck={() => {}} /></Box></FocusRoot>,
    { width: 62, height: 24 },
  );
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  t.mockInput.pressArrow('up'); // from the first option back round to the last: Something else
  let f = await t.settle();
  expect(f).toContain('(•) Something else');
  expect(f).toContain('Your answer');
  getByRole(semanticsOf(t.renderer as never), 'button', { name: 'Send answer', disabled: true });
  t.mockInput.pressTab(); // the field
  await t.settle();
  await t.mockInput.typeText('9090 please');
  // Drawn before the Tab: typed keys land in one burst, and Send answer becomes a stop only once the render that holds
  // the typed text (`ready`) is done; a Tab before it would skip Send answer.
  f = await t.settle();
  expect(f).toContain('9090 please');
  t.mockInput.pressTab(); // Send answer
  await t.settle();
  t.mockInput.pressEnter();
  f = await t.settle();
  expect(got).toEqual(['9090 please']);
  t.renderer.destroy();
});

// The scenario file says "Stop tracking on a lost answer (terminal tests pin it)": nothing pressed it. Catches Lost
// (lines 118-127) and Unknown (lines 106-114) and the branches choosing them (lines 245, 307): the card offers only
// Check again and Stop tracking, never the choices again (a lost or unknown answer is never resent).
test('a lost answer to a question: only Check again and Stop tracking; each press reports; Send answer is gone', async () => {
  restore = withGateArm(0);
  let checks = 0;
  let dismissed = 0;
  const got: unknown[] = [];
  const q: GateView = { kind: 'question', risk: '', question: 'Which port?', options: ['3000', '8080'] };
  const t = await drawTest(
    <FocusRoot><OverlayHost><Box width={60}><GateCard gate={q} pending={false} unknown gone typing={false} onDecide={() => {}} onAnswer={(a) => got.push(a)} onCheck={() => { checks += 1; }} onDismiss={() => { dismissed += 1; }} dismissAttempt="k:1" /></Box></OverlayHost></FocusRoot>,
    { width: 62, height: 24 },
  );
  const f = await t.settle();
  expect(f).toContain('We lost your answer.');
  expect(f).toContain('[Check again]');
  expect(f).toContain('Stop tracking');
  expect(f).not.toContain('Send answer');
  await tabTo(t, 'Check again');
  t.mockInput.pressEnter();
  await t.settle();
  expect(checks).toBe(1);
  await tabTo(t, 'Stop tracking');
  t.mockInput.pressEnter();
  expect(await t.settle(), 'Stop tracking asks first').toContain('Stop tracking this?');
  expect(dismissed).toBe(0);
  await stopYes(t);
  expect(dismissed).toBe(1);
  expect(checks).toBe(1);
  expect(got).toEqual([]);
  t.renderer.destroy();
});

test('an approval whose answer may have gone through: no Deny or Allow, Check again and Stop tracking report', async () => {
  restore = withGateArm(0);
  let checks = 0;
  let dismissed = 0;
  const decided: GateChoice[] = [];
  const t = await drawTest(
    <FocusRoot><OverlayHost><Box width={78}><GateCard gate={GATE} pending={false} unknown typing={false} onDecide={(c) => decided.push(c)} onAnswer={() => {}} onCheck={() => { checks += 1; }} onDismiss={() => { dismissed += 1; }} dismissAttempt="k:1" /></Box></OverlayHost></FocusRoot>,
    { width: 80, height: 30 },
  );
  const f = await t.settle();
  expect(f).toContain('Your answer may have gone through');
  expect(f).not.toContain('[Deny');
  expect(f).not.toContain('[Allow once');
  await tabTo(t, 'Check again');
  t.mockInput.pressEnter();
  await t.settle();
  expect(checks).toBe(1);
  await tabTo(t, 'Stop tracking');
  t.mockInput.pressEnter();
  expect(await t.settle(), 'Stop tracking asks first').toContain('Stop tracking this?');
  expect(dismissed).toBe(0);
  await stopYes(t);
  expect(dismissed).toBe(1);
  t.mockInput.pressKey('y');
  await t.settle();
  expect(decided).toEqual([]);
  t.renderer.destroy();
});

for (const [language, strings] of [['en', modeStrings], ['de', german]] as const) {
  test('approval risk labels in ' + language, async () => {
    const original = { ...modeStrings };
    try {
      // The terminal binds the imported table when it draws the card.
      Object.assign(modeStrings, strings);
      for (const risk of ['read', 'write', 'destructive', 'high', 'credential_access', 'unknown', 'writes files'] as const) {
        const t = await drawTest(
          <FocusRoot><Box width={96}><GateCard gate={{ ...GATE, risk }} pending={false} unknown={false} typing={false}
            onDecide={() => {}} onAnswer={() => {}} onCheck={() => {}} /></Box></FocusRoot>,
          { width: 100, height: 24 },
        );
        try {
          const frame = await t.settle();
          expect(frame).toContain('npm run build');
          if (risk === 'unknown') {
            expect(frame).not.toContain('unknown');
            expect(frame).not.toMatch(/\(\s*\)/);
          } else {
            const words = risk === 'writes files' ? risk : strings[`am.risk.${risk}` as const];
            expect(frame).toContain('(' + words + ')');
          }
        } finally { t.renderer.destroy(); }
      }
    } finally { Object.assign(modeStrings, original); }
  });
}
