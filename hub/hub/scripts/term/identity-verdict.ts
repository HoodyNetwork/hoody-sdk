// The verdict of goldens-identity.ts, pure (no run): a faster golden run is accepted only when
//   - every selected page ran on both sides (a page child that died or printed no result covers nothing),
//   - no case of any page threw on either side (a crashed case writes no frame, so the same crash on both sides would
//     otherwise compare equal by omission),
//   - each page drew at least one frame and the same cases on both sides,
//   - EVERY frame each run had to judge (PageResult.frameFiles: each case at each stored size) is in its tree, unless
//     the run names it a reveal frame (PageResult.unstored `reveal`: never written, on both sides alike). A frame left
//     out for any other reason (its wait text never came, it showed a secret) is not covered: both runs missing the
//     same frame is two failures, never an identity,
//   - both sides skipped the same shots for the same reasons, and none because its replay threw,
//   - and the two frame trees hold the same files with the same text.
import fs from 'node:fs';
import path from 'node:path';
import type { PagesRun } from './goldens';

export interface IdentitySide { run: Pick<PagesRun, 'results' | 'died'>; frames: readonly string[] }
export interface IdentityVerdict { ok: boolean; refFrames: number; candFrames: number; lines: string[]; summary: string }

export function identityVerdict(pages: readonly string[], ref: IdentitySide, cand: IdentitySide, read: (side: 'ref' | 'cand', file: string) => string): IdentityVerdict {
  const lines: string[] = [];
  const onlyA = ref.frames.filter((f) => !cand.frames.includes(f));
  const onlyB = cand.frames.filter((f) => !ref.frames.includes(f));
  const differ = ref.frames.filter((f) => cand.frames.includes(f) && read('ref', f) !== read('cand', f));
  const died = [...ref.run.died, ...cand.run.died].map((d) => d.file);
  const crashed: string[] = [];
  const uncovered: string[] = [];
  for (const [side, s] of [['reference', ref], ['candidate', cand]] as const) {
    for (const page of pages) {
      const r = s.run.results.find((x) => x.page === page);
      if (!r) { uncovered.push(`${side}: ${page} has no result`); continue; }
      for (const [c, why] of Object.entries(r.crashes)) crashed.push(`${side}: ${page} case "${c}" threw: ${why}`);
      if (!s.frames.some((f) => f.split(/[\\/]/)[0] === page)) uncovered.push(`${side}: ${page} drew no frame`);
      if (!Array.isArray(r.frameFiles)) { uncovered.push(`${side}: ${page} names no frame it had to draw`); continue; }
      const drawn = new Set(s.frames.filter((f) => f.split(/[\\/]/)[0] === page).map((f) => f.split(/[\\/]/).slice(1).join('/')));
      for (const f of r.frameFiles) {
        if (drawn.has(f)) continue;
        const why = r.unstored?.[f];
        if (why !== 'reveal') uncovered.push(`${side}: ${page}/${f} was not drawn (${why ?? 'no reason given'})`);
      }
      for (const [c, why] of Object.entries(r.skipped ?? {})) if (/replay threw/.test(why)) uncovered.push(`${side}: ${page} shot "${c}" was skipped because its replay threw`);
    }
  }
  for (const page of pages) {
    const a = ref.run.results.find((x) => x.page === page)?.cases;
    const b = cand.run.results.find((x) => x.page === page)?.cases;
    if (a && b && JSON.stringify([...a].sort()) !== JSON.stringify([...b].sort())) uncovered.push(`${page}: the two runs drew different cases`);
    const skips = (r: PagesRun['results'][number] | undefined): string => JSON.stringify(Object.entries(r?.skipped ?? {}).sort());
    if (a && b && skips(ref.run.results.find((x) => x.page === page)) !== skips(cand.run.results.find((x) => x.page === page))) uncovered.push(`${page}: the two runs skipped different shots, or for different reasons`);
  }
  for (const f of differ.slice(0, 20)) lines.push(`DIFFERS ${f}`);
  for (const f of onlyA.slice(0, 10)) lines.push(`only in reference: ${f}`);
  for (const f of onlyB.slice(0, 10)) lines.push(`only in candidate: ${f}`);
  for (const d of died) lines.push(`died: ${d}`);
  for (const c of crashed.slice(0, 20)) lines.push(`crashed: ${c}`);
  for (const u of uncovered.slice(0, 20)) lines.push(`not covered: ${u}`);
  const ok = differ.length === 0 && onlyA.length === 0 && onlyB.length === 0 && died.length === 0 && crashed.length === 0 && uncovered.length === 0 && pages.length > 0 && ref.frames.length > 0;
  return { ok, refFrames: ref.frames.length, candFrames: cand.frames.length, lines, summary: `${differ.length} differ, ${onlyA.length + onlyB.length} missing, ${died.length} died, ${crashed.length} crashed, ${uncovered.length} not covered` };
}

/** The frame files under an identity tree (`<root>/<page>/<file>`), as `<page>/<file>`, sorted. */
export function frameFilesUnder(root: string): string[] {
  return fs.existsSync(root) ? fs.readdirSync(root).flatMap((p) => fs.readdirSync(path.join(root, p)).map((f) => path.join(p, f))).sort() : [];
}
