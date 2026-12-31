// Vitest: the agent's Bot file answers as the page reads them (parse at the boundary): the Bot's own session read
// (started.bot_file_tools), a refused file's code, status and details, a dropped message receipt, the row for a file
// whose delivery is unknown, and the media type an inline attachment declares.
import { describe, expect, it } from 'vitest';
import { DROP_REASONS, droppedUnknown, logOf, sayAnswerOf, sayDroppedOf } from './data';
import { fileRefusalOf, leadFilesOf, type FilePolicy } from './files.logic';
import { prepareFile } from './files.read';
import types from './files.types.json';
import codes from './voice/voiceCodes.gen.json';

const who = { sessionId: 'sess-chief', botId: 'chief', uid: '0192f3a0-7c11-7' };
const origin = { kind: 'bot', bot_uid: who.uid, bot_id: who.botId, realm: 'global' };
/** A GET /sessions/{id} answer for the Bot's own attached session. */
const read = (started: unknown = { backend: 'llm', bot_file_tools: true }, over: Record<string, unknown> = {}) =>
  ({ session: { id: who.sessionId, origin }, attached: true, started, ...over });

describe('the Bot conversation file tools (GET /sessions/{id} started.bot_file_tools)', () => {
  it.each([
    ['the same realm', 'global', 'off'],
    ['no realm given', undefined, 'off'],
    ['a malformed realm', 7, null],
    ['another realm', 'aaaaaaaaaaaaaaaaaaaaaaa1', null],
  ])('with the expected realm, an origin with %s', (_what, realm, want) => {
    const o = realm === undefined ? { kind: 'bot', bot_uid: who.uid, bot_id: who.botId } : { ...origin, realm };
    expect(leadFilesOf(read({ backend: 'llm' }, { session: { id: who.sessionId, origin: o } }), { ...who, realm: 'global' })).toBe(want);
  });
  it.each([
    ['file tools listed', read(), 'on'],
    ['an older conversation: started without the field', read({ backend: 'llm' }), 'off'],
    ['the field false', read({ backend: 'llm', bot_file_tools: false }), 'off'],
  ])('a 200 with %s', (_what, raw, want) => {
    expect(leadFilesOf(raw, who)).toBe(want);
  });
  it.each([
    ['no session', { ...read(), session: undefined }],
    ['another session id', read(undefined, { session: { id: 'sess-other', origin } })],
    ['no origin', read(undefined, { session: { id: who.sessionId } })],
    ['an origin that is not a Bot', read(undefined, { session: { id: who.sessionId, origin: { ...origin, kind: 'user' } } })],
    ['another Bot id', read(undefined, { session: { id: who.sessionId, origin: { ...origin, bot_id: 'scout' } } })],
    ['another Bot uid (a Bot made again under the same id)', read(undefined, { session: { id: who.sessionId, origin: { ...origin, bot_uid: 'other' } } })],
    ['a delegate session (ref)', read(undefined, { session: { id: who.sessionId, origin: { ...origin, ref: 't1' } } })],
    ['not attached', read(undefined, { attached: false })],
    ['attached missing', read(undefined, { attached: undefined })],
    ['no start parameters', read(null)],
    ['start parameters that are a list', read([])],
    ['bot_file_tools of the wrong type', read({ bot_file_tools: 'yes' })],
    ['not an object', 'ok'],
  ])('unknown with %s', (_what, raw) => {
    expect(leadFilesOf(raw, who)).toBeNull();
  });
  it('a contradiction is unknown: start parameters with file tools on a session that is not attached', () => {
    expect(leadFilesOf(read({ bot_file_tools: true }, { attached: false }), who)).toBeNull();
  });
  it('kills a mutant that drops the uid check: the same answer for another Bot uid is never read as on', () => {
    const mutant = (raw: unknown) => leadFilesOf(raw, { ...who, uid: (raw as { session: { origin: { bot_uid: string } } }).session.origin.bot_uid });
    const other = read(undefined, { session: { id: who.sessionId, origin: { ...origin, bot_uid: 'other' } } });
    expect(mutant(other)).toBe('on');
    expect(leadFilesOf(other, who)).toBeNull();
  });
});

describe('a refused file (413, 415, 507 and 422 with details.switch and details.max_bytes)', () => {
  it.each([
    [413, 'file_too_large', { max_bytes: 10485760, switch: 'max_file_bytes' }, { code: 'file_too_large', switch: 'max_file_bytes', maxBytes: 10485760 }],
    [413, 'file_too_large', { max_bytes: 4194304 }, { code: 'file_too_large', maxBytes: 4194304 }],
    [413, 'file_too_large', { max_bytes: 1048576, switch: 'any_type_owner' }, { code: 'file_too_large', switch: 'any_type_owner', maxBytes: 1048576 }],
    [413, 'file_too_large', undefined, { code: 'file_too_large' }],
    [409, 'file_busy', undefined, { code: 'file_busy' }],
    [415, 'file_type_refused', { switch: 'any_type_owner' }, { code: 'file_type_refused', switch: 'any_type_owner' }],
    [415, 'file_type_refused', { switch: 'allowed_kinds' }, { code: 'file_type_refused', switch: 'allowed_kinds' }],
    [415, 'file_type_refused', undefined, { code: 'file_type_refused' }],
    [415, 'files_not_accepted', undefined, { code: 'files_not_accepted' }],
    [507, 'bot_files_full', { switch: 'max_disk_bytes' }, { code: 'bot_files_full', switch: 'max_disk_bytes' }],
    [422, 'file_invalid', {}, { code: 'file_invalid' }],
  ])('reads %i %s %j', (status, code, details, want) => {
    expect(fileRefusalOf(code, status, details)).toEqual(want);
  });
  it.each([
    ['a status that does not fit the code', 400, 'file_too_large', { max_bytes: 1 }],
    ['a switch the code cannot name', 413, 'file_too_large', { max_bytes: 1, switch: 'allowed_kinds' }],
    ['a switch on a busy file', 409, 'file_busy', { switch: 'max_file_bytes' }],
    ['a switch of the wrong type', 415, 'file_type_refused', { switch: 1 }],
    ['an unknown switch', 507, 'bot_files_full', { switch: 'disk' }],
    ['a size limit missing', 413, 'file_too_large', { switch: 'max_file_bytes' }],
    ['a size limit of the wrong type', 413, 'file_too_large', { max_bytes: '1048576' }],
    ['a size limit of zero', 413, 'file_too_large', { max_bytes: 0 }],
    ['a size limit on another code', 415, 'file_type_refused', { max_bytes: 1 }],
    ['details that are a list', 415, 'file_type_refused', []],
    ['another code', 400, 'bad_request', undefined],
    ['no code', 413, undefined, { max_bytes: 1 }],
  ])('null with %s', (_what, status, code, details) => {
    expect(fileRefusalOf(code, status, details)).toBeNull();
  });
});

describe('a log row whose role and runtime kind contradict each other', () => {
  const file = { id: 'bf_7KQ2M9T4XW1HB3ZD', ref: 'f1', name: 'chart.png', kind: 'image', media_type: 'image/png', size: 9, state: 'released' };
  it.each([['bot', 'file_delivery_unknown'], ['user', 'file_delivery_unknown'], ['bot', 'error']])('a %s row marked %s draws no file cards', (role, kind) => {
    const row = logOf({ items: [{ seq: 1, role, kind, text: 'x', at: '2026-12-14T00:00:00Z', files: [file] }] }).rows[0]!;
    expect(row.files).toBeNull();
  });
  it('a plain Bot reply keeps its files', () => {
    expect(logOf({ items: [{ seq: 1, role: 'bot', text: 'x', at: '2026-12-14T00:00:00Z', files: [file] }] }).rows[0]!.files).toHaveLength(1);
  });
});

describe('a dropped message receipt', () => {
  it('the reasons the page has words for are the published ones', () => {
    expect([...DROP_REASONS]).toEqual(codes.textDropped);
  });
  it.each(DROP_REASONS.map((r) => [r]))('reads dropped with reason %s', (reason) => {
    const raw = { message_id: 'msg-1', state: 'dropped', reason };
    expect(sayDroppedOf(raw)).toEqual({ messageId: 'msg-1', state: 'dropped', reason });
    expect(sayAnswerOf(raw)).toEqual({ messageId: 'msg-1', state: 'dropped', reason });
  });
  it('reads a dropped receipt with no reason, and a reason added later as itself, and holds both as unknown', () => {
    const none = sayDroppedOf({ message_id: 'msg-1', state: 'dropped' });
    const later = sayDroppedOf({ message_id: 'msg-1', state: 'dropped', reason: 'later_reason' });
    expect(none).toMatchObject({ reason: '' });
    expect(later).toMatchObject({ reason: 'later_reason' });
    // Only a documented definite reason frees a message; anything else keeps it held.
    expect(droppedUnknown(none!)).toBe(true);
    expect(droppedUnknown(later!)).toBe(true);
    expect(droppedUnknown(sayDroppedOf({ message_id: 'msg-1', state: 'dropped', reason: 'file_busy' })!)).toBe(false);
  });
  it('a posted or queued answer that names a drop reason contradicts itself: unreadable', () => {
    expect(sayAnswerOf({ message_id: 'msg-1', state: 'queued', reason: 'outcome_unknown' })).toBeNull();
    expect(sayAnswerOf({ message_id: 'msg-1', state: 'posted', turn_id: 't1', reason: 'key_conflict' })).toBeNull();
  });
  it.each([
    ['no message id', { state: 'dropped', reason: 'key_conflict' }],
    ['a message id that is not one segment', { message_id: '../m', state: 'dropped' }],
    ['a turn on a dropped message', { message_id: 'msg-1', state: 'dropped', turn_id: 'turn-1' }],
    ['a reason of the wrong type', { message_id: 'msg-1', state: 'dropped', reason: 3 }],
    ['a reason that is not a code', { message_id: 'msg-1', state: 'dropped', reason: 'Not Delivered' }],
  ])('null with %s', (_what, raw) => {
    expect(sayDroppedOf(raw)).toBeNull();
    expect(sayAnswerOf(raw)).toBeNull();
  });
});

describe('the row for a file whose delivery is unknown', () => {
  it('reads the agent row kind file_delivery_unknown as its own kind, never a plain note', () => {
    const page = logOf({ items: [
      { seq: 7, role: 'system', kind: 'file_delivery_unknown', text: "File delivery could not be confirmed. Check the Bot's files before retrying.", at: '2026-12-14T10:00:00Z', session_id: 'sess-chief' },
      { seq: 8, role: 'system', kind: 'something_newer', text: 'x', at: '2026-12-14T10:00:01Z' },
    ] });
    expect(page.rows.map((r) => r.kind)).toEqual(['fileUnknown', 'note']);
    expect(page.rows[0]).toMatchObject({ text: "File delivery could not be confirmed. Check the Bot's files before retrying.", sessionId: 'sess-chief' });
    expect(page.rows[0]?.files).toBeUndefined();
  });
});

describe('an inline attachment declares the type its bytes show', () => {
  const policy: FilePolicy = {
    accept_owner: true, any_type_owner: false, allowed_kinds: ['image', 'text', 'markdown', 'csv', 'json', 'pdf'],
    supported_kinds: ['image', 'text', 'markdown', 'csv', 'json', 'pdf'],
    max_file_bytes: 10 * 1024 * 1024, max_files_per_message: 4, max_disk_bytes: 256 * 1024 * 1024, retention_days: 7, vision_fallback: 'agent',
  };
  const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII='), (c) => c.charCodeAt(0));
  it.each([
    ['text bytes the browser calls a picture', new File(['plain words'], 'chart.png', { type: 'image/png' }), 'text/plain'],
    ['picture bytes the browser calls text', new File([png], 'notes.txt', { type: 'text/plain' }), 'image/png'],
    ['a CSV the browser gives no type', new File(['a,b\n1,2\n'], 'orders.csv'), 'text/csv'],
    ['JSON the browser calls text', new File(['{"a":1}'], 'data.json', { type: 'text/plain' }), 'application/json'],
  ])('%s', async (_what, file, media) => {
    const got = await prepareFile(file, policy, 'Unnamed');
    expect(got).toMatchObject({ file: { wire: { media_type: media } } });
  });

  // files.types.json: examples the agent sorts too, so both sides give a file the same type.
  it.each(types)('sorts $name as $kind', async ({ name, text, kind }) => {
    const file = new File([text], name);
    // An SVG is a picture the Bot is not shown: it is drawn for it, and no browser draws one here.
    expect(await prepareFile(file, policy, 'Unnamed')).toMatchObject(kind === 'other' ? { reason: name.endsWith('.svg') ? 'undrawn' : 'type' } : { file: { kind } });
    expect(await prepareFile(file, { ...policy, any_type_owner: true }, 'Unnamed')).toMatchObject({ file: { kind } });
  });
});
