// Vitest: the one word/extension → CodeBlock language table that Ask's code blocks and Files'
// previews share.
import { describe, expect, it } from 'vitest';
import { CODE_LANG_WORDS, codeLangName, codeLangOfFence, codeLangOfPath, codeLangOfText, codeLangOfWord } from './codeLang';

describe('codeLang', () => {
  it.each([
    ['json', 'json'], ['jsonc', 'json'], ['json5', 'json'],
    ['sh', 'shell'], ['bash', 'shell'], ['shell', 'shell'], ['zsh', 'shell'], ['ksh', 'shell'], ['console', 'shell'],
    ['js', 'js'], ['javascript', 'js'], ['jsx', 'js'], ['mjs', 'js'], ['cjs', 'js'], ['node', 'js'],
    ['ts', 'ts'], ['typescript', 'ts'], ['tsx', 'ts'], ['mts', 'ts'], ['cts', 'ts'],
    ['yaml', 'yaml'], ['yml', 'yaml'], ['http', 'http'], ['py', 'python'], ['python', 'python'],
    ['diff', 'diff'], ['patch', 'diff'],
    ['html', 'html'], ['svg', 'html'], ['vue', 'html'], ['svelte', 'html'], ['xml', 'html'], ['css', 'css'], ['scss', 'css'],
    ['md', 'markdown'], ['go', 'go'], ['rust', 'rust'], ['c++', 'cpp'], ['c#', 'csharp'], ['h', 'c'], ['ini', 'toml'], ['env', 'toml'],
    ['language-js', 'js'], ['js{1,3}', 'js'], ['html:src/index.html', 'html'],
  ] as const)('the word %s names %s', (word, lang) => {
    expect(codeLangOfWord(word)).toBe(lang);
  });

  it('a word is read case-insensitively, leading dots ignored', () => {
    expect(codeLangOfWord('TSX')).toBe('ts');
    expect(codeLangOfWord('.YML')).toBe('yaml');
    expect(codeLangOfWord('..py')).toBe('python');
  });

  it.each(['', 'txt', 'elixir', 'constructor', '__proto__', 'toString'])('%j is plain', (word) => {
    expect(codeLangOfWord(word)).toBeUndefined();
  });

  it('a path names the language of its extension; no extension or an unknown one is plain', () => {
    expect(codeLangOfPath('/a/b/run.py')).toBe('python');
    expect(codeLangOfPath('ci.YML')).toBe('yaml');
    expect(codeLangOfPath('app.min.js')).toBe('js');
    expect(codeLangOfPath('fix-1.PATCH')).toBe('diff');
    expect(codeLangOfPath('notes.txt')).toBeUndefined();
    expect(codeLangOfPath('weird.')).toBeUndefined();
    expect(codeLangOfPath('LICENSE')).toBeUndefined();
    expect(codeLangOfPath('file.typescripttypes')).toBeUndefined(); // an extension is 1 to 12 letters or digits
    expect(codeLangOfPath(undefined)).toBeUndefined();
    expect(codeLangOfPath('x.constructor')).toBeUndefined();
  });

  it.each([
    ['/srv/Dockerfile', 'dockerfile'], ['Dockerfile.dev', 'dockerfile'], ['Makefile', 'makefile'], ['.env', 'toml'], ['.env.local', 'toml'],
    ['/home/user/.bashrc', 'shell'], ['Gemfile', 'ruby'],
  ] as const)('a file with a fixed name: %s is %s', (name, lang) => {
    expect(codeLangOfPath(name)).toBe(lang);
  });

  it('a fence that names a language outside the table is generic; a word for text, or none, is not', () => {
    for (const w of ['elixir', 'zig', 'constructor']) expect([w, codeLangOfFence(w)]).toEqual([w, 'generic']);
    for (const w of ['', 'text', 'plaintext', 'log', '1.', undefined]) expect([w, codeLangOfFence(w)]).toEqual([w, undefined]);
    expect(codeLangOfFence('html')).toBe('html');
  });

  it('the name shown over a block', () => {
    expect(['tsx', 'mts', 'html', 'svg', 'c++', 'cs', 'go', 'py', 'env', 'elixir', ''].map(codeLangName)).toEqual([
      'TypeScript', 'TypeScript', 'HTML', 'SVG', 'C++', 'C#', 'Go', 'Python', '.env', '', '',
    ]);
  });

  it.each([
    ['#!/usr/bin/env node\nx()', 'js'], ['#!/bin/bash\nls', 'shell'], ['#!/usr/bin/env -S python3\nx', 'python'], ['<?php echo 1;', 'php'],
    ['<!DOCTYPE html>\n<p>', 'html'], ['<?xml version="1.0"?><a/>', 'html'], ['<div class="a">\n<b>x</b>\n</div>', 'html'],
    ['{"a": [1, 2]}', 'json'], ['--- a/x\n+++ b/x\n@@ -1 +1 @@\n-a\n+b', 'diff'], ['GET /x HTTP/1.1\nHost: a', 'http'], ['HTTP/1.1 200 OK', 'http'],
  ] as const)('a text that leaves no doubt: %j is %s', (text, lang) => {
    expect(codeLangOfText(text)).toBe(lang);
  });

  it.each(['', 'Hello, world.', 'const a = 1;', 'a < b and c > d', '<name>', '{ not json }', '{"half": ', '[1, 2]', '[note]', '- one\n- two', '#!/bin/shell-like\n', 'GET well soon'])(
    'anything less certain has no language: %j', (text) => {
      expect(codeLangOfText(text)).toBeUndefined();
    });

  it('the table lists each word once', () => {
    const words = CODE_LANG_WORDS.flatMap(([, w]) => w.split(' '));
    expect(new Set(words).size).toBe(words.length);
  });
});
