// Vitest: which files an approval card asks a person to open before it allows them. Wherever the path and the text of the call don't tell, it asks.
import { describe, expect, it } from 'vitest';
import { LONG_LINE, longText } from './code';
import { fileRuns } from './fileRuns';

describe('fileRuns', () => {
  it.each([
    'notes.md', '/home/user/snail.html', 'src/pages/Settings.tsx', 'src/styles/site.css', '/tmp/list.csv', './docs/guide.mdx', '/home/user/My Files/letter.txt', 'icons/logo.svg',
    // ordinary source files and tables of data: asked for each of them, a person would press without reading
    'src/sum.ts', 'src/sum.py', 'lib/list.js', 'main.go', 'src/lib.rs', 'query.sql', 'data/cities.json', 'locales/en.json', 'openapi.yaml', 'content/menu.toml', 'src/builder.ts', 'src/settingsPage.ts',
  ])('%s is allowed with its lines closed', (path) => {
    expect(fileRuns(path, 'hello')).toBe(false);
  });

  it.each([
    '/home/user/.bashrc', '~/.profile', '/home/user/.ssh/authorized_keys', '.github/workflows/build.md', 'app/.env', '/home/user/.config/note.txt',
    '/etc/cron.d/backup', '/etc/motd.txt', '/var/spool/cron/user', '/usr/local/share/a.md', '/hoody/plugins/agent/readme.md',
    'units/backup.service', 'units/backup.timer', 'package.json', 'Makefile', 'Dockerfile', 'ci.yml', 'settings.toml', 'run.sh', 'tool', 'data.unknown', 'docs/', '',
    'AGENTS.md', 'web/CLAUDE.md', 'skills/pdf/SKILL.md', 'requirements.txt', 'requirements-dev.txt', 'CMakeLists.txt',
    '../notes.md', 'docs/../../notes.md', 'C:\\Users\\a\\.npmrc',
    'web/composer.json', 'docker-compose.yml', 'compose.prod.yaml', 'azure-pipelines.yml', 'pyproject.toml', 'pnpm-workspace.yaml', 'pom.xml', 'mcp.json', 'settings.local.json', 'tsup.config.json',
    'vite.config.ts', 'setup.py', 'conftest.py', 'gulpfile.js', 'eslintrc.js', 'jest.setup.ts',
  ])('%s may run or decide what runs', (path) => {
    expect(fileRuns(path, 'hello')).toBe(true);
  });

  it('a first line that names a program makes any file a script', () => {
    expect(fileRuns('src/sum.py', '#!/usr/bin/env python3\nprint(1)')).toBe(true);
    expect(fileRuns('notes.txt', '#!/bin/sh\nmake')).toBe(true);
    expect(fileRuns('notes.txt', '\uFEFF#!/bin/sh')).toBe(true);
    expect(fileRuns('src/lib.rs', '#![allow(dead_code)]')).toBe(false);
  });

  it('the rights the call gives the file: one that may run, or that is not read, asks', () => {
    for (const mode of ['0755', '755', 0o755, 'u+x', '', {}, '4644']) expect(fileRuns('src/sum.ts', 'x', mode)).toBe(true);
    for (const mode of [undefined, null, '0644', '600']) expect(fileRuns('src/sum.ts', 'x', mode)).toBe(false);
  });
});

it('longText: the characters are counted once one line is longer than a person reads across', () => {
  expect(longText(['a'.repeat(LONG_LINE), 'b'])).toBe(0);
  expect(longText(['a'.repeat(LONG_LINE + 1), 'bc'])).toBe(LONG_LINE + 3);
  expect(longText([])).toBe(0);
});
