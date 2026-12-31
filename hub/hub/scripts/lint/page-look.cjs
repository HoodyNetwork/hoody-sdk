// How the pages look when they are drawn: counts per rule and place, against today's list, which may only get shorter.
// page-look.measure.js reads the finished page (edges, gaps, heights, cut and broken text); this file names the rules and
// holds the counts to the baseline. page-rules.cjs is the other half: it reads the sources.
// In the browser: src/kit/layouts/pagelook.spec.ts. By hand, over a folder of measurements (<page>/<view>--<w>-light[-de].json):
//   node scripts/lint/page-look.cjs MEASURE_DIR [--report] [--lower] [--save]
'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const BASELINE = path.join(__dirname, 'page-look.baseline.json');
const MEASURE = path.join(__dirname, 'page-look.measure.js');

/** Rule -> what it says, and the kinds of the measuring script it counts. */
const RULES = {
  'look.startOffBar': ['the rows start on another line than the bar above them', ['list-start-off-bar']],
  'look.endOffBar': ['the rows end on another line than the bar above them', ['list-end-off-bar']],
  'look.signs': ['signs in one bar stand far or unevenly apart', ['icons-uneven']],
  'look.floats': ['stands alone in the middle of its row', ['floats']],
  'look.noColumn': ['stands on another line in every row', ['in-no-column']],
  'look.cut': ['cut although there is room beside it', ['cut-though-room', 'cut-hard']],
  'look.wrapped': ['broken over lines although there is room beside it', ['wrapped-though-room']],
  'look.endOffEdge': ['ends before the edge the other rows of its card end on', ['end-off-edge']],
  'look.heights': ['another height, or another middle line, than its neighbour in the row', ['heights-in-row', 'centre-off']],
  'look.gap': ['a gap that is not on the scale, or uneven gaps in one row', ['gap-off-scale', 'gap-uneven']],
  'look.nearEdge': ['2 to 9 px beside the edge it should share', ['near-left', 'near-right']],
  'look.roundEnd': ['a rounded end in the middle of its pane', ['round-end-midway']],
  'look.oneGroup': ['a group head over the only group', ['one-group-only']],
  'look.sameState': ['the same state in nearly every row', ['state-says-nothing']],
  'look.emptyPane': ['more than half of the pane is empty', ['panel-empty']],
};
const RULE_OF = new Map(Object.entries(RULES).flatMap(([rule, [, kinds]]) => kinds.map((k) => [k, rule])));

/** 'src-kit-data-DataTable .tr' (a build with readable names) and 'DataTable .tr' (the dev server) are one part. */
const partOf = (cause) => cause.replace(/^(\S*-)?([^\s-]+)(?=\s\.)/, '$2');

const inFrame = (f) => f.region === 'menu' || f.region === 'top bar';
/** The menu and the top bar, taken from one page that shows them (home/many) and counted under their own place. */
const framePart = (place, measured) => { const m = /^home\/many@(.+)$/.exec(place); return m ? [{ place: `_frame/menu@${m[1]}`, measured: { faults: measured.faults.filter(inFrame), frame: true } }] : []; };

/** What a measurement finds, one entry per rule and part: [rule, part, how many, the script's own words]. */
function found(measured) {
  const out = [];
  for (const f of measured.faults) {
    const rule = RULE_OF.get(f.kind);
    if (!rule) continue;
    if (rule === 'look.nearEdge' && f.px <= 1.5) continue; // a frame's own line
    if (f.kind === 'gap-off-scale' && Number(/margin ([\d.]+)\)/.exec(f.note)?.[1] ?? 0) > 40) continue; // pushed to the end on purpose
    if (inFrame(f) && !measured.frame) continue; // the frame stands on every page: framePart counts it once
    out.push([rule, partOf(f.cause), f.n, `${f.note} | ${f.text}`]);
  }
  return out;
}

/** rule -> place -> how many. A place is 'page/view@width part'. */
function count(list) {
  const rows = Object.fromEntries(Object.keys(RULES).map((r) => [r, {}]));
  for (const { place, measured } of list) for (const [rule, part, n] of found(measured)) rows[rule][`${place} ${part}`] = (rows[rule][`${place} ${part}`] ?? 0) + n;
  return rows;
}

/** The names the rows of a view begin with, as a short sum: other names or another order are another sample, and then the
 *  numbers of two runs don't compare the same thing (what stands off its line depends on which rows stand beside each other). */
function samples(list) {
  return Object.fromEntries(list.flatMap(({ place, measured }) => {
    const names = (measured.facts?.rows ?? []).filter((r) => !inFrame(r) && r.names?.some(Boolean)).map((r) => [r.cause, r.names]);
    return names.length ? [[place, crypto.createHash('sha256').update(JSON.stringify(names)).digest('hex').slice(0, 8)]] : [];
  }));
}
const OTHER = 'its sample rows are others than when it was counted: first measure the state before with these same samples';

/** More than the baseline allows is an error; less is a new, lower limit. Only the places measured are judged. With `drawn`
 *  (samples of this run) an error also says when the view shows other samples than the counted one. */
function judge(now, baseline, places, drawn = {}) {
  const errors = [], lower = structuredClone(baseline);
  const other = (key) => { const at = key.slice(0, key.indexOf(' ')); const was = baseline.samples?.[at]; return was !== undefined && drawn[at] !== undefined && was !== drawn[at] ? `; ${OTHER}` : ''; };
  const measured = (key) => places.some((p) => key.startsWith(`${p} `));
  for (const rule of Object.keys(RULES)) {
    const was = baseline[rule] ?? {};
    for (const [key, n] of Object.entries(now[rule] ?? {})) if (n > (was[key] ?? 0)) errors.push(`${key}: ${rule} ${n}, allowed ${was[key] ?? 0} (${RULES[rule][0]}${other(key)})`);
    for (const [key, n] of Object.entries(was)) {
      if (!measured(key)) continue;
      const has = now[rule]?.[key] ?? 0;
      if (has === 0) delete lower[rule][key];
      else if (has < n) lower[rule][key] = has;
    }
  }
  if (baseline.samples) Object.assign(lower.samples, drawn);
  return { errors, lower };
}

const sorted = (rows) => Object.fromEntries(Object.entries(rows).map(([r, at]) => [r, Object.fromEntries(Object.entries(at).sort(([a], [b]) => (a < b ? -1 : 1)))]));
const readBaseline = () => JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
const writeBaseline = (rows) => fs.writeFileSync(BASELINE, `${JSON.stringify(sorted(rows), null, 1)}\n`);

/** Every measurement of a folder at the widths that are held (1440 and 390 light in English, 1440 light in German). */
function readFolder(dir) {
  const list = [];
  for (const page of fs.readdirSync(dir)) {
    for (const file of fs.readdirSync(path.join(dir, page))) {
      const m = /^(.+)--(1440|390)-light(-de)?\.json$/.exec(file);
      if (!m) continue;
      const measured = JSON.parse(fs.readFileSync(path.join(dir, page, file), 'utf8'));
      const place = `${page}/${m[1]}@${m[2]}${m[3] ? '-de' : ''}`;
      if (place.startsWith('_frame/menu@')) continue; // the same frame as home/many's
      list.push({ place, measured: { ...measured, frame: page === '_frame' } }, ...framePart(place, measured));
    }
  }
  return list;
}

function main(argv) {
  const dir = argv.find((a) => !a.startsWith('--'));
  if (!dir) throw new Error('usage: page-look.cjs MEASURE_DIR [--report] [--lower] [--save]');
  const list = readFolder(dir), now = count(list);
  const drawn = samples(list);
  if (argv.includes('--save')) { writeBaseline({ ...now, samples: drawn }); }
  const { errors, lower } = judge(now, readBaseline(), list.map((x) => x.place), drawn);
  if (argv.includes('--lower')) writeBaseline(lower);
  if (argv.includes('--report')) for (const { place, measured } of list) for (const [rule, part, , words] of found(measured)) console.log(`${place} ${rule} ${part}: ${words}`);
  console.log('rule\tnow\tallowed');
  const sum = (row) => Object.values(row ?? {}).reduce((a, b) => a + b, 0);
  const base = readBaseline();
  for (const r of Object.keys(RULES)) console.log([r, sum(now[r]), sum(base[r])].join('\t'));
  console.log(`${list.length} views measured, ${errors.length} places over their limit`);
  for (const e of errors) console.error(e);
  if (errors.length) process.exitCode = 1;
}

module.exports = { framePart, samples, RULES, BASELINE, MEASURE, partOf, found, count, judge, readBaseline, readFolder };
if (require.main === module) main(process.argv.slice(2));
