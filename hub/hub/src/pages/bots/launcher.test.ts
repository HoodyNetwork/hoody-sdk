// Vitest: the Hub makes the Bot chat page's "Save as HTML" file byte for byte (parts/launcher.pure.ts). launcher-vectors.json
// is the chat page's own output (its buildLauncher and exportName, run as the page serves them), byte for byte the server's
// copy of these vectors: every file, every name and every refusal in it is reproduced here. Never edit the vectors by hand:
// they are made from the chat page, and both copies change with it.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import vectors from './launcher-vectors.json';
import { BOT_KEY_RE, buildLauncher, exportName, launcherFile, launcherLabel, launcherOrigin } from './parts/launcher.pure';

interface Launcher { origin: string; label: string; key: string | null; theme: string | null; html: string }
const V = vectors as unknown as { version: number; launchers: Launcher[]; names: Array<{ label: string; file: string }>; refused: Array<Omit<Launcher, 'html'>> };
const KEY = `hbk_${'k'.repeat(43)}`;

describe('the vectors are the chat page\'s whole matrix', () => {
  it('hold files with and without a key, in every theme, and names and refusals', () => {
    expect(V.version).toBe(1);
    expect(V.launchers.length).toBeGreaterThanOrEqual(18);
    expect(new Set(V.launchers.map((l) => `${l.key === null ? 'nokey' : 'key'}:${l.theme ?? 'none'}`))).toEqual(new Set(['nokey:none', 'nokey:dark', 'nokey:light', 'key:none', 'key:dark', 'key:light']));
    expect(V.launchers.some((l) => l.origin.startsWith('http://'))).toBe(true);
    expect(V.names.length).toBeGreaterThanOrEqual(6);
    expect(V.refused.length).toBeGreaterThanOrEqual(5);
    // Every file is a different text: a builder that dropped the key or the theme could not match them all.
    expect(new Set(V.launchers.map((l) => l.html)).size).toBe(V.launchers.length);
  });
});

describe('buildLauncher: the chat page\'s file, byte for byte', () => {
  it.each(V.launchers.map((l, i) => [i, l] as const))('vector %i', (_i, l) => {
    expect(buildLauncher(l.origin, l.label, l.key, l.theme)).toBe(l.html);
  });

  it.each(V.refused.map((r, i) => [i, r] as const))('refuses what the chat page refuses: vector %i', (_i, r) => {
    expect(() => buildLauncher(r.origin, r.label, r.key, r.theme)).toThrow();
  });

  it('the key and the theme ride after #, the key first, and only when given', () => {
    const at = 'https://alice-bot.hoody.bot';
    expect(buildLauncher(at, 'alice-bot', null, null)).toContain('url=https://alice-bot.hoody.bot/">');
    expect(buildLauncher(at, 'alice-bot', KEY, 'dark')).toContain(`url=https://alice-bot.hoody.bot/#key=${KEY}&amp;theme=dark">`);
    expect(buildLauncher(at, 'alice-bot', null, 'light')).toContain('href="https://alice-bot.hoody.bot/#theme=light"');
    // An empty theme is none, as on the page (it only refuses a theme it does not know).
    expect(buildLauncher(at, 'alice-bot', null, '')).toBe(buildLauncher(at, 'alice-bot', null, null));
  });

  it('escapes the label as the page does (all five characters), in the title and in the link', () => {
    const html = buildLauncher('https://a.example', `<&"'>`, null, null);
    expect(html).toContain('<title>&lt;&amp;&quot;&#39;&gt; · Hoody Bot</title>');
    expect(html).toContain('>Open &lt;&amp;&quot;&#39;&gt;</a>');
    expect(html).not.toContain(`<&"'>`);
  });

  it('refuses more than the vectors name: a path, a query, a trailing slash, a key of another shape or an empty one', () => {
    for (const origin of ['https://a.example/x', 'https://a.example?x=1', 'https://a.example#k', 'https://a.example/', 'ftp://a.example', '', 'https://-a.example']) {
      expect(() => buildLauncher(origin, 'a', null, null), origin).toThrow('origin');
    }
    for (const key of ['', `hbk_${'k'.repeat(42)}`, `hbk_${'k'.repeat(44)}`, `hbk_${'k'.repeat(42)}_`, `hk_${'k'.repeat(44)}`]) {
      expect(() => buildLauncher('https://a.example', 'a', key, null), key).toThrow('key');
    }
    expect(() => buildLauncher('https://a.example', 'a', null, 'Dark')).toThrow('theme');
  });

  it('the vectors\' key is the chat page\'s key shape (the Hub offers the file with a key only for that shape)', () => {
    expect(BOT_KEY_RE.test(KEY)).toBe(true);
    expect(V.launchers.filter((l) => l.key !== null).every((l) => l.key === KEY)).toBe(true);
  });
});

describe('exportName: <label>.html, as the page names it', () => {
  it.each(V.names.map((n) => [n.label, n.file] as const))('%j', (label, file) => {
    expect(exportName(label)).toBe(file);
  });
});

describe('the Hub\'s inputs: the chat page\'s address and its name', () => {
  it('launcherOrigin takes the address the Hub shows (one slash at the end) and gives what the page would have', () => {
    expect(launcherOrigin('https://chief-shop-bot.hoody.bot/')).toBe('https://chief-shop-bot.hoody.bot');
    expect(launcherOrigin('https://chief-shop-bot.hoody.bot')).toBe('https://chief-shop-bot.hoody.bot');
    for (const bad of [null, undefined, '', '/', 'https://Chief.hoody.bot/', 'https://a.hoody.bot/v1', 'https://a.hoody.bot//', 'javascript:alert(1)']) {
      expect(launcherOrigin(bad), String(bad)).toBeNull();
    }
  });

  it('launcherLabel is the host\'s first label, as the page names itself before it reads the Bot', () => {
    expect(launcherLabel('https://amber-falcon-river-k7m2q.hoody.bot')).toBe('amber-falcon-river-k7m2q');
    expect(launcherLabel('https://alice-bot.bots.example.net')).toBe('alice-bot');
    expect(launcherLabel('http://127.0.0.1:8080')).toBe('127');
  });

  it('launcherFile gives the vector\'s file and name for a Bot address, with and without its key', () => {
    const byHost = V.launchers.filter((l) => l.theme === null && l.label === launcherLabel(l.origin));
    expect(byHost.length).toBeGreaterThanOrEqual(4);
    for (const l of byHost) expect(launcherFile(l.origin, l.key)).toEqual({ name: `${l.label}.html`, html: l.html });
  });
});

describe('the builder is pure', () => {
  it('imports nothing and names no browser global, so the terminal build loads it as it is', () => {
    const text = readFileSync(join(import.meta.dirname, 'parts/launcher.pure.ts'), 'utf8');
    const code = text.replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(code).not.toMatch(/^\s*import\b/m);
    expect(code).not.toMatch(/\b(?:document|window|localStorage|sessionStorage|navigator|location|Blob|URL)\b/);
  });
});
