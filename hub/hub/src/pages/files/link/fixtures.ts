// Fake files-program answers for Download from a link, spread into ../fixtures.ts's states. A link download
// is recorded under the Hub's id and runs for one read of its record ('running': for ever), then completes and saves its file into the
// folder (through `save`, which ../fixtures.ts wires to its live tree; a taken name gets -1, -2 … as the program does).
// Modes act out the hard cases: an older program (no download_client_id), a lost answer (recorded or not), a busy
// computer (429 a few times), a busy folder (409 FILE_PATH_BUSY), a download that fails on the computer, a lost answer
// whose record shows only after the first read by id ('lostLate'), a completed download whose file is not there ('gone'),
// a lost answer, nothing recorded, whose resend is refused (409 FILE_PATH_BUSY: 'lostRefused').
import { answers, reply, type FixtureRequest, type FixtureRule } from '@core';
import { defaultName } from './logic';
import { headRoute } from './peek';
import { downloadRoute, downloadsRoute, cancelRoute, historyRoute, linkRoute, versionRoute } from './routes';

export type LinkMode = 'ok' | 'old' | 'lost' | 'lostNone' | 'busy' | 'busyAlways' | 'pathBusy' | 'fails' | 'slow' | 'running' | 'lostLate' | 'gone' | 'lostRefused' | 'moving';
/** 'moving': two downloads somebody started before the page was opened. */
const MOVING: readonly Rec[] = [
  { id: 'mv1', computer: '', folder: '/home/ada/models', filename: 'whisper-large-v3.safetensors', status: 'downloading', reads: 3 },
  { id: 'mv2', computer: '', folder: '/home/ada/data', filename: 'crawl-2026-12.tar.zst', status: 'downloading', reads: 1 },
];
/** With 'moving': the ones that ended before (minutes ago). */
const ENDED: readonly (Rec & { ago: number; size: number; error?: string })[] = [
  { id: 'en1', computer: '', folder: '/home/ada/models', filename: 'tokenizer.json', status: 'completed', reads: 3, ago: 12, size: 2_480_466 },
  { id: 'en2', computer: '', folder: '/home/ada/data', filename: 'papers-2026.zip', status: 'failed', reads: 1, ago: 95, size: 0, error: 'Download failed with status 404 Not Found: https://data.example/papers-2026.zip?key=SECRET' },
  { id: 'en3', computer: '', folder: '/home/ada', filename: 'ubuntu-26.04-server.iso', status: 'completed', reads: 3, ago: 1_600, size: 3_221_225_472 },
];
/** Tests only: what a HEAD of a link answers (by the link; else 200 with the size every download has). */
export interface HeadAnswer { status?: number; headers?: Record<string, string> }
const heads = new Map<string, HeadAnswer>();
export function answerHead(link: string, a: HeadAnswer): void { heads.set(link, a); }
/** Tests only: every link the site was asked about. */
export const linkHeads: string[] = [];
/** Tests only: the SHA-256 every completed download has. */
export const FIXTURE_SUM = 'ab'.repeat(32);
/** Saves a finished download's file; answers the name it was saved as. */
export type Save = (computer: string, folder: string, name: string, size: number) => string;

interface Rec { id: string; computer: string; folder: string; filename: string; status: 'downloading' | 'completed' | 'failed' | 'cancelled'; reads: number; saved?: string; hidden?: number }
const recs = new Map<string, Rec>();
/** Tests only: every link download request that reached the fixtures (`<id>` per send, resends included). */
export const linkSends: string[] = [];
/** Tests only: the name each send asked for (null: none, the site names the file). */
export const linkNames: (string | null)[] = [];
/** Tests only: every cancel that reached the fixtures (`<id>`). */
export const linkCancels: string[] = [];
/** Tests only: the list of running downloads answers this many reads, then fails (Infinity: never fails). */
let listOk = Infinity;
export function failDownloadsListAfter(n: number): void { listOk = n; }
/** Tests only: the next Cancel is applied but its answer is lost. */
let cancelLost = false;
export function loseNextCancelAnswer(): void { cancelLost = true; }
/** Tests only: this many reads of a record by id fail (503). */
let recordFails = 0;
export function failRecordReads(n: number): void { recordFails = n; }
/** Tests only: running downloads report bytes received without a total. */
let unknownSize = false;
export function omitDownloadSize(): void { unknownSize = true; }
export function resetLinks(): void { heads.clear(); linkHeads.length = 0; linkNames.length = 0; unknownSize = false; recs.clear(); linkSends.length = 0; linkCancels.length = 0; listOk = Infinity; cancelLost = false; recordFails = 0; }

const SIZE = 52_428_800;
const folderOf = (r: FixtureRequest): string => '/' + (r.path.split('?')[0] ?? '').split('/').slice(4).filter(Boolean).map(decodeURIComponent).join('/');
const recordBody = (x: Rec) => {
  const done = Math.min(x.reads, 3) || 1;
  return {
    id: x.id, status: x.status, filename: x.saved ?? x.filename, directory: x.folder, file_path: `${x.folder}/${x.saved ?? x.filename}`,
    start_time: 1_761_200_000, ...(x.status === 'downloading' ? { current_size: (SIZE / 4) * done, ...(unknownSize ? {} : { expected_size: SIZE, progress_percentage: 25 * done }) } : {}),
    ...(x.status === 'completed' ? { file_size: SIZE, end_time: 1_761_200_090, sha256: 'ab'.repeat(32) } : {}),
    url: 'https://downloads.example/file?token=SECRET', error_message: x.status === 'failed' ? 'GET https://downloads.example/file?token=SECRET: 500' : null,
  };
};

const endedBody = (x: (typeof ENDED)[number]) => {
  const end = Math.floor(Date.now() / 1000) - x.ago * 60;
  return {
    id: x.id, status: x.status, filename: x.filename, directory: x.folder, file_path: `${x.folder}/${x.filename}`, start_time: end - 40, end_time: end, duration: 40,
    ...(x.status === 'completed' ? { file_size: x.size, sha256: FIXTURE_SUM } : {}), url: `https://downloads.example/${x.filename}?token=SECRET`, error_message: x.error ?? null,
  };
};

export function linkRules(mode: LinkMode, save: Save): FixtureRule[] {
  const feature = mode === 'old' ? ['put_chmod'] : ['put_chmod', 'download_client_id', 'listing_manifest'];
  return [
    reply(versionRoute, () => answers.ok({ version: '1.9.0', features: feature })),
    reply(linkRoute, (r: FixtureRequest) => {
      const id = r.query.id ?? '';
      linkSends.push(id);
      linkNames.push(r.query.filename ?? null);
      if (mode === 'pathBusy' || (mode === 'lostRefused' && r.n > 1)) return answers.refused(409, 'FILE_PATH_BUSY');
      if (mode === 'lostRefused') return answers.lost();
      if (mode === 'busyAlways' || (mode === 'busy' && r.n <= 2)) return answers.refused(429, 'JOB_COUNT_LIMIT');
      if (recs.has(id)) return answers.refused(409, 'DOWNLOAD_ID_EXISTS');
      if (mode === 'lostNone') return answers.lost();
      recs.set(id, { id, computer: r.target?.container.id ?? '', folder: folderOf(r), filename: r.query.filename ?? (r.query.download_from ? defaultName(r.query.download_from) : 'download'), status: 'downloading', reads: 0, ...(mode === 'lostLate' ? { hidden: 1 } : {}) });
      if (mode === 'lost' || mode === 'lostLate') return answers.lost();
      return { status: 202, body: { success: true, message: 'Download accepted', download_id: id, status: 'downloading' }, delayMs: mode === 'slow' ? 60_000 : undefined };
    }),
    reply(downloadRoute, (r: FixtureRequest) => {
      const id = decodeURIComponent((r.path.split('?')[0] ?? '').split('/').at(-1) ?? '');
      const x = recs.get(id);
      if (recordFails > 0) { recordFails -= 1; return answers.refused(503, 'UNAVAILABLE'); }
      const was = ENDED.find((e) => e.id === id);
      if (!x && was && mode === 'moving') return answers.ok(endedBody(was));
      if (!x) return answers.refused(404, 'NOT_FOUND');
      if (x.hidden) { x.hidden -= 1; return answers.refused(404, 'NOT_FOUND'); }
      x.reads += 1;
      if (x.status === 'downloading' && x.reads > 1 && mode !== 'running' && mode !== 'moving') {
        if (mode === 'fails') x.status = 'failed';
        else { x.status = 'completed'; if (mode !== 'gone') x.saved = save(x.computer, x.folder, x.filename, SIZE); }
      }
      return answers.ok(recordBody(x));
    }),
    reply(cancelRoute, (r: FixtureRequest) => {
      const id = decodeURIComponent((r.path.split('?')[0] ?? '').split('/').at(-1) ?? '');
      const x = recs.get(id);
      linkCancels.push(id);
      if (!x || x.status !== 'downloading') return answers.refused(404, 'NOT_FOUND');
      x.status = 'cancelled';
      if (cancelLost) { cancelLost = false; return answers.lost(); }
      return { status: 202, body: { success: true, message: 'Download cancelled', id } };
    }),
    reply(historyRoute, (r: FixtureRequest) => {
      const here = r.target?.container.id;
      return answers.ok({ history: [
        ...[...recs.values()].filter((x) => x.status !== 'downloading' && x.computer === here).reverse().map(recordBody),
        ...(mode === 'moving' ? ENDED.map(endedBody) : []),
      ] });
    }),
    reply(headRoute, (r: FixtureRequest) => {
      const url = String((r.body as { url?: unknown } | null)?.url ?? '');
      linkHeads.push(url);
      const a = heads.get(url);
      return answers.ok({ status_code: a?.status ?? 200, headers: a?.headers ?? { 'content-length': String(SIZE) }, body: '', is_binary: false });
    }),
    reply(downloadsRoute, (r: FixtureRequest) => {
      if (listOk-- <= 0) return answers.refused(503, 'UNAVAILABLE');
      const here = r.target?.container.id;
      if (mode === 'moving' && here) for (const x of MOVING) if (!recs.has(x.id)) recs.set(x.id, { ...x, computer: here });
      // As the program's list: running and completed downloads (failed and cancelled ones leave it).
      return answers.ok({ downloads: [...recs.values()].filter((x) => (x.status === 'downloading' || x.status === 'completed') && x.computer === here).map(recordBody) });
    }),
  ];
}
