// Cores, in words, by the hardware they are on. Shared hardware (Free, Plus, Pro: a slice of a
// machine shared with others, a computer on one) counts virtual CPUs and says "vCPU" in every language; Bare metal is a whole machine
// whose cores are its own physical ones, and never says vCPU. Every English string that counts cores is filed here as
// one or the other (or as neither, with the reason), so a new one cannot slip in as plain "cores" on shared hardware.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '..', '..');
const ENGLISH = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .map((f) => f.split(sep).join('/'))
  .filter((f) => f.endsWith('strings.en.json'))
  .sort();
const LANGS = ['ar', 'de', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'pt-BR', 'tr', 'zh-Hans'] as const;
const read = (file: string): Record<string, string> => JSON.parse(readFileSync(join(SRC, file), 'utf8')) as Record<string, string>;
/** Texts without a file in this language yet are shown in English, which is checked as 'en'. */
const translation = (file: string, tag: string): Record<string, string> => {
  const own = file.replace(/strings\.en\.json$/, `strings.${tag}.json`);
  return existsSync(join(SRC, own)) ? read(own) : {};
};

/** Each key a key name or a plural family (`name_`: every form the file has). */
const SHARED: Readonly<Record<string, readonly string[]>> = {
  'pages/billing/strings.en.json': ['buy.resCpu', 'plans.hint.cores', 'plans.computersTip_', 'plans.more.free.shared', 'plans.cmp.vcpu'],
  // Plus and Pro on the Servers page, in its question for the side chat, and in the "Get a server" window.
  'pages/billing/lineup/strings.en.json': ['vcpu', 'line.vcpu', 'tip.computers'],
  'pages/billing/getserver/strings.en.json': ['read.cores', 'read.computers.tip'],
  'pages/billing/parts/included/strings.en.json': ['vcpu'],
  'pages/billing/parts/have/card.strings.en.json': ['vcpu'],
  'kit/pick/strings.en.json': ['vcpu'],
  'pages/computers/strings.en.json': ['card.vcpu', 'size.vcpu', 'server.specsVcpu'],
  // Onboarding's paid plans (Skip the queue): the shared plans' cores row, as Billing's.
  'pages/onboarding/strings.en.json': ['plans.cores'],
  'kit/gallery/kit3.strings.en.json': ['plan.cores'],
  'kit/gallery/table.strings.en.json': ['size_', 'col.sizeTip'],
};
const DEDICATED: Readonly<Record<string, readonly string[]>> = {
  // The Bare metal band and Compare's Bare metal column.
  'pages/billing/strings.en.json': ['plans.bareCores', 'plans.cmp.bareCores_', 'plans.cmp.bareCoresRange', 'bare.ownBody'],
  // The bare-metal market (list, filters, inspector) and its listing facts at checkout.
  'pages/billing/servers/strings.en.json': ['filter.cores', 'cores.n', 'col.coresThreads', 'stat.coresThreads', 'stat.cores', 'res.specs', 'f.range.cores', 'tip.cpu', 'tip.cpu.cores', 'show.powerLine', 'show.coreHint'],
  // The machines for rent: their list and filters, the Bare metal card, the window's machine and the order's line.
  'pages/billing/lineup/strings.en.json': ['cores_', 'line.cores_', 'line.cores.tip', 'tip.bare', 'better.power.text', 'order.cores', 'table.cores', 'filter.cores', 'filter.nCores'],
  'pages/billing/getserver/strings.en.json': ['machine.chosen', 'machine.line', 'read.ownCores', 'read.ownCores.tip', 'sort.cores'],
  'pages/billing/order/strings.en.json': ['line.machine'],
  // A server's card says "cores" only for a whole machine.
  'pages/billing/parts/have/card.strings.en.json': ['cores_'],
  'kit/pick/strings.en.json': ['dedicated_'],
  // A machine's processor without its threads: only machines for rent come with these facts.
  'kit/purchase/hardware.strings.en.json': ['processor.cores_'],
  // The example in the Bare metal request drawer describes a whole machine.
  'pages/support/strings.en.json': ['server.example'],
  'core/listing-facts.strings.en.json': ['fact.cores', 'value.coresThreads', 'server.dedicatedCores_'],
  // A computer or server on a whole machine (the shared ones use the vCPU keys above).
  'pages/computers/strings.en.json': ['card.dedicated_', 'size.dedicated_', 'server.specsDedicated_'],
  // The first screen's Bare metal offer: a whole machine's cores row.
  'pages/onboarding/strings.en.json': ['offer.cores'],
  // The CPU model line: only a whole machine's facts carry its threads.
  'pages/computers/parts/ServerDetail.strings.en.json': ['sd.threads'],
  'kit/gallery/kit3.strings.en.json': ['plan.rowCores'],
};
/** A server whose kind the row does not say: the plain "cores", never vCPU, never dedicated. */
const PLAIN: Readonly<Record<string, readonly string[]>> = {
  'core/listing-facts.strings.en.json': ['server.cores_'],
  'pages/computers/strings.en.json': ['card.cores_', 'size.cores_', 'srv.cpu_', 'server.specs_', 'ov.fig.cores_'],
  'kit/pick/strings.en.json': ['cores_'],
  'shell/bar/strings.en.json': ['computer.cores_'],
};
/** Counts no hardware's cores, or is true of either kind. */
const NEITHER: Readonly<Record<string, readonly string[]>> = {
  'pages/billing/strings.en.json': ['plans.cmp.cores'], // Compare's cores row: its cells say vCPU or dedicated
  'pages/billing/parts/included/strings.en.json': ['cores', 'cores.tip'], // the open comparison's row and its explanation of both
  'core/listing-facts.strings.en.json': ['fact.score.geekbench_multi', 'fact.score.geekbench_single'], // benchmark names
  'pages/ai/agents/strings.en.json': ['group.core'], // "Core" agents, not a processor
  'pages/computers/strings.en.json': ['create.serverHelp', 'create.dedicatedHelp'], // any server, shared or a whole machine
  'pages/vms/strings.en.json': ['list.spec.cores_'], // VM vCPU/core count on a bare-metal host
  'pages/programs/sandbox/strings.en.json': ['sb.ed.maxCpu.d'], // a program's CPU-time limit inside its computer
  'pages/board/parts/processes.strings.en.json': ['cpu'], // how much of one core a running program uses, on any server
};

const keysOf = (table: Record<string, string>, spec: readonly string[]) => spec.flatMap((k) => (k.endsWith('_') ? Object.keys(table).filter((x) => x.startsWith(k)) : [k]));
const filed = (book: Readonly<Record<string, readonly string[]>>, file: string, key: string) => keysOf(read(file), book[file] ?? []).includes(key);

describe('cores in words: vCPU on shared hardware, physical cores on bare metal', () => {
  it('every English string that counts cores is filed as shared, dedicated or neither', () => {
    const loose: string[] = [];
    for (const file of ENGLISH)
      for (const [key, text] of Object.entries(read(file)))
        if (/\bcores?\b/i.test(text) && ![SHARED, DEDICATED, PLAIN, NEITHER].some((b) => filed(b, file, key))) loose.push(`${file} ${key}: ${text}`);
    expect(loose).toEqual([]);
  });

  it('every filed key exists (a renamed key is filed again, never dropped)', () => {
    const gone: string[] = [];
    for (const book of [SHARED, DEDICATED, PLAIN, NEITHER])
      for (const [file, spec] of Object.entries(book)) {
        // A page's part that this copy of the Hub does not have yet.
        if (!existsSync(join(SRC, file))) continue;
        const table = read(file);
        for (const k of spec) if (k.endsWith('_') ? !Object.keys(table).some((x) => x.startsWith(k)) : !(k in table)) gone.push(`${file} ${k}`);
      }
    expect(gone).toEqual([]);
  });

  it('shared hardware says vCPU in English and in every language', () => {
    const bad: string[] = [];
    for (const [file, spec] of Object.entries(SHARED))
      for (const tag of ['en', ...LANGS]) {
        const table = tag === 'en' ? read(file) : translation(file, tag);
        for (const key of keysOf(table, spec)) {
          // A zero form without a count names no cores at all (Arabic "this server holds no computer").
          if (key.endsWith('_zero') && !String(table[key]).includes('{{count}}')) continue;
          // A key not translated yet shows the English text, which says vCPU (checked above as 'en').
          if (tag !== 'en' && table[key] === undefined) continue;
          if (!String(table[key]).includes('vCPU')) bad.push(`${tag} ${file} ${key}: ${table[key]}`);
        }
      }
    expect(bad).toEqual([]);
    expect(read('pages/billing/strings.en.json')['buy.resCpu']).toBe('vCPU cores');
  });

  it('bare metal never says vCPU, in any language', () => {
    const bad: string[] = [];
    for (const [file, spec] of Object.entries(DEDICATED))
      for (const tag of ['en', ...LANGS]) {
        const table = tag === 'en' ? read(file) : translation(file, tag);
        for (const key of keysOf(table, spec)) if (/vCPU/i.test(String(table[key]))) bad.push(`${tag} ${file} ${key}: ${table[key]}`);
      }
    expect(bad).toEqual([]);
    expect(read('pages/billing/strings.en.json')['plans.bareCores']).toBe('Dedicated cores');
  });

  it('Compare\'s cores row label names neither kind, in any language (its cells say vCPU or dedicated)', () => {
    for (const tag of ['en', ...LANGS]) {
      const t = tag === 'en' ? read('pages/billing/strings.en.json') : translation('pages/billing/strings.en.json', tag);
      expect(t['plans.cmp.cores'], tag).toBeTruthy();
      expect(t['plans.cmp.cores'], tag).not.toMatch(/vCPU/);
      expect(t['plans.cmp.cores'], tag).not.toBe(t['plans.bareCores']);
      expect(t['plans.cmp.cores'], tag).not.toBe(t['buy.resCpu']);
    }
  });

  it('a whole machine\'s cores on a computer surface say dedicated; a kind not known says neither', () => {
    const en = read('pages/computers/strings.en.json');
    const dedicated = keysOf(en, DEDICATED['pages/computers/strings.en.json'] ?? []);
    const plain = keysOf(en, PLAIN['pages/computers/strings.en.json'] ?? []);
    expect(dedicated.length).toBeGreaterThan(0);
    expect(dedicated.filter((k) => !/dedicated/.test(String(en[k])))).toEqual([]);
    expect(plain.filter((k) => /dedicated|vCPU/.test(String(en[k])))).toEqual([]);
    for (const tag of LANGS) {
      const t = translation('pages/computers/strings.en.json', tag);
      for (const book of [DEDICATED, PLAIN])
        for (const k of keysOf(t, book['pages/computers/strings.en.json'] ?? [])) expect(String(t[k]), `${tag} ${k}`).not.toMatch(/vCPU/);
      // Each language words the dedicated family apart from the plain one ("8 Kerne" is no "8 dedizierte Kerne").
      for (const [d, p] of [['size.dedicated_other', 'size.cores_other'], ['server.specsDedicated_other', 'server.specs_other']] as const)
        expect(t[d], `${tag} ${d}`).not.toBe(t[p]);
    }
  });

  it('a string whose English says vCPU says it in every translation', () => {
    const bad: string[] = [];
    for (const file of ENGLISH)
      for (const [key, text] of Object.entries(read(file))) {
        if (!String(text).includes('vCPU')) continue;
        for (const tag of LANGS) {
          const t = translation(file, tag);
          // Plural families differ by language: a form the language has must carry the word.
          const forms = /_(zero|one|two|few|many|other)$/.test(key) ? Object.keys(t).filter((k) => k.startsWith(key.replace(/_(zero|one|two|few|many|other)$/, '_'))) : [key];
          for (const k of forms) {
            if (k.endsWith('_zero') && !String(t[k]).includes('{{count}}')) continue;
            if (k in t && !String(t[k]).includes('vCPU')) bad.push(`${tag} ${file} ${k}: ${t[k]}`);
          }
        }
      }
    expect(bad).toEqual([]);
  });
});
