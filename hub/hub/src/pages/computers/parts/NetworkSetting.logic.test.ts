// The computer's network setting: only a `block` that is on blocks; an answer that cannot be read whole says nothing (null).
import { describe, expect, it } from 'vitest';
import { networkSettingOf, shownAccess } from './NetworkSetting.logic';

const ID = 'c'.repeat(24);
const answer = (data: unknown) => ({ statusCode: 200, message: 'ok', data });
const blocks = (o: Record<string, unknown> = {}) => networkSettingOf(answer({ computer_id: ID, configured: true, type: 'block', status: 'running', ...o }), ID)?.blocks;

describe('networkSettingOf', () => {
  it('a block that is on blocks: running, or just saved', () => {
    expect(blocks()).toBe(true);
    expect(blocks({ status: 'configured' })).toBe(true);
    expect(blocks({ remote_status: { is_running: true } })).toBe(true);
    expect(blocks({ remote_status: null })).toBe(true);
  });

  it('a block that is stopped does not', () => {
    expect(blocks({ status: 'stopped' })).toBe(false);
    expect(blocks({ status: 'stopped', remote_status: { is_running: false } })).toBe(false);
  });

  it('a block in error, or reported as not running, says nothing: never that access is allowed', () => {
    expect(blocks({ status: 'error' })).toBeUndefined();
    for (const status of ['configured', 'running']) expect(blocks({ status, remote_status: { is_running: false } })).toBeUndefined();
  });

  it('a proxy, or no setting, blocks nothing', () => {
    for (const type of ['socks5', 'http', 'https']) for (const status of ['running', 'error']) expect(blocks({ type, status })).toBe(false);
    expect(networkSettingOf(answer({ computer_id: ID, configured: false }), ID)).toEqual({ computer: ID, blocks: false });
  });

  it('an answer that cannot be read whole says nothing', () => {
    for (const raw of [undefined, null, 'x', {}, answer(null), answer([]), answer({})]) expect(networkSettingOf(raw, ID)).toBeNull();
    for (const o of [{ computer_id: 'd'.repeat(24) }, { configured: 'yes' }, { type: 'drop' }, { type: undefined }, { status: 'on' }, { status: undefined }, { remote_status: 'up' }, { remote_status: { is_running: 1 } }]) expect(blocks(o)).toBeUndefined();
  });
});

describe('shownAccess', () => {
  it('a setting that blocks makes access blocked, whatever the rules say, also while only a part of them is set', () => {
    for (const x of ['off', 'on', 'unknown', 'partial'] as const) expect(shownAccess(x, 'blocks')).toBe('on');
  });

  it('without such a setting the rules alone say it', () => {
    for (const x of ['off', 'on', 'unknown', 'partial'] as const) expect(shownAccess(x, 'open')).toBe(x);
  });

  it('rules that allow it never say so alone: still reading, or can\'t tell; a block of theirs stands by itself', () => {
    expect((['off', 'on', 'unknown', 'partial'] as const).map((x) => shownAccess(x, 'reading'))).toEqual(['reading', 'on', 'unknown', 'partial']);
    expect((['off', 'on', 'unknown', 'partial'] as const).map((x) => shownAccess(x, 'unread'))).toEqual(['unknown', 'on', 'unknown', 'partial']);
  });
});
