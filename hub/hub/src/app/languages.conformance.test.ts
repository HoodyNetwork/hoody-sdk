// The translations are data, gated here: every strings.<tag>.json under src is the translation of the strings.en.json
// beside it, with every one of that file's keys, its placeholders and nothing but plain text; a translation names nothing its
// English does not; and the wording a reader must have checked is pinned, so it cannot change without a new reading.
// scripts/lang-status.ts prints the same findings per language, and its --prune drops keys the English no longer has.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { missingKeys, slotsVerdict, tableProblems, englishOf as englishText, type Table } from '../../scripts/lang-check';
import { englishOf, languageTables, languageTags, tableFiles, translated } from '../../scripts/lang-tables';
import { HUB_LANGUAGES, HUB_SOURCE_LANGUAGE } from '../kit/lang';

const SRC = join(import.meta.dirname, '..');
const json = (rel: string): Record<string, unknown> => JSON.parse(readFileSync(join(SRC, rel), 'utf8')) as Record<string, unknown>;
const TAGS = languageTags(SRC);
const ENGLISH = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).map((f) => f.split(sep).join('/')).filter((f) => f.endsWith('strings.en.json')).sort();

/** Texts that wait for their translation because nobody can open them: behind a build flag that is off in every build. Each
 *  is `<English file> <key>` with its flag, and comes off this list when it is translated. (A folder nobody can open yet is
 *  left out whole: SKIP in scripts/lang-tables.ts.) */
const NOT_OPEN_YET: Readonly<Record<string, string>> = {};

/** Every (tag, translated file, its table, its English table). */
function* tables(): Generator<{ tag: string; file: string; its: Record<string, unknown>; en: Table }> {
  for (const tag of TAGS)
    for (const file of tableFiles(SRC, tag)) {
      const enFile = englishOf(file, tag);
      if (existsSync(join(SRC, enFile))) yield { tag, file, its: json(file), en: json(enFile) as Table };
    }
}

describe('the Hub’s languages on disk', () => {
  it('are exactly the translations the language list names', () => {
    expect(TAGS).toEqual(HUB_LANGUAGES.map((l) => l.tag).filter((t) => t !== HUB_SOURCE_LANGUAGE).sort());
  });

  it('every English strings file has its translation in every language, and no translation is without its English file', () => {
    const bad: string[] = [];
    for (const tag of TAGS) {
      const have = new Set(tableFiles(SRC, tag).map((f) => englishOf(f, tag)));
      for (const f of ENGLISH) if (!have.has(f)) bad.push(`${tag}: ${f} has no strings.${tag}.json beside it`);
      for (const f of have) if (!ENGLISH.includes(f)) bad.push(`${tag}: a translation of ${f}, which does not exist`);
    }
    expect(bad).toEqual([]);
  });

  it('every table of words is a strings.en.json file, whatever it holds: no other name is translated', () => {
    const all = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).map((f) => f.split(sep).join('/'));
    // A file named as English that the build would not wrap (it would stay English in every language).
    expect(all.filter((f) => /\.en\.json$/.test(f) && !f.endsWith('strings.en.json'))).toEqual([]);
    // A table handed to makeT or useStrings comes from a strings.en.json file, in every module of the app.
    const bad: string[] = [];
    for (const f of all) {
      if (!/\.tsx?$/.test(f) || /\.(test|spec|d)\.tsx?$/.test(f) || f.startsWith('term/')) continue;
      const text = readFileSync(join(SRC, f), 'utf8');
      for (const m of text.matchAll(/^import\s+(\w+)\s+from\s+'([^']+\.json)';?$/gm)) {
        const [, name, from] = m as unknown as [string, string, string];
        if (from.endsWith('strings.en.json')) continue;
        if (new RegExp(`\\b(?:makeT|useStrings)\\(\\s*${name}\\b`).test(text)) bad.push(`${f}: ${from} is used as a table of words`);
      }
    }
    expect(bad).toEqual([]);
    // The check sees one: the shape the Market's facts table had.
    expect(/\b(?:makeT|useStrings)\(\s*words\b/.test("import words from './listing-facts.en.json';\nconst t = makeT(words);")).toBe(true);
  });

  it('every key is a key of the English file (plural keys in the language’s own forms), with its placeholders, as plain text', () => {
    const bad: string[] = [];
    for (const { file, its, en, tag } of tables()) for (const p of tableProblems(en, its, tag)) bad.push(`${file}: ${p}`);
    expect(bad, 'fix the translation, or run `bun hub/scripts/lang-status.ts --prune` for keys the English no longer has').toEqual([]);
  });

  it('a word put in place of another keeps the space after it: “AI” in any language, “guia” in Portuguese', () => {
    const glued = /(?<!\p{L})(?:AI(?=\p{Ll})|guia(?=["“\p{Lu}]))/u;
    const bad: string[] = [];
    for (const { file, its } of tables()) for (const [key, text] of Object.entries(its)) if (typeof text === 'string' && glued.test(text)) bad.push(`${file}: ${key}: ${text}`);
    expect(bad, 'a space is missing after the word').toEqual([]);
    // It sees one, and leaves other names alone.
    for (const text of ['L’AIlavora una volta al giorno', 'altere na guiaDNS', 'na guia"Link e chaves"']) expect(glued.test(text)).toBe(true);
    for (const text of ['OpenAI e l’AI lavorano', 'altere na guia DNS', 'Abrir em nova guia']) expect(glued.test(text)).toBe(false);
  });

  it('every text is there in every language, each plural in that language’s own forms', () => {
    const lacks = new Map<string, string[]>();
    const waiting = new Set<string>();
    for (const { file, its, en, tag } of tables()) {
      const enFile = englishOf(file, tag);
      if (!translated(enFile)) continue;
      for (const key of missingKeys(en, its, tag)) {
        const name = `${enFile} ${key}`;
        if (name in NOT_OPEN_YET) waiting.add(name);
        else lacks.set(name, [...(lacks.get(name) ?? []), tag]);
      }
    }
    expect([...lacks].map(([name, tags]) => `${name}: missing in ${tags.join(', ')}`), 'a person reads these in English in the middle of their own language: add them to strings.<tag>.json, in the words the page already uses').toEqual([]);
    expect(Object.keys(NOT_OPEN_YET).filter((name) => !waiting.has(name)), 'translated or gone by now: take it off NOT_OPEN_YET').toEqual([]);
  });

  it('the check for a missing text sees one, and a plural form a language needs beyond the English two', () => {
    const en = { title: 'Files', files_one: '{{count}} file', files_other: '{{count}} files' };
    expect(missingKeys(en, { title: 'Dateien', files_one: '{{count}} Datei', files_other: '{{count}} Dateien' }, 'de')).toEqual([]);
    expect(missingKeys(en, { files_one: '{{count}} Datei', files_other: '{{count}} Dateien' }, 'de')).toEqual(['title']);
    expect(missingKeys(en, { title: 'ファイル', files_other: '{{count}}件' }, 'ja')).toEqual([]);
    expect(missingKeys(en, { title: 'Fichiers', files_one: '{{count}} fichier', files_other: '{{count}} fichiers' }, 'fr')).toEqual(['files_many']);
  });

  it('the chunk a page loads holds every translated file but the terminal’s and the gallery’s, keyed by the English path', () => {
    const fr = languageTables(SRC, 'fr');
    expect(Object.keys(fr).sort()).toEqual(ENGLISH.filter(translated));
    expect(Object.keys(fr).some((f) => f.startsWith('term/') || f.startsWith('kit/gallery/'))).toBe(false);
    expect(fr['kit/pickers/LanguageMenu.strings.en.json']).toEqual(json('kit/pickers/LanguageMenu.strings.fr.json'));
  });
});

// A translation says what its English says. Spelling cannot prove meaning, so these are the parts spelling can hold:
// words that would call the product unfinished, and addresses, where the English has neither.
const UNFINISHED: Readonly<Record<string, RegExp>> = {
  ar: /(?<![ء-ي])(?:بيتا|وصول مبكر|الوصول المبكر)(?![ء-ي])/,
  de: /\bBeta\b|Vorabzugang|Frühzugang|Early Access/i,
  es: /\bbeta\b|acceso anticipado/i,
  fr: /\bb[êe]ta\b|accès anticipé/i,
  id: /\bbeta\b|akses awal/i,
  it: /\bbeta\b|accesso anticipato/i,
  ja: /ベータ|早期アクセス|アーリーアクセス/,
  ko: /베타|얼리 액세스|조기 액세스|사전 체험/,
  'pt-BR': /\bbeta\b|acesso antecipado/i,
  tr: /\bbeta\b|erken erişim/i,
  'zh-Hans': /测试版|内测|公测|抢先体验|抢先体验版|\bbeta\b/i,
};
// "Preview" is an ordinary word for a file or a link; said of the product it is the same claim as "beta".
const PREVIEW: Readonly<Record<string, RegExp>> = {
  ar: /معاينة|نسخة تجريبية/,
  de: /Vorschau|Vorabversion|Testversion/i,
  es: /vista previa|versión preliminar|versión de prueba/i,
  fr: /avant-première|préversion|version d['’]essai/i,
  id: /pratinjau|versi uji/i,
  it: /anteprima|versione di prova/i,
  ja: /プレビュー|試用版|体験版/,
  ko: /미리보기|미리 보기|프리뷰|체험판/,
  'pt-BR': /pr[ée]via|versão de teste/i,
  tr: /önizleme|ön sürüm|deneme sürümü/i,
  'zh-Hans': /预览|试用版|体验版/,
};
const EN_UNFINISHED = /\bbeta\b|early access/i;
const EN_PREVIEW = /\bpreview|\bdemo\b|\bsample\b|\btrial\b/i;
const PRODUCT = /\bHoody\b|\bHub\b/;
const HOST = /\b(?:[a-z0-9-]+\.)+(?:com|net|org|io|dev|app|ai|sh|cloud|network|xyz|co)\b/gi;

describe('the check itself refuses what it should (scripts/lang-check.ts)', () => {
  const problems = (en: Table, its: Table, tag: string): string[] => tableProblems(en, its, tag);
  const files = { files_one: '{{count}} file', files_other: '{{count}} files' };
  const once = { ran_one: 'ran once', ran_other: 'ran {{count}} times' };

  it('placeholders: none missing, none added, none written twice', () => {
    expect(problems({ a: '{{n}} files in {{dir}}' }, { a: '{{n}} Dateien in {{dir}}' }, 'de')).toEqual([]);
    expect(problems({ a: '{{n}} files' }, { a: 'Dateien' }, 'de')).toHaveLength(1);
    expect(problems({ a: '{{n}} files' }, { a: '{{n}} {{n}} Dateien' }, 'de')).toHaveLength(1);
    expect(problems({ a: 'files' }, { a: '{{n}} Dateien' }, 'de')).toHaveLength(1);
    expect(problems(files, { files_one: '{{count}} {{count}} Datei', files_other: '{{count}} Dateien' }, 'de')).toHaveLength(1);
  });

  it('the one exception: Arabic zero, one and two forms may leave {{count}} out, the word says the number', () => {
    const ar = { files_zero: 'لا ملفات', files_one: 'ملف واحد', files_two: 'ملفان', files_few: '{{count}} ملفات', files_many: '{{count}} ملفًا', files_other: '{{count}} ملف' };
    expect(problems(files, ar, 'ar')).toEqual([]);
    for (const form of ['zero', 'one', 'two'] as const) expect(slotsVerdict(files, `files_${form}`, ar[`files_${form}`], 'ar')).toEqual({ ok: true, exception: 'count-in-the-word' });
    expect(slotsVerdict(files, 'files_few', ar.files_few, 'ar')).toEqual({ ok: true, exception: null });
    // A pair written as `key` + `key_one` is a family too.
    expect(problems({ rows: '{{count}} rows', rows_one: '{{count}} row' }, { rows_one: 'صف واحد' }, 'ar')).toEqual([]);
    // English "ran once" has no {{count}}: saying it in a word is plain parity, in any language.
    expect(problems(once, { ran_one: 'lief einmal', ran_other: 'lief {{count}}-mal' }, 'de')).toEqual([]);
    expect(slotsVerdict(once, 'ran_one', 'lief einmal', 'de')).toEqual({ ok: true, exception: null });
  });

  it('everything else is refused: no other language, form or slot leaves {{count}} out, and no slot is ever added', () => {
    // Another language's `_one` keeps {{count}} where the English has it.
    expect(slotsVerdict(files, 'files_one', 'eine Datei', 'de')).toMatchObject({ ok: false });
    expect(problems(files, { files_one: 'eine Datei', files_other: '{{count}} Dateien' }, 'de')).toHaveLength(1);
    // A slot the English form lacks is never added, even when the family's general form has it.
    expect(slotsVerdict(once, 'ran_one', '{{count}} exécution', 'fr')).toMatchObject({ ok: false });
    expect(problems(once, { ran_one: '{{count}} exécution', ran_many: '{{count}} d’exécutions', ran_other: '{{count}} exécutions' }, 'fr')).toHaveLength(1);
    expect(slotsVerdict(once, 'ran_one', 'مرة {{count}}', 'ar')).toMatchObject({ ok: false });
    expect(problems(once, { ran_one: 'lief einmal', ran_other: 'lief oft' }, 'de')).toHaveLength(1);
    expect(problems(once, { ran_other: '何度も実行' }, 'ja')).toHaveLength(1);
    const ar = { files_zero: 'لا ملفات', files_one: 'ملف واحد', files_two: 'ملفان', files_few: '{{count}} ملفات', files_many: '{{count}} ملفًا', files_other: '{{count}} ملف' };
    expect(problems(files, { ...ar, files_few: 'ملفات' }, 'ar')).toHaveLength(1);
    expect(problems(files, { ...ar, files_many: 'ملفًا' }, 'ar')).toHaveLength(1);
    expect(problems(files, { ...ar, files_other: 'ملف' }, 'ar')).toHaveLength(1);
    // A form that covers several numbers (Polish `few`: 2, 3, 4, 22, …) counts.
    expect(problems(files, { files_one: '{{count}} plik', files_few: 'pliki', files_many: '{{count}} plików', files_other: '{{count}} pliku' }, 'pl')).toHaveLength(1);
    expect(problems(once, { ran_one: 'lief {{n}}-mal', ran_other: 'lief {{count}}-mal' }, 'de')).toHaveLength(1);
    expect(problems(once, { ran_one: '{{count}} von {{count}}', ran_other: 'lief {{count}}-mal' }, 'de')).toHaveLength(1);
    // Only {{count}} may be left out, only by those Arabic forms, and only in a plural family.
    const named = { in_one: '{{count}} file in {{dir}}', in_other: '{{count}} files in {{dir}}' };
    expect(problems(named, { in_one: 'ملف واحد في {{dir}}', in_other: '{{count}} ملف في {{dir}}' }, 'ar').filter((p) => p.includes('placeholders'))).toEqual([]);
    expect(problems(named, { in_one: 'ملف واحد', in_other: '{{count}} ملف في {{dir}}' }, 'ar').filter((p) => p.includes('placeholders'))).toHaveLength(1);
    expect(problems(named, { in_one: 'eine Datei in {{dir}}', in_other: '{{count}} Dateien in {{dir}}' }, 'de')).toHaveLength(1);
    expect(problems({ a: 'ran once', b: 'ran {{count}} times' }, { a: '{{count}} mal', b: '{{count}} mal' }, 'de')).toHaveLength(1);
    expect(problems({ a: '{{count}} files' }, { a: 'Dateien' }, 'de')).toHaveLength(1);
    expect(problems({ a_one: '{{count}} file' }, { a_one: 'ملف واحد' }, 'ar').filter((p) => p.includes('placeholders'))).toHaveLength(1);
  });

  it('angle-bracket text: a literal stays as written, a hint may be translated, markup is never added', () => {
    const hint = { k: 'Use <your key> here' };
    expect(problems(hint, { k: 'Nutze <deinen Schlüssel> hier' }, 'de')).toEqual([]);
    expect(problems(hint, { k: '<キー>を入力' }, 'ja')).toEqual([]);
    expect(problems(hint, { k: 'Nutze <em> hier' }, 'de')).toHaveLength(1);
    expect(problems(hint, { k: 'Nutze <a href=x> hier' }, 'de')).toHaveLength(1);
    expect(problems(hint, { k: 'Nutze </b> hier' }, 'de')).toHaveLength(1);
    expect(problems(hint, { k: 'Nutze hier' }, 'de')).toHaveLength(1);
    expect(problems({ k: 'Open ?ch=<state>' }, { k: 'Öffne ?ch=<state>' }, 'de')).toEqual([]);
    expect(problems({ k: 'Open ?ch=<state>' }, { k: 'Öffne ?ch=<Zustand>' }, 'de')).toHaveLength(1);
  });

  it('a web address is the same address, whole', () => {
    const en = { k: 'See https://hoody.com/docs.' };
    expect(problems(en, { k: 'Siehe https://hoody.com/docs.' }, 'de')).toEqual([]);
    expect(problems(en, { k: '参见https://hoody.com/docs。' }, 'zh-Hans')).toEqual([]);
    expect(problems(en, { k: 'Siehe https://hoody.com/docs/other.' }, 'de')).toHaveLength(1);
    expect(problems(en, { k: 'Siehe https://hoody.com.example.net/docs.' }, 'de')).toHaveLength(1);
    expect(problems(en, { k: 'Siehe die Dokumentation.' }, 'de')).toHaveLength(1);
    expect(problems({ k: 'Use an https:// address.' }, { k: 'Nutze eine https://-Adresse.' }, 'de')).toEqual([]);
    // The scheme is read in any case.
    expect(problems({ k: 'See HTTPS://example.test/docs.' }, { k: 'Siehe HTTPS://example.test/docs.' }, 'de')).toEqual([]);
    expect(problems({ k: 'See HTTPS://example.test/docs.' }, { k: 'Siehe HTTPS://example.test/other.' }, 'de')).toHaveLength(1);
  });
});

describe('what a translation may not add', () => {
  it('no word that calls the product unfinished where the English has none', () => {
    const bad: string[] = [];
    for (const { file, its, en, tag } of tables()) {
      for (const [key, value] of Object.entries(its)) {
        if (typeof value !== 'string') continue;
        const source = englishText(en, key) ?? '';
        if (UNFINISHED[tag]?.test(value) && !EN_UNFINISHED.test(source)) bad.push(`${file}: ${key}`);
        else if (PREVIEW[tag]?.test(value) && PRODUCT.test(value) && !EN_PREVIEW.test(source)) bad.push(`${file}: ${key} (preview, said of the product)`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('every language has its word list (a new language adds one)', () => {
    expect(Object.keys(UNFINISHED).sort()).toEqual(TAGS);
    expect(Object.keys(PREVIEW).sort()).toEqual(TAGS);
  });

  it('no host name or address the English of the same key does not have', () => {
    const bad: string[] = [];
    for (const { file, its, en } of tables()) {
      for (const [key, value] of Object.entries(its)) {
        if (typeof value !== 'string') continue;
        const source = (englishText(en, key) ?? '').toLowerCase();
        for (const host of value.match(HOST) ?? []) if (!source.includes(host.toLowerCase())) bad.push(`${file}: ${key} names ${host}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('the name of a real folder on the computer stays as it is: translated, nobody finds the folder', () => {
    // Written with its capital inside a sentence it is the folder's name; "Shared folder" as a label is ordinary words.
    const FOLDER = /(?<=[a-z] )Shared(?= folder\b)/;
    const named = new Set<string>();
    const bad: string[] = [];
    for (const { file, its, en, tag } of tables()) {
      for (const [key, value] of Object.entries(its)) {
        if (typeof value !== 'string' || !FOLDER.test(englishText(en, key) ?? '')) continue;
        named.add(`${englishOf(file, tag)} ${key}`);
        if (!value.includes('Shared')) bad.push(`${file}: ${key} translates the folder name Shared`);
      }
    }
    // The check sees one: the question before an app shares that folder.
    expect([...named]).toContain('pages/apps/strings.en.json share.body');
    expect(bad).toEqual([]);
  });
});

// Wording a person has read for its meaning, by the sha256 of the English and of each translation. A change to
// either fails here until the new wording has been read again and its line replaced.
const sha = (text: unknown): string => createHash('sha256').update(String(text)).digest('hex').slice(0, 16);
const READ: Readonly<Record<string, { file: string; key: string; means: string; en: string; its: Readonly<Record<string, string>> }>> = {
  softLaunch: {
    file: 'shell/strings.en.json',
    key: 'softLaunch.text',
    means: 'a public launch, done quietly ("public soft launch"): never a test phase, a trial or limited access',
    en: '524e63f507a55288',
    its: {
      ar: '0740625e356a975f',
      de: '419656bf94939fdb',
      es: '2d16c8f6d7eda208',
      fr: 'c55a19fbde89b41f',
      id: '3c2f7fd258c1bc5e',
      it: 'afedfcf71f6ab3cb',
      ja: 'd7557e7c8e4b2905',
      ko: 'd57664eca89e99fe',
      'pt-BR': 'ad03a82813c218bd',
      tr: '2f917f370fc3d24f',
      'zh-Hans': 'edeb192ff7c3f6d1',
    },
  },
};

describe('wording that was read for its meaning', () => {
  it.each(Object.entries(READ))('%s is the wording that was read', (_name, row) => {
    const now = { en: sha(json(row.file)[row.key]), its: Object.fromEntries(TAGS.map((tag) => [tag, sha(json(row.file.replace('strings.en.json', `strings.${tag}.json`))[row.key])])) };
    expect(now, `${row.file} ${row.key} must mean: ${row.means}. Read the new wording in every language, then replace the hashes`).toEqual({ en: row.en, its: row.its });
  });

  it('the soft-launch line keeps its link slot in every language', () => {
    for (const tag of TAGS) expect(String(json(`shell/strings.${tag}.json`)['softLaunch.text'])).toContain('{{support}}');
  });
});
