// Vitest: the Ask lines never say which side the Agent dock sits on. Its side follows the layout and
// the reading direction, so "on the right" is wrong for some people; the words point at Agent, not at a place.
// And the starter ideas' words, in every language: one or two short sentences a person would write, whole enough to be
// sent as they stand, so the answer is a result and not a question back; the open one waits for its end.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { unfinishedStart } from '@kit/ask.pure';
import { describe, expect, it } from 'vitest';
import { HUB_LANGUAGES } from '@kit/lang';
import strings from './strings.en.json';

it('no Ask string names a side', () => {
  for (const [key, text] of Object.entries(strings))
    if (key.startsWith('ask.')) expect(text, key).not.toMatch(/\b(left|right)\b/i);
});

describe('the starter ideas’ words', () => {
  const IDEAS = ['agents', 'online', 'running', 'backup'] as const;
  const TAGS = HUB_LANGUAGES.map((l) => l.tag);
  const table = (tag: string): Record<string, string> => JSON.parse(readFileSync(join(import.meta.dirname, `strings.${tag}.json`), 'utf8')) as Record<string, string>;
  const sentences = (tag: string, text: string): number => [...new Intl.Segmenter(tag, { granularity: 'sentence' }).segment(text)].filter((s) => s.segment.trim() !== '').length;

  it.each(TAGS)('%s: at most two sentences and 150 characters, on one line', (tag) => {
    for (const id of IDEAS) {
      const text = table(tag)[`ask.chip.${id}.p`] ?? '';
      expect(text.length, `${tag} ${id}`).toBeGreaterThan(0);
      expect(text.length, `${tag} ${id}: ${text}`).toBeLessThanOrEqual(150);
      expect(sentences(tag, text), `${tag} ${id}: ${text}`).toBeLessThanOrEqual(2);
      expect(text, `${tag} ${id}`).not.toContain('\n');
    }
  });

  // The chat starts on the computer the sentence is about: an agent there does not know it by its name. The button may.
  it('no idea sends a computer’s name; the button of what is running still shows it', () => {
    for (const tag of TAGS) {
      for (const id of IDEAS) expect(table(tag)[`ask.chip.${id}.p`] ?? '{{', `${tag} ${id}`).not.toContain('{{');
      expect(table(tag)['ask.chip.running'], tag).toContain('{{name}}');
    }
  });

  it.each(TAGS)('%s: what is running asks for the person’s own things, Bots too, and whether anything is broken; Hoody’s own programs get one sentence, at the end', (tag) => {
    const [ask = '', hoody = '', ...rest] = [...new Intl.Segmenter(tag, { granularity: 'sentence' }).segment(table(tag)['ask.chip.running.p'] ?? '')].map((s) => s.segment.trim()).filter(Boolean);
    expect(rest).toEqual([]);
    expect(ask, tag).toMatch(/[?？؟]$/u);
    expect(ask, tag).toContain('Bot');
    expect(ask, tag).not.toContain('Hoody');
    expect(hoody, tag).toContain('Hoody');
  });

  it('the coding agents are named, the same four in every language', () => {
    for (const tag of TAGS) for (const name of ['Claude Code', 'Codex', 'Gemini CLI', 'OpenCode']) expect(table(tag)['ask.chip.agents.p'], tag).toContain(name);
  });

  it('what is meant and what happens is said: what is running means the person’s own things; every program that runs now, asked before one is interrupted; the copy stays on this computer', () => {
    const words = strings as Record<string, string>;
    expect(words['ask.chip.running.p']).toBe("Which of my websites, apps, scripts and Bots are running on this computer, and is anything broken? One sentence is enough for Hoody's own programs.");
    expect(words['ask.chip.online.p']).toBe('Make every program of mine that runs now start by itself after a restart. Ask me before you interrupt one.');
    expect(words['ask.chip.backup.p']).toBe('Keep a nightly copy of my home folder on this computer. If that is already set up, tell me whether it has run and worked.');
  });

  it.each(TAGS)('%s: the Bot’s sentence is unfinished until a word was added, wherever it stands', (tag) => {
    const start = table(tag)['ask.chip.botStart'] ?? '';
    for (const same of [start, start.trimEnd(), `${start}...`, ` ${start}\n`]) expect(unfinishedStart(same, [start]), `${tag}: ${JSON.stringify(same)}`).toBe(true);
    for (const more of [`${start}7`, `7 ${start}`, start.replace('Bot', '7 Bot')]) expect(unfinishedStart(more, [start]), `${tag}: ${JSON.stringify(more)}`).toBe(false);
    expect(table(tag)['ask.unfinished'], tag).toBeTruthy();
  });
});
