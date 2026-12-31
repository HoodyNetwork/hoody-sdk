// Vitest: the answers behind a Bot's Files tab, read at the boundary (GET /bots/{id}/files, the folder of GET /sessions/{id}), and
// what the tab makes of them: which file came from which task, which computer, and never a field the agent did not send.
import { describe, expect, it } from 'vitest';
import type { Computer, Delegate } from './data';
import { botFilesOf, listedOf, ofTask, openWay, placeWay, reachOf, sessionFolderOf, type ListedFile } from './made.logic';

const file = {
  id: 'bf_7KQ2M9T4XW1HB3ZD', ref: 'f3', name: 'banner.png', kind: 'image', media_type: 'image/png', size: 48211, width: 640, height: 320, state: 'released',
  source: 'delegate', session_id: 'sess-1', created_at: '2026-12-27T10:31:07Z', expires_at: '2027-01-03T10:31:07Z', sha256: 'a'.repeat(64),
};
const second = { ...file, id: 'bf_7KQ2M9T4XW1HB3ZE', ref: 'f4' };
const page = (...items: unknown[]) => ({ items, next_cursor: '' });

describe('GET /bots/{id}/files', () => {
  it('reads the documented example of a file the person sent', () => {
    const raw = page({ created_at: '2026-10-08T10:30:00Z', expires_at: '2026-10-15T10:30:00Z', id: file.id, kind: 'text', media_type: 'text/plain', name: 'notes.txt', ref: 'f3', sha256: 'a'.repeat(64), size: 12, source: 'owner', state: 'staged' });
    expect(listedOf(raw)).toEqual({ files: [{ id: file.id, name: 'notes.txt', kind: 'text', state: 'staged', source: 'owner', at: '2026-10-08T10:30:00Z' }], unread: 0, more: false });
  });
  it('reads a shared file with its task', () => {
    expect(listedOf(page(file)).files[0]).toEqual({ id: file.id, name: 'banner.png', kind: 'image', state: 'released', source: 'delegate', sessionId: 'sess-1', at: file.created_at });
  });
  it('says that more files follow', () => {
    expect(listedOf({ items: [file], next_cursor: 'c2' }).more).toBe(true);
  });
  it.each([
    ['no list', { next_cursor: '' }],
    ['a list that is an object', { items: {}, next_cursor: '' }],
    ['no cursor field', { items: [] }],
    ['a cursor of the wrong type', { items: [], next_cursor: 3 }],
    ['not an object', 'ok'],
  ])('is no answer with %s', (_what, raw) => {
    expect(() => listedOf(raw)).toThrow();
  });
  it.each([
    ['a malformed id', { id: 'x' }],
    ['a name with a path in it', { name: '../banner.png' }],
    ['a missing kind', { kind: undefined }],
    ['a missing media type', { media_type: undefined }],
    ['an unknown state', { state: 'lost' }],
    ['an unknown source', { source: 'bot' }],
    ['no source', { source: undefined }],
    ['a task of the wrong type', { session_id: 7 }],
    ['an empty task', { session_id: '' }],
    ['no time', { created_at: undefined }],
    ['a time that is none', { created_at: 'yesterday' }],
    ['no size on a file that is there', { size: undefined }],
  ])('counts a row with %s as unreadable and keeps the others', (_what, over) => {
    const got = listedOf(page({ ...file, ...over }, second));
    expect(got.files.map((f) => f.id)).toEqual([second.id]);
    expect(got.unread).toBe(1);
  });
  it('keeps unfamiliar files and pictures with an unfamiliar format as plain files', () => {
    const got = listedOf(page({ ...file, kind: 'film' }, { ...second, media_type: 'image/avif' }));
    expect(got.files.map((f) => f.kind)).toEqual(['other', 'other']);
    expect(got.unread).toBe(0);
  });
  it('a WebP is a picture: its preview is read and drawn', () => {
    expect(listedOf(page({ ...file, media_type: 'image/webp' })).files.map((f) => f.kind)).toEqual(['image']);
  });
  it('one id twice contradicts itself: the second row counts as unreadable', () => {
    expect(listedOf(page(file, { ...file, name: 'other.png' }))).toMatchObject({ files: [{ name: 'banner.png' }], unread: 1 });
  });
  it('never takes a field the documented answer does not have (a path, a port)', () => {
    expect(Object.keys(listedOf(page({ ...file, path: '/etc/x', port: 80, computer: 'c9' })).files[0]!)).toEqual(['id', 'name', 'kind', 'state', 'source', 'at', 'sessionId']);
  });
});

describe('the folder of a session (GET /sessions/{id} session.cwd)', () => {
  const who = { sessionId: 'sess-1', botId: 'chief', uid: 'u1' };
  const read = (over: Record<string, unknown> = {}) => ({ session: { id: 'sess-1', cwd: '/home/user/shop', origin: { kind: 'bot', bot_id: 'chief', bot_uid: 'u1', ref: 't1' }, ...over } });
  it('is its working folder', () => {
    expect(sessionFolderOf(read(), who)).toBe('/home/user/shop');
  });
  it.each([
    ['another session', { id: 'sess-2' }],
    ['no folder', { cwd: undefined }],
    ['a folder that is no whole path', { cwd: 'shop' }],
    ['a folder of the wrong type', { cwd: 4 }],
    ['no origin', { origin: undefined }],
    ['another Bot', { origin: { kind: 'bot', bot_id: 'scout', bot_uid: 'u1' } }],
    ['a Bot made again under the same name', { origin: { kind: 'bot', bot_id: 'chief', bot_uid: 'u2' } }],
    ['a chat of a person', { origin: { kind: 'user', bot_id: 'chief', bot_uid: 'u1' } }],
  ])('is not known with %s', (_what, over) => {
    expect(sessionFolderOf(read(over), who)).toBeNull();
  });
  it('is not known without a session', () => {
    expect(sessionFolderOf(null, who)).toBeNull();
    expect(sessionFolderOf({}, who)).toBeNull();
  });
});

const computer = (id: string, state: Computer['state'] = 'running'): Computer => ({ id, name: id, state }) as Computer;
const task = (sessionId: string, computerId = '', title = `Task ${sessionId}`): Delegate => ({ sessionId, title, state: 'closed', computerId, model: '', waitingOn: null, startedAt: '' });
const listed = (over: Partial<ListedFile> = {}): ListedFile => ({ id: 'a', name: 'a.txt', kind: 'text', state: 'released', source: 'delegate', at: '2026-12-27T10:00:00Z', ...over });
const world = { ownComputer: 'c1', botSession: 'sess-chief', tasks: new Map([['s1', task('s1')], ['s2', task('s2', 'c2')]]), folders: new Map<string, string>() };

describe('what the tab makes of the answers', () => {
  it('marks a PDF as a document even without a file extension', () => {
    expect(botFilesOf([listed({ name: 'report', kind: 'pdf' })], world).made[0]?.kind).toBe('document');
  });
  it('a shared file stands under made, with its task and that task\'s computer (none named: the Bot\'s own)', () => {
    const { made, sent } = botFilesOf([listed({ sessionId: 's1' }), listed({ id: 'b', sessionId: 's2' })], world);
    expect(sent).toEqual([]);
    expect(made.map((f) => [f.task, f.computerId])).toEqual([[{ id: 's1', title: 'Task s1' }, 'c1'], [{ id: 's2', title: 'Task s2' }, 'c2']]);
  });
  it('a task that no list names keeps its id and claims no title and no computer', () => {
    const [f] = botFilesOf([listed({ sessionId: 's9' })], world).made;
    expect(f!.task).toEqual({ id: 's9', title: '' });
    expect(f!.computerId).toBeUndefined();
  });
  it('what the Bot\'s own conversation shared is the Bot\'s, no task\'s', () => {
    expect(botFilesOf([listed({ sessionId: 'sess-chief' })], world).made[0]!.task).toBeUndefined();
  });
  it('what the person sent stands apart; a file that was not sent yet is not said to be sent', () => {
    const { made, sent } = botFilesOf([listed({ source: 'owner', state: 'bound' }), listed({ id: 'b', source: 'owner', state: 'staged' })], world);
    expect(made).toEqual([]);
    expect(sent.map((f) => f.id)).toEqual(['a']);
  });
  it('an expired and a deleted file say so, and neither opens', () => {
    const { made } = botFilesOf([listed({ state: 'expired' }), listed({ id: 'b', state: 'deleted' })], world);
    expect(made.map((f) => f.lost)).toEqual(['expired', 'deleted']);
    for (const f of made) expect(openWay(f, 'here', null, true)).toBeNull();
  });
  it('no file has a path or a port, so none leads to a folder', () => {
    const [f] = botFilesOf([listed({ sessionId: 's1' })], world).made;
    expect(f!.path).toBeUndefined();
    expect(f!.port).toBeUndefined();
    expect(placeWay({ target: { project: { id: 'p' }, container: { id: 'c1' } }, name: 'c1' } as never, f!)).toBeNull();
  });
  it('a picture opens here; another file is saved; while the Bot\'s computer is stopped neither', () => {
    const { made } = botFilesOf([listed({ kind: 'image', name: 'a.png' }), listed({ id: 'b' })], world);
    expect(made.map((f) => openWay(f, 'here', null, true)?.k)).toEqual(['view', 'copy']);
    expect(made.map((f) => openWay(f, 'stopped', null, false))).toEqual([null, null]);
  });
  it('the folders: the Bot\'s own first, then the tasks\', one row for each place, only on the Bot\'s own computer', () => {
    const folders = new Map([['sess-chief', '/home/user'], ['s1', '/home/user/shop'], ['s2', '/srv/elsewhere'], ['s3', '/home/user/shop']]);
    const tasks = new Map([...world.tasks, ['s3', task('s3')]]);
    const got = botFilesOf([listed({ sessionId: 's1' }), listed({ id: 'b', sessionId: 's2' }), listed({ id: 'c', sessionId: 's3' })], { ...world, tasks, folders }).folders;
    expect(got).toEqual([
      { path: '/home/user', computerId: 'c1', tasks: [] },
      { path: '/home/user/shop', computerId: 'c1', tasks: [{ id: 's1', title: 'Task s1' }, { id: 's3', title: 'Task s3' }] },
    ]);
  });
  it('a task that worked in the Bot\'s own folder adds no second row', () => {
    const folders = new Map([['sess-chief', '/home/user'], ['s1', '/home/user']]);
    expect(botFilesOf([listed({ sessionId: 's1' })], { ...world, folders }).folders).toEqual([{ path: '/home/user', computerId: 'c1', tasks: [] }]);
  });
  it('the files of one task, newest first', () => {
    const { made } = botFilesOf([listed({ sessionId: 's1' }), listed({ id: 'b', sessionId: 's1', at: '2026-12-27T11:00:00Z' }), listed({ id: 'c', sessionId: 's2' })], world);
    expect(ofTask(made, 's1').map((f) => f.id)).toEqual(['b', 'a']);
  });
});

describe('whether a computer can be reached', () => {
  it('says away only for a computer that a whole list does not have', () => {
    expect(reachOf('c9', [computer('c1')])).toBe('away');
    expect(reachOf('c9', Array.from({ length: 100 }, (_, i) => computer(`x${i}`)))).toBe('unknown');
    expect(reachOf(undefined, [])).toBe('unknown');
    expect(reachOf('c1', [computer('c1', 'stopped')])).toBe('stopped');
    expect(reachOf('c1', [computer('c1')])).toBe('here');
  });
  it('tells one that starts or needs attention from one that is stopped', () => {
    expect((['stopped', 'starting', 'attention'] as const).map((state) => reachOf('c1', [computer('c1', state)]))).toEqual(['stopped', 'starting', 'attention']);
  });
});
