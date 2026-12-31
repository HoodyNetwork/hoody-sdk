import { expect, it } from 'vitest';
import { repeatOf, type Here } from './repeat';

const chat = { realm: 'global', cwd: '/srv/api', agent: 'reviewer', model: 'openai/gpt-5-mini', claude: false };
const free: Here = { realm: 'global', computer: 'c1', asks: 'everything' };
const careful: Here = { ...free, asks: 'asks' };

it('starts with the folder, the role and the model of that chat, and names a role that is not the usual one', () => {
  expect(repeatOf(chat, { strict: false, yolo: true }, free)).toEqual({
    ok: true, asks: 'everything', model: 'openai/gpt-5-mini', role: 'reviewer', opts: { agent: 'reviewer', model: 'openai/gpt-5-mini', cwd: '/srv/api', strict: false },
  });
  expect(repeatOf({ ...chat, agent: 'general' }, { strict: true, yolo: false }, free)).toMatchObject({ role: null, opts: { agent: 'general' } });
});

it('names the model of a plan as a start does, from the plain id the chat\'s row carries', () => {
  expect(repeatOf({ ...chat, claude: true, model: 'claude-opus-5-6' }, { strict: true, yolo: false }, free)).toMatchObject({ asks: 'strict', opts: { claude: { model: 'claude-code/claude-opus-5-6' }, strict: true } });
  expect(repeatOf({ ...chat, agy: true, model: 'gemini-3-pro' }, { strict: true, yolo: false }, free)).toMatchObject({ opts: { antigravity: { model: 'antigravity/gemini-3-pro' } } });
});

it('is never freer than that chat was, nor than a new chat is now', () => {
  expect(repeatOf(chat, { strict: false, yolo: false }, free)).toMatchObject({ asks: 'asks', opts: { askFirst: true } });
  expect(repeatOf(chat, { strict: false, yolo: true }, careful)).toMatchObject({ asks: 'asks', opts: { askFirst: true } });
  expect(repeatOf(chat, { strict: true, yolo: null }, free)).toMatchObject({ asks: 'strict' });
});

it('starts nothing in another realm or for a chat that worked on another computer', () => {
  const asked = { strict: true, yolo: false };
  expect(repeatOf(chat, asked, { ...free, realm: '6a1f0c2d3e4b5a69788796a5' })).toEqual({ ok: false, why: 'realm' });
  expect(repeatOf({ ...chat, on: 'c2' }, asked, free)).toEqual({ ok: false, why: 'computer' });
  expect(repeatOf({ ...chat, on: 'c1' }, asked, free)).toMatchObject({ ok: true });
});

it('repeats in no role that is not known, nor in one of Hoody\'s own', () => {
  for (const agent of [undefined, '', 'script-writer']) expect(repeatOf({ ...chat, agent }, { strict: true, yolo: false }, free)).toEqual({ ok: false, why: 'role' });
});

it('does not guess', () => {
  expect(repeatOf(chat, null, careful)).toEqual({ ok: false, why: 'permission' });
  expect(repeatOf(chat, { strict: false, yolo: null }, careful)).toEqual({ ok: false, why: 'permission' });
  expect(repeatOf({ ...chat, model: undefined }, { strict: true, yolo: false }, careful)).toEqual({ ok: false, why: 'model' });
  expect(repeatOf({ ...chat, claude: true }, { strict: true, yolo: false }, careful)).toEqual({ ok: false, why: 'model' });
  expect(repeatOf({ ...chat, cwd: 'relative' }, { strict: true, yolo: false }, careful)).toEqual({ ok: false, why: 'folder' });
  expect(repeatOf({ ...chat, cwd: '' }, { strict: true, yolo: false }, careful)).toEqual({ ok: false, why: 'folder' });
});
