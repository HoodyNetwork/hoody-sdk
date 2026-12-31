// Sample files of a Bot for the Files tab's states (fixtures.ts only). The paths on atlas are ones the Files page's own sample
// has, so a press on them leads to a folder that is there. Pictures are 96 x 64 drawings of a few colours.
import type { BotFile, BotFiles, BotFolder } from '../made.logic';

const min = (n: number): string => new Date(Date.now() - n * 60_000).toISOString();
const DAY = 60 * 24;
const png = (data: string): string => `data:image/png;base64,${data}`;
const BANNER = png('iVBORw0KGgoAAAANSUhEUgAAAGAAAABACAIAAABqVuVZAAAAzklEQVR42u3ZwRGCMBRF0RRkBS4cq7BQC2BlDVTjDHYQQ4iG/BzmVnA2wH9pfVyVKSEABAgQIECAAAESIECAAAECBAjQwG2ve75mQNvJnuM0dUxBgHbp7DKKAFShU240PFC1TqHR2EAHdUqMBgZqovPVCFBQoIY6eaMU9YMQECBAgADNDPRel58GCBAgQAMD9f8Xm+pFFvZo3/MeNInRFLNPn5t0eKPphsN/72KWVds8IECATgD0vF2UCRAgQIAAAQIECJAAAQIECBCgYH0AofpoWubpEjAAAAAASUVORK5CYII=');
const CHART = png('iVBORw0KGgoAAAANSUhEUgAAAGAAAABACAIAAABqVuVZAAAAlUlEQVR42u3QsQmAMBRF0QzhKA6XysLKMRzMMUSwc4OAEPGHf+CWr3mnnNetRgUBIECAAAECBAiQ0gJN+9oIECBAgAABAgRonOZ6NAIECBAgQIAAAQIECBCgnEBvDwACBAjQn0Bf7wEBAjQ2ULTDgAABAgQIECBAgAABAgQIECBAgAABigZUly1tgHoACRAgQIAAhe8B6gLcogiUbOEAAAAASUVORK5CYII=');
const SCREENSHOT = png('iVBORw0KGgoAAAANSUhEUgAAAGAAAABACAIAAABqVuVZAAAArklEQVR42u3auQ3DQAxFQVbjmhyqYoUuwGU4UgcChD3MXQ7xKpjoB4zz+9FNgQAQIECAAAECBEiAAAECBAgQIEBqBnod744BAgQIECBAgACtNhT7MuXEilQ6gMoADdIBVANonE5CrNRAGbBiCZ0/Yi0JNBMrltaZgLUV0Ais2FKnI1YJoBasckBPmR4A/TY6QIAAAQIECBAg7y+AAAECBAgQIEACBAgQIECAABXrAuSuGDkyH77zAAAAAElFTkSuQmCC');
const DIAGRAM = png('iVBORw0KGgoAAAANSUhEUgAAAGAAAABACAIAAABqVuVZAAAAiElEQVR42u3ZsQkAIAwAQQdzAIdwakewcgwXEAuFgHLwfeC0StLoTZsSAkCAAAECBAgQIB0A5VK/7xYo+MWCJwICBAgQIECAAAECBAgQIECAAAECBAgQIEAPAblq+EGAAAECBAgQIECAAAECBAgQIECAAAECBMjS/oGlvQABAgQIECBAgABp2QTZiULB5/GSWgAAAABJRU5ErkJggg==');

const PAGE = { id: 'sess-b1', title: 'Build the start page' };
const PRICES = { id: 'sess-b2', title: 'Compare the plan prices' };
const DEPS = { id: 'sess-a3', title: 'Check dependencies' };
const SCREENS = { id: 'sess-b3', title: 'Sort the app screenshots' };

/** The finished tasks these files came from, for the Tasks tab and the conversation. */
export const MADE_TASKS = [
  { ...PAGE, computerId: 'c-atlas', startedAt: min(96), lastReport: 'done: the start page is ready, with its banner and settings' },
  { ...PRICES, computerId: 'c-atlas', startedAt: min(60 * 5), lastReport: 'done: 48 prices compared, 3 changed' },
  { ...SCREENS, computerId: 'c-elsewhere', startedAt: min(DAY * 3), lastReport: 'done: 212 screenshots sorted into 9 folders' },
] as const;

const made: BotFile[] = [
  { id: 'm1', name: 'Start page', kind: 'site', at: min(48), task: PAGE, computerId: 'c-atlas', path: '/srv/my-app/public', port: 8110, picture: BANNER },
  { id: 'm2', name: 'banner.png', kind: 'image', at: min(52), task: PAGE, computerId: 'c-atlas', path: '/srv/my-app/public/banner.png', copy: true, picture: BANNER },
  { id: 'm3', name: 'config.yaml', kind: 'code', at: min(61), task: PAGE, computerId: 'c-atlas', path: '/home/ada/projects/site/config.yaml' },
  { id: 'm4', name: 'prices.csv', kind: 'table', at: min(60 * 4), task: PRICES, computerId: 'c-atlas', path: '/home/ada/projects/prices.csv', copy: true },
  { id: 'm5', name: 'report.pdf', kind: 'document', at: min(60 * 4 + 6), task: PRICES, computerId: 'c-atlas', path: '/home/ada/report.pdf' },
  { id: 'm6', name: 'start-page.jpg', kind: 'image', at: min(DAY + 90), computerId: 'c-atlas', path: '/srv/media/start-page.jpg', lost: 'gone' },
  { id: 'm7', name: 'licences.txt', kind: 'text', at: min(DAY * 2), task: DEPS, computerId: 'c-cinder', path: '/home/ada/my-app/licences.txt' },
  { id: 'm8', name: 'screens-sorted.zip', kind: 'archive', at: min(DAY * 3), task: SCREENS, computerId: 'c-elsewhere', path: '/home/ada/screens-sorted.zip' },
];

const sent: BotFile[] = [
  { id: 's1', name: 'app-parts.png', kind: 'image', at: min(130), copy: true, picture: DIAGRAM },
  { id: 's2', name: 'errors.csv', kind: 'table', at: min(60 * 6), copy: true },
];

const folders: BotFolder[] = [
  { path: '/home/ada/projects', computerId: 'c-atlas', tasks: [] },
  { path: '/srv/my-app/public', computerId: 'c-atlas', tasks: [PAGE] },
  { path: '/home/ada/my-app', computerId: 'c-cinder', tasks: [DEPS] },
];

export const sampleFull: BotFiles = { made, sent, folders };
/** Before the first file: only the Bot's own folder is known. */
export const sampleNone: BotFiles = { made: [], sent: [], folders: folders.slice(0, 1) };

/** One row of GET /bots/{id}/files as the agent sends it (data.ts reads it with the live parser). */
const MEDIA = { image: 'image/png', text: 'text/plain', markdown: 'text/markdown', csv: 'text/csv', json: 'application/json', other: 'application/octet-stream' } as const;
export interface SampleRow { id: string; name: string; state: string; source: 'owner' | 'delegate'; [field: string]: unknown }
const row = (n: number, name: string, kind: keyof typeof MEDIA, minutes: number, session: string, more: { state?: string; source?: 'owner' | 'delegate' } = {}): SampleRow => {
  const state = more.state ?? 'released';
  const lost = state === 'expired' || state === 'deleted';
  return {
    id: `bf_${String(n).padStart(16, '0')}`, ref: `f${n}`, name, kind, media_type: MEDIA[kind], state, source: more.source ?? 'delegate', session_id: session,
    size: lost ? 0 : 20480 + n * 37, ...(kind === 'image' && !lost ? { width: 96, height: 64 } : {}), created_at: min(minutes), expires_at: min(minutes - DAY * 7),
  };
};
const OWN = 'sess-chief';
/** What the agent answers today: files shared from four tasks and from the Bot itself, and two the person sent. */
export const sharedRows: readonly SampleRow[] = [
  row(5009, 'signup-numbers.png', 'image', 44, OWN),
  row(5008, 'start-page.html', 'other', 48, PAGE.id),
  row(5007, 'banner.png', 'image', 52, PAGE.id),
  row(5006, 'release-notes.md', 'markdown', 55, PAGE.id),
  row(5005, 'prices.csv', 'csv', 61, PRICES.id),
  row(5004, 'app-parts.png', 'image', 130, OWN, { source: 'owner', state: 'bound' }),
  row(5003, 'errors.csv', 'csv', 60 * 6, OWN, { source: 'owner', state: 'bound' }),
  row(5002, 'licences.txt', 'text', 600, DEPS.id),
  row(5001, 'screens-sorted.zip', 'other', DAY * 3, SCREENS.id),
];
/** Copies that are kept no longer: one ran out, one was deleted. */
export const lostRows: readonly SampleRow[] = [
  row(5012, 'banner.png', 'image', 52, PAGE.id),
  row(5011, 'old-banner.png', 'image', DAY * 8, PAGE.id, { state: 'expired' }),
  row(5010, 'draft.md', 'markdown', DAY * 2, OWN, { state: 'deleted' }),
];
/** The folders of those sessions. */
export const sharedFolders: Readonly<Record<string, string | null>> = { [OWN]: '/home/ada/projects', [PAGE.id]: '/srv/my-app/public', [PRICES.id]: '/home/ada/projects' };
const PICTURE_OF: Readonly<Record<string, string>> = { 'banner.png': BANNER, 'app-parts.png': DIAGRAM, 'signup-numbers.png': CHART };
/** The bytes the sample agent answers for a file; null for one it does not hold. */
export function sampleBytes(file: SampleRow): { bytes: Uint8Array<ArrayBuffer>; type: string } | null {
  if (file.state === 'expired' || file.state === 'deleted') return null;
  if (file.kind !== 'image') return { bytes: new TextEncoder().encode(`${file.name}\n`), type: 'application/octet-stream' };
  const picture = PICTURE_OF[file.name] ?? (file.name.startsWith('diagram') ? DIAGRAM : SCREENSHOT);
  return { bytes: Uint8Array.from(atob(picture.slice(picture.indexOf(',') + 1)), (ch) => ch.charCodeAt(0)), type: 'image/png' };
}

const JOBS = ['Capture the start page', 'Write the release notes', 'Compare the plan prices', 'Translate my-app', 'Draw the app diagram'];
const NAMES: readonly (readonly [name: string, kind: BotFile['kind'], picture?: string])[] = [
  ['start-page', 'image', SCREENSHOT], ['notes', 'document'], ['prices', 'table'], ['app-words', 'code'], ['diagram', 'image', DIAGRAM],
];
const ENDS = ['jpg', 'md', 'csv', 'json', 'png'];
/** Sixty files of five tasks. */
export const sampleMany: BotFiles = {
  made: Array.from({ length: 60 }, (_, i): BotFile => {
    const job = Math.floor(i / 12);
    const [name, kind, picture] = NAMES[job]!;
    const file = `${name}-${String(12 - (i % 12)).padStart(2, '0')}.${ENDS[job]}`;
    return { id: `n${i}`, name: file, kind, at: min(20 + i * 47), task: { id: `sess-n${job}`, title: JOBS[job]! }, computerId: job === 3 ? 'c-cinder' : 'c-atlas', path: `/srv/media/${file}`, ...(picture ? { picture } : {}) };
  }),
  sent,
  folders,
};
/** The five tasks of the sixty files, as finished ones. */
export const MANY_TASKS = JOBS.map((title, job) => ({ id: `sess-n${job}`, title, computerId: job === 3 ? 'c-cinder' : 'c-atlas', startedAt: min(20 + (job * 12 + 11) * 47 + 5), lastReport: 'done: 12 files' }));
const LIVE: readonly (readonly [name: string, kind: keyof typeof MEDIA, end: string])[] = [
  ['start-page', 'image', 'png'], ['notes', 'markdown', 'md'], ['prices', 'csv', 'csv'], ['app-words', 'json', 'json'], ['diagram', 'image', 'png'],
];
/** The same sixty as the agent answers them today. */
export const manyRows: readonly SampleRow[] = Array.from({ length: 60 }, (_, i) => {
  const job = Math.floor(i / 12);
  const [name, kind, end] = LIVE[job]!;
  return row(6060 - i, `${name}-${String(12 - (i % 12)).padStart(2, '0')}.${end}`, kind, 20 + i * 47, `sess-n${job}`);
});
