// The page gate waits for a shot's waitForText at EVERY size before it takes the frame (wait-text.ts), and a shot
// whose text never comes fails and stores nothing. A page can draw its loading skeleton at 80x24 on
// about 1 first draw in 30 on a loaded host (the page was idle before its late read was asked for) and the gate took that frame.
// Here the same thing on purpose: the first frame of a shot is a loading frame; the page draws on the next settle.
import { afterAll, expect, test } from 'bun:test';
afterAll(async () => { (await import('./clock')).thawClock(); });
import fs from 'node:fs';
import path from 'node:path';
import tunnelStrings from '../../src/pages/tunnels/strings.en.json';

// The late shot's own title: the tunnels fixture's pull listener on 127.0.0.1:6379 (":6379 inside
// atlas", the fixtures' computer; read from the strings so a copy change follows).
const PULL_TITLE = tunnelStrings['detail.titlePull'].replace('{{port}}', '6379').replace('{{name}}', 'atlas');
const TMP = path.join(import.meta.dir, '..', '..', '.term-cache', 'tmp', `goldens-wait-${process.pid}`);
afterAll(() => fs.rmSync(TMP, { recursive: true, force: true }));
const LOADING = ' ░░░░░░░░░░\n ░░░░░░';

test('a late first frame is waited out at 80x24 and 120x40; a text that never comes fails the shot and stores no frame', async () => {
  const { runPageGoldens, casesOf } = await import('./goldens');
  const { renderPage } = await import('./render');
  const { frameShows } = await import('./wait-text');
  const cases = await casesOf('tunnels');
  const late = cases.find((c) => c.name === 'shot-pull-detail')!;
  const never = cases.find((c) => c.name === 'shot-reconnecting-detail')!;
  expect(late.waitForText).toBe('The address is private');
  expect(never.waitForText).toBeDefined();
  const dir = path.join(TMP, 'tunnels');
  fs.mkdirSync(dir, { recursive: true });
  const same = (o: { fx: string | null; path?: string }, c: { fx: string | null; path?: string }): boolean => o.fx === c.fx && o.path === c.path;
  // Only these two cases are drawn from their state and path.
  for (const c of [late, never]) expect(cases.filter((x) => same(x, c)).length).toBe(1);
  const render: Parameters<typeof runPageGoldens>[1]['render'] = async (o) => {
    const s = await renderPage(o);
    const mode = same(o, late) ? 'late' : same(o, never) ? 'never' : null;
    if (!mode) return s;
    let loading = true;
    return new Proxy(s, { get(t, k) {
      if (k === 'frame' && loading) return LOADING;
      if (k === 'renderer' && loading) return { root: { getChildren: () => [] } };
      if (k === 'settle') return async () => { if (mode === 'late') loading = false; const f = await t.settle(); return loading ? LOADING : f; };
      return Reflect.get(t, k);
    } });
  };
  const framesOut = path.join(TMP, 'frames');
  // The page's default state beside the two: an ordinary case is drawn and stored as always.
  const r = await runPageGoldens('tunnels', { update: true, strict: false, render, dir, framesOut, cases: [cases[0]!, late, never] });
  // Waited out: both stored frames of the late shot are the page, with its text.
  for (const size of ['80x24', '120x40']) {
    const f = fs.readFileSync(path.join(dir, `shot-pull-detail.${size}.txt`), 'utf8');
    expect(f).not.toContain('░░░░░░░░░░');
    expect(f).toContain(PULL_TITLE);
    // At 80x24 the text sits under the fold: there the tree answered the wait.
    if (size === '120x40') expect(frameShows(f, late.waitForText!)).toBe(true);
  }
  // Never came: one problem naming the first size drawn, and no frame of that shot on disk.
  const hits = r.problems.filter((p) => p.rule === 'shot-wait-text');
  expect(hits.map((p) => p.message)).toEqual([expect.stringContaining('shot "shot-reconnecting-detail" at 80x24')]);
  expect(fs.readdirSync(dir).filter((f) => f.startsWith('shot-reconnecting-detail.'))).toEqual([]);
  // The run names what it had to draw and what it left out, and the identity checker reads real frame files with it:
  // two runs that BOTH miss this shot's frames are not identical runs (goldens-identity.ts, identity-verdict.ts).
  const { frameFilesUnder, identityVerdict } = await import('./identity-verdict');
  const missed = r.frameFiles.filter((f) => f.startsWith('shot-reconnecting-detail.'));
  expect(missed.length).toBeGreaterThan(0);
  for (const f of missed) expect(r.unstored[f]).toBe('wait-text');
  expect(r.frameFiles).toContain('shot-pull-detail.120x40.txt');
  const frames = frameFilesUnder(framesOut);
  expect(frames).toContain(path.join('tunnels', 'shot-pull-detail.120x40.txt'));
  expect(frames.some((f) => f.includes('shot-reconnecting-detail.'))).toBe(false);
  const sideOf = { run: { results: [r], died: [] }, frames };
  const v = identityVerdict(['tunnels'], sideOf, sideOf, (_s, f) => fs.readFileSync(path.join(framesOut, f), 'utf8'));
  expect(v.ok).toBe(false);
  expect(v.lines.filter((l) => l.startsWith('not covered: reference: tunnels/shot-reconnecting-detail.')).length).toBe(missed.length);
  // The frames that were drawn are all accounted for: with the missed shot's files left out of the list, it passes.
  const whole = { run: { results: [{ ...r, frameFiles: r.frameFiles.filter((f) => !missed.includes(f)) }], died: [] }, frames };
  expect(identityVerdict(['tunnels'], whole, whole, (_s, f) => fs.readFileSync(path.join(framesOut, f), 'utf8')).lines).toEqual([]);
}, 300_000);
