// Scripts at 80x24, where the Test tab's Answer and the Code tab's conflict banner sit out of view:
//   - Send: the answer's verdict also shows by Send, so a passing and a failing answer never draw the same screen (the
//     Answer section is under the save form, below the fold, and both screens were byte for byte alike). The verdict is
//     the request's: a changed address takes it away, and a held answer (a 5xx may not have run once) never shows one.
//   - A conflict (somebody saved first) is the banner over the editor's alone, as live: its choices in the save bar on a
//     short screen wait on the burst class (todo). Whether it stands is read from the page's tree (the banner's Load is
//     there exactly while it does, once the editor is drawn), since after a Restore the banner is above the fold. A
//     refused save or Restore draws live's own refusal ("Couldn't save") where the person is. How a conflict is settled
//     is live's (todo: bound to the retry's operation id).
//   - Load the saved version loads it at once, as live does. Asking first while the draft holds edits waits on the burst
//     class (todo): keys of one read that outrun the page's drawing. A burst that reaches Load ends as live's: the newer
//     revision loaded, nothing saved.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type Role } from '../../term/prim/semantics';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const ORDERS_TEST = '/scripts?sel=atlas.00a1~orders%2F%5Bid%5D.ts&tab=test';
const WEATHER_CODE = '/scripts?sel=atlas.00a1~weather.ts&tab=code';
/** A confirm before Load replaces edits: never drawn while Load loads at once (the burst-class todo below). */
const ASK = 'Replace your unsaved edits?';

const tree = () => {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  return semanticsOf({ root: r.root, stdin: r.stdin });
};
const nodes = (role: Role, name: string | RegExp) => queryAllByRole(tree(), role, { name });
const draft = (): string | undefined => nodes('textbox', 'Script code')[0]?.value;
async function until(ok: (f: string) => boolean, ms = 20_000): Promise<string> {
  const end = performance.now() + ms;
  while (!ok(s!.frame) && performance.now() < end) { await new Promise((r) => setTimeout(r, 250)); await s!.settle(); }
  return s!.frame;
}
/** `until`, then the condition itself asserted: a wait that ran out fails here, never passes in silence. */
async function sure(ok: (f: string) => boolean, what: string, ms = 10_000): Promise<string> {
  const f = await until(ok, ms);
  expect(ok(f), `${what}\n${f}`).toBe(true);
  return f;
}
function clean(): void {
  expect(s!.trapsAt).toEqual([]);
  expect(s!.failures).toEqual([]);
  expect(s!.frame).not.toContain('could not be drawn');
}
async function press(role: Role, name: string | RegExp): Promise<void> {
  await until(() => nodes(role, name).length > 0);
  const [n] = nodes(role, name);
  expect(n, s!.frame).toBeDefined();
  act(n!, 'press');
  await s!.settle();
}
/** Bytes as one terminal read: keys a fast typist or a paste sends before the page draws again. */
const burst = (bytes: string) => (s!.renderer as unknown as { stdin: { emit(e: 'data', b: Buffer): unknown } }).stdin.emit('data', Buffer.from(bytes));
async function drain(): Promise<void> { for (let i = 0; i < 4; i++) await s!.settle(); }
/** The line Send is on. */
const sendLine = (f: string): string => f.split('\n').find((l) => /▷ Send/.test(l)) ?? '';

/** Send on the Test tab, then the screen once the answer is in (Show body or Show answer appears with it). */
async function sendAndRead(fx: string | null): Promise<string> {
  s = await renderPage({ page: 'scripts', fx, path: ORDERS_TEST, cols: 80, rows: 24, settleMs: 3000 });
  await press('button', 'Send');
  await until(() => nodes('button', /Show (body|answer)/).length > 0);
  await s.settle();
  return s.frame;
}
/** The Code tab of a script whose save the computer refuses (another save came first), the draft edited and the save
 *  pressed: the conflict stands with unsaved edits. Answers the draft. */
async function conflictWithEdits(): Promise<{ saved: string; edited: string }> {
  s = await renderPage({ page: 'scripts', fx: 'conflict', path: WEATHER_CODE, cols: 80, rows: 24, settleMs: 3000 });
  await until(() => nodes('textbox', 'Script code').length > 0);
  const saved = draft();
  expect(saved, s.frame).toBeDefined();
  const [field] = nodes('textbox', 'Script code');
  act(field!, 'focus');
  await s.settle();
  act(field!, 'type', 'x');
  await s.settle();
  await s.keys.press('s', { ctrl: true });
  await sure((x) => x.includes('Somebody saved first'), 'the conflict is said');
  const edited = draft();
  expect(edited).not.toBe(saved);
  return { saved: saved!, edited: edited! };
}
/** The banner's Load the saved version: the conflict's only one (live has no conflict choices in the save bar). */
const bannerLoad = () => nodes('button', 'Load the saved version').at(-1);
/** The conflict stands: the banner and its Load are in the tree (on screen or scrolled out of view). */
const conflictUp = (): boolean => nodes('button', 'Load the saved version').length > 0;
/** The conflict is settled: the Code tab draws its editor (while the file is read it draws neither the editor nor the
 *  banner, so no Load says nothing then) and its banner's Load is gone. */
const conflictGone = (): boolean => nodes('textbox', 'Script code').length > 0 && !conflictUp();

test('80x24: a passing and a failing test answer read differently where Send is', async () => {
  const passed = await sendAndRead(null);
  expect(sendLine(passed)).toMatch(/Send\s+● Passed · 200\s+41 ms/);
  clean();
  s!.close(); s = null;
  const failed = await sendAndRead('testFails');
  expect(sendLine(failed)).toMatch(/Send\s+✗ Failed · 404\s+120 ms/);
  clean();
  expect(failed).not.toBe(passed);
}, 180_000);

test('80x24: a 5xx answer is held (it may not have run once): no verdict by Send', async () => {
  const f = await sendAndRead('testPending');
  expect(sendLine(f)).not.toMatch(/Passed|Failed/);
  expect(f).toContain('Send again');
  clean();
}, 180_000);

test('80x24: the verdict by Send is the request\'s: a changed address takes it away', async () => {
  const f = await sendAndRead(null);
  expect(sendLine(f)).toContain('Passed · 200');
  const [address] = nodes('textbox', 'Address');
  expect(address, f).toBeDefined();
  act(address!, 'focus');
  await s!.settle();
  act(address!, 'type', '7');
  await drain();
  expect(sendLine(s!.frame)).not.toMatch(/Passed|Failed/);
  clean();
}, 180_000);

// A Restore refused by a newer save at 80x24: the banner that says so is above the fold (live). Saying it in the save bar,
// with its choices, moved the focus onto Discard after Keep my version, so it waits on the burst class.
test.todo('STRUCTURAL-TODO "burst class": conflict choices in the save bar on short screens (focus lands on Discard after Keep)');

test('80x24: keys typed in the editor never load the saved version; Load loads it at once, as live', async () => {
  const { saved, edited } = await conflictWithEdits();
  // One read of keys while the editor has them: the letters and Enter are text, never the banner's Load.
  burst('Ll\r');
  await drain();
  const after = draft();
  expect(after).toContain('Ll');
  expect(after?.length).toBe(edited.length + 3);
  expect(conflictUp(), s!.frame).toBe(true);
  act(bannerLoad()!, 'press');
  // Only a fresh read that answered settles the conflict (a Discard or a failed read leaves it standing).
  await sure(() => conflictGone(), 'Load settles the conflict');
  expect(s!.frame).not.toContain(ASK);
  expect(draft()).toBe(saved);
  clean();
}, 180_000);

// Keys of one read that reach Load before the page draws what they did (the terminal's editor reports an edit later,
// and a confirm's buttons keep their last press handler until it closes) are the burst class: until it is fixed, Load
// loads at once, as live.
test.todo('STRUCTURAL-TODO "burst class": ask before replacing unsaved edits');

// Enter on the banner's Load, then Tab and Enter in the same read (a fast typist, a paste), each from a fresh conflict
// with edits: live's outcome, the newer revision loaded and nothing saved. In this fixture a save is refused as stale
// (another save came first), so a save the burst reached would bring the conflict back; a Discard it reached would
// leave it.
for (const bytes of ['\r\t\r', '\r\t\t\r']) {
  test(`80x24: ${JSON.stringify(bytes)} in one read on Load: the saved version is loaded, nothing is saved (live)`, async () => {
    const { saved } = await conflictWithEdits();
    act(bannerLoad()!, 'focus');
    await s!.settle();
    burst(bytes);
    await drain();
    await sure(() => conflictGone(), 'the conflict is settled by the load');
    // A while later still: nothing the burst pressed after Load wrote anything or brought the conflict back.
    await drain();
    await new Promise((r) => setTimeout(r, 1500));
    await drain();
    const f = s!.frame;
    expect(conflictGone(), f).toBe(true);
    expect(f).not.toContain(ASK);
    expect(f).not.toMatch(/Saving|Saved\.|Saved, but/);
    expect(draft()).toBe(saved);
    clean();
  }, 180_000);
}

// The editor settles a conflict as live does (useEditor.ts is live's): a settlement bound to the retry's own operation id
// is a structural change, not made here. Each case below waits on it.
test.todo('STRUCTURAL-TODO "Scripts editor conflict settlement bound to the retry\'s operation id": a Check proving an earlier Restore committed never clears a newer Save\'s conflict, even when the reread fails');
test.todo('STRUCTURAL-TODO "Scripts editor conflict settlement bound to the retry\'s operation id": a retried save held unknown, then proved written by Check again, settles its own conflict');
test.todo('STRUCTURAL-TODO "Scripts editor conflict settlement bound to the retry\'s operation id": a retried save the check refuses keeps the conflict and both choices');
test.todo('STRUCTURAL-TODO "Scripts editor conflict settlement bound to the retry\'s operation id": settling the conflict closes the save\'s own REVISION_MISMATCH refusal with it');

test('80x24: a Restore refused as REVISION_MISMATCH: live\'s refusal is on screen, where the person is', async () => {
  s = await renderPage({ page: 'scripts', fx: 'conflictRefused', path: WEATHER_CODE, cols: 80, rows: 24, settleMs: 3000 });
  await press('button', /Preview/);
  await press('button', 'Restore this version');
  await sure(() => conflictUp(), 'the conflict stands');
  // On screen, not only in the tree: the banner over the editor is above the fold, the refusal is not.
  const f = await sure((x) => x.includes("Couldn't save"), 'the refusal is drawn');
  expect(f).toContain('The script changed while you were editing.');
  await drain();
  expect(s.frame).toContain("Couldn't save");
  clean();
}, 180_000);

test('80x24: a save refused as REVISION_MISMATCH draws live\'s refusal; Keep my version settles the conflict', async () => {
  s = await renderPage({ page: 'scripts', fx: 'conflictRefused', path: WEATHER_CODE, cols: 80, rows: 24, settleMs: 3000 });
  await until(() => nodes('textbox', 'Script code').length > 0);
  const [field] = nodes('textbox', 'Script code');
  act(field!, 'focus');
  await s.settle();
  act(field!, 'type', 'x');
  await s.settle();
  await s.keys.press('s', { ctrl: true });
  await sure((x) => x.includes('Somebody saved first'), 'the conflict is said');
  let f = await sure((x) => x.includes("Couldn't save"), 'the refusal is drawn');
  await drain();
  f = s.frame;
  expect(f).toContain("Couldn't save");
  await press('button', 'Keep my version');
  await sure((x) => conflictGone() && !x.includes('Somebody saved first'), 'Keep my version settles the conflict');
  expect(draft()).toContain('x');
  clean();
}, 180_000);
