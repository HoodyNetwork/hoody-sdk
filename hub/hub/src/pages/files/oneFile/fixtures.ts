// Sample answers for a link to one file: the computer's list of links, Files' id of a file, making a link and taking one back. The links
// made stay for as long as the page is open. Modes: `off` (an older API, or its switch is off), `oldFiles` (Files doesn't know such links),
// `lost` (a link is made, its answer lost), `lostNone` (the first make never arrives, the answer lost), `lostTake` (the same for the first
// take-back), `full` (the computer has all the links it can have).
import { aliasRoutes, answers, reply, type FixtureRule } from '@core';
import { fileIdRoute, filesVersionRoute, makeLinkRoute } from '@kit/path/oneFile';
import { ONE_FILE } from '@kit/path/oneFile.pure';

export type OneFileMode = 'ok' | 'off' | 'oldFiles' | 'lost' | 'lostNone' | 'lostTake' | 'full';
interface Row { readonly id: string; readonly computer_id: string; readonly alias: string; readonly url: string; readonly program: string; readonly file_path: string; readonly expires_at: string; readonly enabled: boolean; readonly created_at: string }

const HOUR = 60 * 60 * 1000;
const WORDS = ['quiet-otter-k2m9', 'brave-falcon-7tq2', 'calm-meadow-z8r1', 'lively-harbor-x3p6'];
let made: Row[] = [];
/** Tests only: what was asked for, and an empty list again. */
export const oneFileSends: unknown[] = [];
/** The links asked to be taken back, by id. */
export const oneFileTakes: string[] = [];
export function resetOneFile(): void { made = []; oneFileSends.length = 0; oneFileTakes.length = 0; }

const row = (n: number, computer: string, path: string, until: string): Row => ({
  id: `f11e${String(n).padStart(20, '0')}`, computer_id: computer, alias: WORDS[n % WORDS.length]!, url: `https://${WORDS[n % WORDS.length]!}.sg-1.computers.example.test`,
  program: ONE_FILE, file_path: path, expires_at: until, enabled: true, created_at: new Date(Date.now()).toISOString(),
});

/** `there`: links that exist before the page opens, by path. */
export function oneFileRules(mode: OneFileMode = 'ok', there: readonly string[] = []): FixtureRule[] {
  const gone = new Set<string>();
  const first = (computer: string) => there.map((path, i) => row(90 + i, computer, path, new Date(Date.now() + (i + 2) * 24 * HOUR).toISOString()));
  return [
    reply(aliasRoutes.list, (r) => {
      const computer = r.query.computer_id ?? '';
      const aliases = [...first(computer), ...made.filter((x) => x.computer_id === computer)].filter((x) => !gone.has(x.id));
      return answers.ok({ data: { aliases, count: aliases.length, ...(mode === 'off' ? {} : { file_links: true }) } });
    }),
    reply(filesVersionRoute, answers.ok({ version: '1.9.0', features: ['put_chmod', 'download_client_id', 'listing_manifest', ...(mode === 'oldFiles' ? [] : ['file_link'])] })),
    reply(fileIdRoute, (r) => {
      const file = r.query.file ?? '';
      if (file.endsWith('hosts-link')) return answers.refused(400, 'INVALID_PATH');
      if (file.endsWith('gone.txt')) return answers.refused(404, 'RESOURCE_NOT_FOUND');
      return answers.ok({ file, file_id: `id-of-${file}`, size: 3_412 });
    }),
    reply(makeLinkRoute, (r) => {
      const b = r.body as { computer_id: string; file_path: string; expires_at: string };
      oneFileSends.push(b);
      if (mode === 'full') return { status: 422, body: { success: false, error: 'VALIDATION_ERROR', code: 'VALIDATION_ERROR', data: { field: 'file_link_limit', limit: 100 } } };
      if (mode === 'lostNone' && oneFileSends.length === 1) return answers.lost();
      const x = row(made.length, b.computer_id, b.file_path, b.expires_at);
      made.push(x);
      return mode === 'lost' ? answers.lost() : answers.ok({ data: x });
    }),
    reply(aliasRoutes.remove, (r) => {
      const id = decodeURIComponent((r.path.split('?')[0] ?? '').split('/').at(-1) ?? '');
      oneFileTakes.push(id);
      if (mode === 'lostTake' && oneFileTakes.length === 1) return answers.lost();
      gone.add(id);
      return answers.ok({ data: {} });
    }),
  ];
}
