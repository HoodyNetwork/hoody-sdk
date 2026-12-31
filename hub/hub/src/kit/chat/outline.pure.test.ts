// What the outline reads from a turn's own blocks.
import { describe, expect, it } from 'vitest';
import type { ConvBlock } from '../agent/source';
import { answerTo, stateOf } from './outline.pure';

const ask = (text = 'Do it', more: object = {}) => ({ k: 'user', key: 'u', text, at: 0, ...more }) as unknown as ConvBlock;
const reply = (text = 'Done.', more: object = {}) => ({ k: 'reply', key: 'r', text, streaming: false, final: true, cost: null, at: null, ...more }) as unknown as ConvBlock;
const line = (more: object = {}) => ({ k: 'line', key: 'l', text: 'x', tone: 'info', ...more }) as unknown as ConvBlock;
const steps = (rows: object[], more: object = {}) => ({ k: 'steps', key: 's', label: '', state: 'ok', rows: rows.map((r, i) => ({ id: `r${i}`, verb: 'x', state: 'ok', ...r })), ...more }) as unknown as ConvBlock;

describe('stateOf', () => {
  it('a turn with its answer is done, whatever failed on the way', () => {
    expect(stateOf([ask(), steps([{ state: 'failed' }]), reply()], null)).toBe('done');
  });
  it('the newest turn takes what the chat says; a queued one is next all the same', () => {
    expect(stateOf([ask(), reply()], 'running')).toBe('running');
    expect(stateOf([ask()], 'needs')).toBe('needs');
    expect(stateOf([ask('a', { queued: true })], 'needs')).toBe('queued');
  });
  it('an answer still being written, or a step at work, is running', () => {
    expect(stateOf([ask(), reply('Half', { streaming: true, final: false })], null)).toBe('running');
    expect(stateOf([ask(), steps([{ state: 'running' }], { state: 'running' })], null)).toBe('running');
  });
  it('how a turn without an answer ended', () => {
    expect(stateOf([ask(), line({ tone: 'bad' })], null)).toBe('failed');
    expect(stateOf([ask(), line({ end: { state: 'failed' } })], null)).toBe('failed');
    expect(stateOf([ask(), line({ end: { state: 'cancelled' } })], null)).toBe('stopped');
    expect(stateOf([ask(), line({ recheck: true })], null)).toBe('unsure');
    expect(stateOf([ask('a', { note: { text: 'Not sent', bad: true } })], null)).toBe('failed');
  });
  it('a failure after an earlier answer of the same request counts', () => {
    expect(stateOf([ask(), reply(), line({ tone: 'bad' })], null)).toBe('failed');
  });
  it('a plain line says nothing about the end', () => {
    expect(stateOf([ask(), reply(), line()], null)).toBe('done');
  });
});

describe('answerTo', () => {
  it('only a request too short to tell', () => {
    expect(answerTo('Yes.', [ask('Yes.'), reply('Bats find a way **round** now.\n\nMore.')])).toBe('Bats find a way round now.');
    expect(answerTo('Give every player a position.', [ask(), reply()])).toBe('');
  });
  it('nothing where the answer has no words of its own, or is not finished', () => {
    expect(answerTo('Numbers?', [ask(), reply('| a | b |\n|---|---|\n| 1 | 2 |')])).toBe('');
    expect(answerTo('Yes.', [ask(), reply('Half', { final: false })])).toBe('');
  });
});
