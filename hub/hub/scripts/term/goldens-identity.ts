#!/usr/bin/env bun
// Proves a faster golden run draws the SAME frames: runs the chosen pages once as the reference (jobs 1, 10 still frames after
// the idle signal) and once as the candidate (--jobs N, TERM_SETTLE_STILL=K), each writing every normalised frame (--frames-out),
// and compares the two trees file by file. Exit 0 only when every frame is identical, both runs drew the same set, every
// selected page ran on both sides with no case crash, and every frame each run had to judge is there (identity-verdict.ts).
//
//   bun scripts/term/goldens-identity.ts --out <dir> [--pages a,b] [--jobs 2] [--still 5]
//
// Out: <dir>/ref/<page>/*.txt and <dir>/cand/<page>/*.txt (--out is required: no default), kept for a look.
import './netns-first'; // the OS boundary before anything else (netns.term.test.ts 'every entry')
import fs from 'node:fs';
import path from 'node:path';
import { allPageIds, runGoldenPages } from './goldens';
import { frameFilesUnder, identityVerdict } from './identity-verdict';

const argv = process.argv.slice(2);
const arg = (n: string): string | undefined => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : undefined; };
const pages = arg('pages')?.split(',') ?? allPageIds();
const jobs = Math.max(1, Number(arg('jobs') ?? 2) || 2);
const still = Math.max(1, Number(arg('still') ?? 3) || 3);
// No default output dir (inside netns a temp dir vanishes at exit): the caller names one.
const out = arg('out') ?? '';
if (!out) { console.error('usage: bun scripts/term/goldens-identity.ts --out <dir> [--pages a,b] [--jobs 2] [--still 5]'); process.exit(2); }
const ref = path.join(out, 'ref');
const cand = path.join(out, 'cand');
for (const d of [ref, cand]) fs.rmSync(d, { recursive: true, force: true });

const t0 = performance.now();
const a = await runGoldenPages(pages, { jobs: 1, framesOut: ref, quiet: true, env: { TERM_SETTLE_STILL: '10' } });
const t1 = performance.now();
const b = await runGoldenPages(pages, { jobs, framesOut: cand, quiet: true, env: { TERM_SETTLE_STILL: String(still) } });
const t2 = performance.now();

const list = frameFilesUnder;
const v = identityVerdict(pages, { run: a, frames: list(ref) }, { run: b, frames: list(cand) }, (side, f) => fs.readFileSync(path.join(side === 'ref' ? ref : cand, f), 'utf8'));

process.stdout.write(`reference: ${v.refFrames} frames, jobs 1, still 10, ${((t1 - t0) / 1000).toFixed(0)} s\n`);
process.stdout.write(`candidate: ${v.candFrames} frames, jobs ${jobs}, still ${still}, ${((t2 - t1) / 1000).toFixed(0)} s\n`);
for (const line of v.lines) process.stdout.write(`  ${line}\n`);
process.stdout.write(`IDENTITY ${v.ok ? 'OK' : 'FAIL'}: ${v.summary}\n`);
process.exit(v.ok ? 0 : 1);
