// @vitest-environment node
import { describe, expect, it } from 'vitest';
import raw from './catalogue.gen.json';
import { isShown, parseCatalogue, type ReadyBot } from './catalogue';
import sample from './sample/catalogue.json';
import { filled, loadTemplate, parseTexts } from './texts';
import { wayOf } from './words';

type Entry = Record<string, unknown>;
/** `real` stands for any catalogue of that form: the sample's, which stays as it is. `raw` is the one people see. */
const real = sample as unknown as { schema: number; permissions: Record<string, string>; no_lock: string; templates: Entry[] };
const guard = real.templates.find((e) => e.slug === 'site-guard')!;
const read = (change: Entry, top: Entry = {}): readonly ReadyBot[] => parseCatalogue({ ...real, ...top, templates: [{ ...guard, ...change }] });
const without = (field: string): readonly ReadyBot[] => {
  const rest = { ...guard };
  delete rest[field];
  return parseCatalogue({ ...real, templates: [rest, real.templates[0]] });
};

describe('the reader of the ready-made Bots', () => {
  it('reads every real entry', () => {
    expect(parseCatalogue(raw).map((b) => b.id)).toEqual((raw as unknown as { templates: Entry[] }).templates.map((e) => e.id));
    const bots = parseCatalogue(sample);
    expect(bots.map((b) => b.id)).toEqual(real.templates.map((e) => e.id));
    expect(bots.find((b) => b.slug === 'site-guard')).toMatchObject({ publisher: 'hoody', kind: 'keeping_watch', messagesPerDay: 4, computers: 1, aiWhenQuiet: 'none', autoApprove: true, measured: null });
  });

  it.each(['title', 'line', 'kind', 'ask', 'needs', 'permissions', 'timers', 'limits', 'told_not_to', 'auto_approve', 'role', 'example', 'model', 'measured'])('leaves out an entry without %s and keeps the next one', (field) => {
    expect(without(field).map((b) => b.id)).toEqual([real.templates[0]!.id]);
  });

  it.each<[string, Entry]>([
    ['a number for the title', { title: 7 }],
    ['a word for a list', { tags: 'uptime' }],
    ['a word for yes or no', { any_file_type: 'no' }],
    ['no computers', { needs: { computers: 0, programs: [], sign_ins: [] } }],
    ['a timer without minutes', { timers: [{ name: 'watch' }] }],
    ['a question of an unknown type', { ask: [{ id: 'a', text: 'A?', type: 'photo', required: true }] }],
    ['the same question twice', { ask: [{ id: 'a', text: 'A?', type: 'text', required: true }, { id: 'a', text: 'B?', type: 'text', required: true }] }],
    ['half a measurement', { measured: { date: '2027-01-02' } }],
    ['an id without a publisher', { id: 'site-guard' }],
  ])('leaves out an entry with %s', (_what, change) => {
    expect(read(change)).toEqual([]);
  });

  it('passes over a field it does not know', () => {
    expect(read({ translations: { de: {} }, source: 'x' })).toHaveLength(1);
  });

  it('has words of its own for every permission of the catalogue, and says when the AI runs although nothing is new', () => {
    for (const bot of parseCatalogue(raw)) expect(bot.permissions.filter((p) => p.known === null).map((p) => p.id), bot.slug).toEqual([]);
    const quiet = (words: string) => read({ ai_when_quiet: words })[0]?.aiWhenQuiet;
    expect(['none', 'never', 'once a day', 'once a week', 'once a week, to write the draft'].map(quiet)).toEqual(['none', 'none', 'once_a_day', 'once_a_week', 'once_a_week']);
    expect(['twice a day', 'constructor'].map(quiet)).toEqual(['other', 'other']);
  });

  it('gives an unknown kind as Other', () => {
    expect(read({ kind: 'gardening' })[0]?.kind).toBe('other');
  });

  it('shows an unknown permission in the words of the catalogue, and leaves out an entry whose permission has none', () => {
    const permissions = { ...real.permissions, opens_your_garage: 'opens your garage' };
    expect(read({ permissions: ['opens_your_garage'] }, { permissions })[0]?.permissions).toEqual([{ id: 'opens_your_garage', known: null, sentence: 'opens your garage' }]);
    expect(read({ permissions: ['opens_your_garage'] })).toEqual([]);
    expect(read({ permissions: ['toString'] })).toEqual([]);
  });

  it('keeps the first of two entries with one id', () => {
    expect(parseCatalogue({ ...real, templates: [guard, { ...guard, title: 'Second' }] }).map((b) => b.title)).toEqual(['Site Guard']);
  });

  it('gives nothing for another schema or for no catalogue', () => {
    expect(parseCatalogue({ ...real, schema: 2 })).toEqual([]);
    expect(parseCatalogue(null)).toEqual([]);
    expect(parseCatalogue([])).toEqual([]);
  });
});

describe('which entries are shown', () => {
  const measured = { version: guard.version, date: '2027-01-02', cost_class: 'low', first_result_seconds: 40, passed: true };
  it.each<[string, unknown]>([['an older version', '0.0.9'], ['no version', undefined]])('a result of %s does not count: the Bot is not tested, and not on live', (_what, version) => {
    const bot = read({ measured: { ...measured, version } })[0]!;
    expect(bot.measured).toBeNull();
    expect(isShown(bot, false)).toBe(false);
  });
  it('shows on live only what was measured and passed', () => {
    expect(isShown(read({})[0]!, false)).toBe(false);
    expect(isShown(read({ measured })[0]!, false)).toBe(true);
    expect(isShown(read({ measured: { ...measured, passed: false } })[0]!, false)).toBe(false);
  });
  it('takes a test that passed although nobody measured what a day costs', () => {
    const bot = read({ measured: { ...measured, cost_class: null } })[0]!;
    expect(bot.measured).toEqual({ date: '2027-01-02', costClass: null, passed: true });
    expect(isShown(bot, false)).toBe(true);
  });
  it('takes a form nobody filled in as not measured', () => {
    expect(read({ measured: { date: null, cost_class: null, first_result_seconds: null, passed: null } })[0]?.measured).toBeNull();
  });
  it('shows in sample data also what nobody measured', () => {
    expect(isShown(read({})[0]!, true)).toBe(true);
  });
  it('never shows the Bot of another publisher kind', () => {
    const other = read({ author: { name: 'Somebody', kind: 'other' }, measured })[0]!;
    expect([isShown(other, true), isShown(other, false)]).toEqual([false, false]);
  });
});

describe('the long texts', () => {
  it('has every text and every file of every entry', async () => {
    for (const bot of parseCatalogue(raw)) {
      const { files } = await loadTemplate(bot.id);
      expect(Object.keys(files), bot.id).toContain('PLAYBOOK.md');
      expect(Object.values(files).every((text) => text.trim() !== ''), bot.id).toBe(true);
    }
    await expect(loadTemplate('hoody/nobody')).rejects.toThrow('made/nobody.json is not there.');
  });
  // `quiet.none` is what such a Bot's card says, `cost.quiet.none` its page: with a weekly line it uses AI every week too.
  it('has a weekly line in the playbook of exactly the Bots that say so, and says it in every language', async () => {
    for (const bot of parseCatalogue(raw)) {
      const { files } = await loadTemplate(bot.id);
      const weekly = /"weekly":\s*\{/.test(files['PLAYBOOK.md'] ?? '');
      expect(bot.aiWhenQuiet === 'none' && wayOf(bot) !== 'asked', bot.id).toBe(weekly);
    }
    const week: Readonly<Record<string, string>> = {
      ar: 'في الأسبوع', de: 'pro Woche', en: 'a week', es: 'a la semana', fr: 'par semaine', id: 'seminggu sekali', it: 'alla settimana', ja: '週', ko: '일주일에 한 번', 'pt-BR': 'por semana', tr: 'haftada bir', 'zh-Hans': '每周',
    };
    const tables = import.meta.glob<Readonly<Record<string, string>>>('./Ready.strings.*.json', { eager: true, import: 'default' });
    const saying = Object.entries(tables).filter(([, words]) => ['quiet.none', 'cost.quiet.none'].every((key) => Object.values(week).some((said) => words[key]?.includes(said))));
    expect(saying.map(([file]) => file).sort()).toEqual(Object.keys(week).map((l) => `./Ready.strings.${l}.json`).sort());
  });
  it('gives nothing when a shared text is missing or the file is of another Bot', () => {
    const made = { template: 'hoody/a', instructions: 'Do.', guardrails: 'Do not.', first_message: 'Start.', files: { 'PLAYBOOK.md': 'Look.', 'look.ts': { shared: 'look.ts' } } };
    expect(parseTexts(made, { 'look.ts': 'x' }, 'hoody/a')?.files).toEqual([{ name: 'PLAYBOOK.md', text: 'Look.' }, { name: 'look.ts', text: 'x' }]);
    expect(parseTexts(made, {}, 'hoody/a')).toBeNull();
    expect(parseTexts(made, { 'look.ts': 'x' }, 'hoody/b')).toBeNull();
  });
  it('puts the folder and the answers in place of their marks', () => {
    expect(filled('{{folder}} and {{address}} and {{other}}', '~/bots/site-guard', (id) => (id === 'address' ? 'https://a.example' : undefined))).toBe('~/bots/site-guard and https://a.example and {{other}}');
  });
});
