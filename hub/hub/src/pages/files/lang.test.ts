// Vitest: the Files preview picks the kit CodeBlock language from the file name, or
// from a shell shebang; anything else, and any text too long to colour cheaply, stays plain.
import { describe, expect, it } from 'vitest';
import { CODE_LANG_WORDS } from '@kit';
import { previewLang } from './lang';

describe('previewLang', () => {
  it.each([
    ['package.json', 'json'], ['tsconfig.jsonc', 'json'],
    ['server.js', 'js'], ['index.mjs', 'js'], ['rollup.cjs', 'js'], ['App.jsx', 'js'],
    ['main.ts', 'ts'], ['View.tsx', 'ts'],
    ['config.yaml', 'yaml'], ['ci.YML', 'yaml'],
    ['tool.py', 'python'], ['request.http', 'http'],
    ['deploy.sh', 'shell'], ['setup.bash', 'shell'], ['prompt.zsh', 'shell'],
    ['index.html', 'html'], ['logo.svg', 'html'], ['site.css', 'css'], ['README.md', 'markdown'], ['main.go', 'go'],
    ['.env', 'toml'], ['app.env', 'toml'], ['Makefile', 'makefile'], ['Dockerfile', 'dockerfile'],
  ] as const)('%s → %s', (name, lang) => {
    expect(previewLang(name, 'x')).toBe(lang);
  });

  it.each([
    '#!/bin/sh\necho hi', '#!/bin/bash\necho hi', '#!/usr/bin/env bash\necho hi', '#! /bin/zsh\necho hi', '#!/usr/bin/env sh',
  ])('a file without a known extension and a shell shebang is shell: %j', (text) => {
    expect(previewLang('run', text)).toBe('shell');
  });

  it.each([
    ['notes.txt', 'plain words'], ['notes.txt', '{"a": 1}'], ['hosts', '127.0.0.1 x'], ['run', 'echo no shebang'],
    ['weird.', '{}'], ['noext', '#!/bin/shell-like\n'],
  ])('%s stays plain', (name, text) => {
    expect(previewLang(name, text)).toBeUndefined();
  });

  it('a file without an extension reads by a text that leaves no doubt', () => {
    expect(previewLang('run', '#!/usr/bin/env node\nconsole.log(1)')).toBe('js');
    expect(previewLang('settings', '{"a": 1}')).toBe('json');
  });

  it('the extension wins over a shebang (a .py script that starts with #!/bin/sh still reads as Python)', () => {
    expect(previewLang('tool.py', '#!/bin/sh\n')).toBe('python');
  });

  it('a text too long for colours keeps its language, so the block can say why it is plain', () => {
    const big = 'a'.repeat(100_001);
    expect(previewLang('data.json', big)).toBe('json');
    expect(previewLang('deploy.sh', big)).toBe('shell');
  });

  it('the extensions are the kit\'s one table, the one Ask uses', () => {
    for (const [lang, words] of CODE_LANG_WORDS) for (const w of words.split(' ')) {
      if (/^[a-z0-9]{1,12}$/.test(w)) expect([w, previewLang(`file.${w}`, 'x')]).toEqual([w, lang]);
    }
  });
});
