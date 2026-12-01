// The secrets gate replays an acting shot's action before judging its state (secrets.ts replayActing), with the same
// replay environment as the goldens gate (shot-replay.ts replayEnvOf): the reached state is judged before held answers
// go, typed secret text becomes a needle, a throw or a page failure is an error. The gate itself runs pages in child
// processes (refused in term tests): here, replayActing on a session stand-in, and the wiring of the case loop.
import { expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { replayEnvOf } from './shot-replay';
import { actingReady, blankRevealed, failuresSince, pageLine, pagesForChanged, pressesReveal, redactedReasons, replayActing, type PageOut } from './secrets';
import { REVEAL_CASES } from './golden-guard';

test('replayEnvOf: the tree from the semantics module, the size, and a wheel notch as an SGR mouse report', async () => {
  const sent: string[] = [];
  let settled = 0;
  const renderer = { root: { id: 'root' }, stdin: { emit: (_e: 'data', b: Buffer) => { sent.push(b.toString()); } } };
  const tree = [{ role: 'button', name: 'Make key', states: {}, box: [0, 0, 8, 1], children: [] }];
  const sem = { semanticsOf: (r: never) => ((r as { root: unknown }).root === renderer.root ? tree : []), renderableOf: () => null };
  const env = replayEnvOf({ renderer, settle: async () => { settled++; } }, 120, 40, sem);
  expect(env.cols).toBe(120);
  expect(env.rows).toBe(40);
  expect(env.tree()).toBe(tree as never);
  await env.wheel!(4, 2, 'down');
  await env.wheel!(0, 0, 'up');
  expect(sent).toEqual(['\x1b[<65;5;3M', '\x1b[<64;1;1M']);
  expect(settled).toBe(2);
});

/** A page session stand-in: a frame, held answers that change it when let go, failures, keys and clicks recorded. */
function session(o: { frame: string; afterRelease?: string; failOnPress?: boolean }) {
  const s = {
    frame: o.frame,
    failures: [] as unknown[],
    typed: [] as string[],
    keys: {
      press: async () => { if (o.failOnPress) s.failures.push({ message: 'boom' }); },
      type: async (t: string) => { s.typed.push(t); },
    },
    click: async () => {},
    settle: async () => s.frame,
    releaseHeld: async () => { if (o.afterRelease !== undefined) s.frame = o.afterRelease; return s.frame; },
  };
  return s;
}
const field = { role: 'textbox', name: 'API key', states: { secret: true }, box: [0, 2, 30, 1] as [number, number, number, number], children: [] };
const env = (tree: unknown[] = [field]) => ({ tree: () => tree as never, cols: 120, rows: 40 });

test('the reached state is judged before held answers are let go: a transient leak is still read', async () => {
  const s = session({ frame: 'Copied hdy_SHOTONLY_CANARY to the clipboard', afterRelease: 'Keys' });
  const seen: string[] = [];
  const r = await replayActing(s, [{ press: 'Enter' }], env(), { shot: () => seen.push(s.frame), secretTyped: () => {} });
  expect(r).toEqual({ replayed: true, why: null, error: null });
  expect(seen).toEqual(['Copied hdy_SHOTONLY_CANARY to the clipboard']);
  expect(s.frame).toBe('Keys');
});

test('what the action types into a secret field becomes a needle', async () => {
  const s = session({ frame: '' });
  const typed: string[] = [];
  const r = await replayActing(s, [{ fill: 'API key', text: 'hdy_typed_in_shot_42' }], env(), { shot: () => {}, secretTyped: (v) => typed.push(v) });
  expect(r.replayed).toBe(true);
  expect(s.typed).toEqual(['hdy_typed_in_shot_42']);
  expect(typed).toEqual(['hdy_typed_in_shot_42']);
  // A plain field's text is meant to show: no needle.
  const plain = { ...field, name: 'Name', states: {} };
  const typed2: string[] = [];
  await replayActing(session({ frame: '' }), [{ fill: 'Name', text: 'my-server-name' }], env([plain]), { shot: () => {}, secretTyped: (v) => typed2.push(v) });
  expect(typed2).toEqual([]);
});

test('a page failure during the action, or a throwing replay, is an error; an action the terminal cannot replay is a reason', async () => {
  const failing = await replayActing(session({ frame: '', failOnPress: true }), [{ press: 'Enter' }], env(), { shot: () => {}, secretTyped: () => {} });
  expect(failing.replayed).toBe(true);
  expect(failing.error).toMatch(/the page failed during the replayed action \(1 failure/);
  const s = session({ frame: '' });
  s.keys.press = async () => { throw new Error('engine gone'); };
  const threw = await replayActing(s, [{ press: 'Enter' }], env(), { shot: () => {}, secretTyped: () => {} });
  expect(threw).toMatchObject({ replayed: false, why: null });
  expect(threw.error).toMatch(/^the replay threw: engine gone/);
  const hover = await replayActing(session({ frame: '' }), [{ hover: 'Help' }], env(), { shot: () => { throw new Error('not judged'); }, secretTyped: () => {} });
  expect(hover).toMatchObject({ replayed: false, error: null });
  expect(hover.why).toMatch(/hover/);
});

test('the case loop passes each case its steps, waitForText and world; reveal shots keep their secret cells at both sizes', () => {
  const src = fs.readFileSync(path.join(import.meta.dir, 'secrets.ts'), 'utf8');
  expect(src).toContain('for (const c of cases) await drive(c.name, c.fx, c.path, [], c.steps, c.waitForText, c);');
  expect(src).toContain('casesOf(page, staticSkipped)');
  expect(src).toMatch(/shot\(`\$\{label\}@120x40`, reveal\);\s+await s\.resize\(80, 24\);\s+shot\(`\$\{label\}@80x24`, reveal\);/);
  expect(REVEAL_CASES.vault).toContain('shot-value-shown');
  // The goldens gate builds the same environment (one implementation).
  expect(fs.readFileSync(path.join(import.meta.dir, 'goldens.ts'), 'utf8')).toContain('replayEnvOf(s, cols, rows, semMod as never)');
});

test('an action that clicks a reveal control reaches an intended reveal; other actions do not', () => {
  expect(pressesReveal([{ click: 'role=button[name="Show value"]' }])).toBe(true);
  expect(pressesReveal([{ click: 'role=button[name="Show value"]' }, { click: 'role=radio[name="Raw"]' }])).toBe(true);
  expect(pressesReveal([{ click: "role=button[name='Show']" }])).toBe(true);
  expect(pressesReveal([{ click: 'role=button[name="New entry"]' }, { fill: 'Value', text: 'x' }])).toBe(false);
  expect(pressesReveal([{ press: 'Enter' }])).toBe(false);
});

test('a later step that waits for a held answer: the state an earlier step reached is judged before the release', async () => {
  // Step 1 shows a toast with the secret; step 2's target is drawn only by a held answer, whose release ends the toast.
  const s = session({ frame: 'Copied hdy_TRANSIENT_CANARY', afterRelease: 'Keys' });
  let released = false;
  const next = { role: 'button', name: 'Next', states: {}, box: [0, 5, 6, 1] as [number, number, number, number], children: [] };
  const release = s.releaseHeld;
  s.releaseHeld = async () => { released = true; return release(); };
  const seen: string[] = [];
  const r = await replayActing(s, [{ press: 'Enter' }, { click: 'role=button[name="Next"]' }], { tree: () => (released ? [next] : []) as never, cols: 120, rows: 40 }, { shot: () => seen.push(`reached:${s.frame}`), secretTyped: () => {}, held: (tag) => seen.push(`${tag}:${s.frame}`) });
  expect(r.replayed).toBe(true);
  expect(seen[0]).toBe('before-release-1:Copied hdy_TRANSIENT_CANARY');
  // A step the terminal cannot replay after a first one: the partly replayed state is judged too.
  const p: string[] = [];
  const part = await replayActing(session({ frame: 'Shown hdy_PARTIAL_CANARY' }), [{ press: 'Enter' }, { hover: 'Help' }], env(), { shot: () => { throw new Error('not reached'); }, secretTyped: () => {}, held: (tag) => p.push(tag) });
  expect(part.replayed).toBe(false);
  expect(p).toEqual(['partial']);
});

test('what keys type into a focused secret field becomes a needle (a keys shot types its password key by key)', async () => {
  const pw = { ...field, name: 'New password', states: { secret: true, focused: true } };
  const typed: string[] = [];
  const keys = (t: string) => [...t].map((c) => ({ press: c }));
  await replayActing(session({ frame: '' }), [...keys('hunter22x'), { press: 'Backspace' }, { press: 'Tab' }], env([pw]), { shot: () => {}, secretTyped: (v) => typed.push(v) });
  expect(typed).toEqual(['hunter22']);
  // A short PIN (4 or more) is a needle too; one or two characters (a fixture "pw") would match everywhere and is not.
  const short: string[] = [];
  await replayActing(session({ frame: '' }), keys('4829'), env([pw]), { shot: () => {}, secretTyped: (v) => short.push(v) });
  await replayActing(session({ frame: '' }), keys('pw'), env([pw]), { shot: () => {}, secretTyped: (v) => short.push(v) });
  expect(short).toEqual(['4829']);
  // Keys into a plain focused field are meant to show.
  const plain: string[] = [];
  await replayActing(session({ frame: '' }), keys('my-server'), env([{ ...pw, name: 'Name', states: { focused: true } }]), { shot: () => {}, secretTyped: (v) => plain.push(v) });
  expect(plain).toEqual([]);
  // A masked field grows a cell per key (Secret.term.tsx sizes its box to the bullets): still one run, one needle.
  let width = 16;
  const growing = { tree: () => [{ ...pw, box: [0, 2, width, 1] }] as never, cols: 120, rows: 40 };
  const sess = session({ frame: '' });
  const press = sess.keys.press;
  sess.keys.press = async () => { await press(); width += 1; };
  const long: string[] = [];
  await replayActing(sess, [...keys('correct-horse-battery-staple'), { press: 'Tab' }], growing, { shot: () => {}, secretTyped: (v) => long.push(v) });
  expect(long).toEqual(['correct-horse-battery-staple']);
});

test('a reveal exempts only the field its pressed toggle shows: a second field still concealed, or an unrelated Show, exempts nothing', () => {
  const box = (y: number): [number, number, number, number] => [0, y, 20, 1];
  const shown = { role: 'group', name: 'Value', states: { secret: true }, box: box(0), children: [{ role: 'button', name: 'Hide value', states: { pressed: true }, box: [14, 0, 6, 1] as [number, number, number, number], children: [] }] };
  const concealed = { role: 'group', name: 'Other', states: { secret: true }, box: box(1), children: [{ role: 'button', name: 'Show value', states: { pressed: false }, box: [14, 1, 6, 1] as [number, number, number, number], children: [] }] };
  const frame = 'hdy_SHOWN_ON_PURPOSE\nhdy_STILL_HIDDEN_BUG';
  const out = blankRevealed(frame, [shown, concealed] as never);
  expect(out).not.toContain('hdy_SHOWN_ON_PURPOSE');
  expect(out).toContain('hdy_STILL_HIDDEN_BUG');
  // "Show more" named by a click is a reveal name (pressesReveal) yet presses no field's toggle: nothing is blanked.
  expect(pressesReveal([{ click: 'role=button[name="Show more"]' }])).toBe(true);
  expect(blankRevealed(frame, [{ ...shown, children: [] }, concealed] as never)).toBe(frame);
});

// A strict-global trap an action handler catches itself never becomes a page failure (render.ts keeps it in `trapsAt`):
// the gate once read `failures` only, so such an action passed.
test('a DOM-global trap during the action is an error though the page records no failure; a trap from before the action is not', async () => {
  const s = Object.assign(session({ frame: '' }), { trapsAt: ['document at src/kit/old.ts:3:1'] as string[] });
  s.keys.press = async () => { s.trapsAt = [...s.trapsAt, 'localStorage at src/pages/keys/view.tsx:41:9']; };
  const r = await replayActing(s, [{ press: 'Enter' }], env(), { shot: () => {}, secretTyped: () => {} });
  expect(s.failures).toEqual([]);
  expect(r.replayed).toBe(true);
  expect(r.error).toBe('1 DOM-global trap(s) fired during the replayed action (the live terminal Hub crashes there): localStorage at src/pages/keys/view.tsx:41:9');
  // Nothing new: no error.
  const quiet = Object.assign(session({ frame: '' }), { trapsAt: ['document at src/kit/old.ts:3:1'] });
  expect((await replayActing(quiet, [{ press: 'Enter' }], env(), { shot: () => {}, secretTyped: () => {} })).error).toBeNull();
  // A partly replayed action and a secret flow count them the same way (failuresSince, one reader).
  const part = Object.assign(session({ frame: '' }), { trapsAt: [] as string[] });
  part.keys.press = async () => { part.trapsAt = ['window at src/kit/x.ts:1:1']; };
  const p = await replayActing(part, [{ press: 'Enter' }, { click: 'role=button[name="Nowhere"]' }], env(), { shot: () => {}, secretTyped: () => {} });
  expect(p.replayed).toBe(false);
  expect(p.why).not.toBeNull();
  expect(p.error).toMatch(/1 DOM-global trap\(s\) fired during the replayed action/);
  const both = { failures: [] as unknown[], trapsAt: [] as string[] };
  const since = failuresSince(both, 'the flow');
  expect(since()).toBeNull();
  both.failures.push({}); both.trapsAt.push('navigator at src/a.ts:2:2');
  expect(since()).toBe('the page failed during the flow (1 failure(s)); 1 DOM-global trap(s) fired during the flow (the live terminal Hub crashes there): navigator at src/a.ts:2:2');
  const src = fs.readFileSync(path.join(import.meta.dir, 'secrets.ts'), 'utf8');
  expect(src).toContain("const flowFailed = failuresSince(s, 'the flow');");
});

// A replay reason quotes the shot's selector, and a never-drawn shot's reason quotes its step: both went into the text
// and JSON reports as they were, while the unsettled text and the flow errors beside them were redacted.
test('skip reasons are redacted before they are cut or printed: a needle in a skipped selector is in neither report', async () => {
  const CANARY = 'hdy_Qz7cnrySKIPPED4Lp9TvWx';
  const pad = 'x'.repeat(140);
  // The real reasons: a hover step (staticSkip) and a click that finds no target, each naming its selector.
  const hover = await replayActing(session({ frame: '' }), [{ hover: `text=${CANARY}` }], env(), { shot: () => {}, secretTyped: () => {} });
  const miss = await replayActing(session({ frame: '' }), [{ click: `role=button[name="${pad} ${CANARY}"]` }], env([]), { shot: () => {}, secretTyped: () => {} });
  expect(hover.why).toContain(CANARY);
  expect(miss.why).toContain(CANARY.slice(0, 12));
  const said = redactedReasons({
    notReplayed: [{ label: 'shot-a', why: hover.why! }, { label: 'shot-b', why: miss.why! }],
    staticSkipped: { 'shot-c': hover.why! },
    flowErrors: [`shot-d: the replay threw: no node ${CANARY}`],
    unsettled: [`shot-e: waiting on ${CANARY}`],
  }, [CANARY]);
  const out: PageOut = { page: 'keys', cases: ['a'], states: 1, needles: 1, reveals: 0, canaries: 0, leaks: [], unsettled: said.unsettled, notReplayed: said.notReplayed, staticSkipped: said.staticSkipped, error: `secret flows: ${said.flowErrors.join('; ')}`, ms: 1 };
  for (const report of [JSON.stringify({ results: [out] }), pageLine(out, 0)]) {
    expect(report).not.toContain(CANARY);
    // Not a part of it either: the cut at 160 characters falls inside the value of shot-b, after the redaction.
    for (let k = 0; k + 8 <= CANARY.length; k++) expect(report.includes(CANARY.slice(k, k + 8)), CANARY.slice(k, k + 8)).toBe(false);
    expect(report).toContain('«secret ');
  }
  // The reasons stay useful: the label, the step kind, and why.
  expect(said.notReplayed[0]).toMatch(/^shot-a \(hover .*a terminal has no pointer hover\)$/);
  expect(said.staticSkipped['shot-c']).toContain('hover');
  // The child's result is assembled through it.
  const src = fs.readFileSync(path.join(import.meta.dir, 'secrets.ts'), 'utf8');
  expect(src).toContain('const said = redactedReasons({ notReplayed, staticSkipped, flowErrors, unsettled }, needles.keys());');
  expect(src).not.toMatch(/\{ notReplayed \}|\{ staticSkipped \}/);
  expect(src).toContain('process.stdout.write(pageLine(out, bad.length));');
});

// The gate once had its own readiness rule (white space folded only, the semantics text accepted at 120x40): it could
// replay an action the goldens gate skips, and skip one it replays.
test('an acting shot is ready by the goldens gate\'s rule: the text on the frame, case folded, read inside its column; the tree alone is not readiness', async () => {
  const page = (frame: string) => ({ frame, settle: async () => frame });
  // Wrapped inside the page column beside the nav: the nav's words sit between the two halves in the raw rows.
  const wrapped = ['│ Home     │ Give the key a   │', '│ Keys     │ name first       │'].join('\n');
  expect(await actingReady(page(wrapped), 'Give the key a name first', { ms: 0 })).toBe(true);
  // The kit draws some labels in capitals the web capitalises in CSS.
  expect(await actingReady(page('  WHAT YOU GET  '), 'What you get', { ms: 0 })).toBe(true);
  // On no frame row: not ready, whatever the semantics tree says (the old rule read the tree here).
  expect(await actingReady(page('Loading…'), 'Make key', { ms: 0 })).toBe(false);
  // It waits as the goldens gate does: a text that comes after a further settle is readiness.
  let n = 0;
  const late = { get frame() { return n >= 2 ? 'Make key' : 'Loading…'; }, settle: async () => { n++; } };
  expect(await actingReady(late, 'Make key', { ms: 2000, stepMs: 5 })).toBe(true);
  const src = fs.readFileSync(path.join(import.meta.dir, 'secrets.ts'), 'utf8');
  expect(src).toContain('awaitText(s, () => waitShown(s.frame, null, text), o)');
  expect(src).toContain('!(await actingReady(s, waitForText))');
  expect(src).not.toContain('async function waitText(');
  expect(fs.readFileSync(path.join(import.meta.dir, 'goldens.ts'), 'utf8')).toContain('awaitText(s, () => waitShown(s.frame, atWait ? null : treeText(), c.waitForText!))');
});

// --changed once selected pages by a list of script names that lacked what the gate had come to depend on.
test('a change to anything the gate runs through selects every page: shot-replay.ts, golden-guard.ts, and each script secrets.ts names', () => {
  const all = ['keys', 'vault', 'notes'];
  for (const f of ['scripts/term/shot-replay.ts', 'scripts/term/golden-guard.ts', 'hub/scripts/term/wait-text.ts', 'scripts/term/secrets.allow.json']) expect(pagesForChanged([f], all), f).toEqual(all);
  const src = fs.readFileSync(path.join(import.meta.dir, 'secrets.ts'), 'utf8');
  const named = [...src.matchAll(/from '\.\/([\w.-]+)'|import\.meta\.dir, '([\w.-]+\.ts)'/g)].map((m) => (m[1] ? `${m[1]}.ts` : m[2]!));
  expect(named).toContain('shot-replay.ts');
  expect(named).toContain('golden-guard.ts');
  for (const f of named) expect(pagesForChanged([`scripts/term/${f}`], all), f).toEqual(all);
  // Tests, docs and scripts outside scripts/term still reach no page.
  expect(pagesForChanged(['scripts/term/secrets-replay.term.test.ts', 'scripts/term/README.md', 'scripts/check-templates.ts'], all)).toEqual([]);
});

test('a designated reveal case exempts its secret fields only in the state its action reached', () => {
  const src = fs.readFileSync(path.join(import.meta.dir, 'secrets.ts'), 'utf8');
  // On the way (before a release, a partly replayed action) and when the action was not replayed: only a pressed toggle.
  expect(src).toContain("const onTheWay: boolean | 'pressed' = designated ? 'pressed' : reveal;");
  expect(src).toContain('shot: () => { if (designated) reveal = true; shot(`${label}/reached@120x40`, reveal); },');
  expect(src).toContain('held: (tag) => shot(`${label}/${tag}@120x40`, onTheWay),');
  expect(src).not.toContain('intended.has(label) ? true');
});
