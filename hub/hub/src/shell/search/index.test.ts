// Jump to's deep index: built from the pages' own sources, every settings section, setting row,
// URL-kept tab and FAQ question is in it, and the reader fails closed on anything it cannot read.
import { describe, expect, it } from 'vitest';
import { DEEP } from 'virtual:hub-search-index';
import { checkHosts, HOSTS, pageFiles, readSrc, searchIndex, searchIndexModule, SECTION_FLAGS, TAB_HOSTS, wordsOf } from '../../../scripts/search-index-gen';
import { prepare, search } from './match';

const files = pageFiles();
const index = searchIndex(files, readSrc);
const indexFlagsOn = searchIndex(files, readSrc, undefined, Object.fromEntries(SECTION_FLAGS.map((f) => [f, true])) as Record<(typeof SECTION_FLAGS)[number], boolean>);

describe('the deep index of the pages', () => {
  it('is what the palette loads (the virtual module reads the same sources)', () => {
    expect(DEEP).toEqual(index);
  });

  it('lists each place once, also a section its page draws in two layouts (AI settings with and without a computer)', () => {
    for (const all of [index, indexFlagsOn]) {
      const places = all.map((e) => [e.page, e.kind, e.label, e.to].join(' | '));
      expect(places.filter((p, i) => places.indexOf(p) !== i)).toEqual([]);
    }
    // Under the allowance only while there is no computer (the search then leaves the whole view out): one place, under Advanced.
    expect(index.filter((e) => e.label === 'Live status')).toEqual([expect.objectContaining({ page: 'ai', kind: 'setting', to: '/models?section=advanced' })]);
    expect(index.filter((e) => e.label === 'AI credit')).toEqual([expect.objectContaining({ page: 'ai', kind: 'setting', to: '/models?section=spending' })]);
  });

  it('finds the passcode lock and lands on its section', () => {
    expect(index).toContainEqual(expect.objectContaining({ page: 'account', kind: 'section', label: 'Passcode lock', to: '?section=passcode' }));
    // Its row is named as the section in every state, so there is one place for it, not one for each state.
    expect(index.filter((e) => e.page === 'account' && e.to === '?section=passcode')).toHaveLength(1);
    // Both texts of a conditional help (LockSection: t(on.onLeave ? 'lock.onBodyLeave' : 'lock.onBody', …)) are words.
    expect(index.find((e) => e.label === 'Passcode lock')?.words).toMatch(/\bleave\b|\bleaves\b/);
  });

  it('holds the rows of every row kind: SettingSwitch, row lists and ItemList rows (a drop fails here)', () => {
    const at = (page: string, label: string, to: string) =>
      expect(index, `${page} ${label}`).toContainEqual(expect.objectContaining({ page, kind: 'setting', label, to }));
    // SettingSwitch rows (Account › This browser, Emails, Two-step sign-in).
    at('account', 'Performance mode', '?section=browser');
    at('account', 'Support replies', '?section=emails');
    at('account', 'Product updates', '?section=emails');
    at('account', 'Ask for a code when API keys change', '?section=two-step');
    // ItemList rows titled by a text key (Account › Elsewhere).
    for (const label of ['API keys', 'Billing', 'Referrals', 'Notifications']) at('account', label, '?section=elsewhere');
    // A row list: the 17 notification kinds of Get notified.
    expect(index.filter((e) => e.page === 'notifications' && e.kind === 'setting' && e.to === '/learn?section=kinds').length).toBe(17);
    at('notifications', 'Planned maintenance.', '/learn?section=kinds');
    // Each row counts once: a second place of one row never hides that another row is gone.
    const rows: Record<string, number> = {};
    for (const row of new Set(index.filter((e) => e.kind === 'setting').map((e) => `${e.page} ${e.label}`))) rows[row.split(' ')[0]!] = (rows[row.split(' ')[0]!] ?? 0) + 1;
    for (const [page, least] of [['account', 16], ['ai', 21], ['notifications', 17]] as const) expect(rows[page], page).toBeGreaterThanOrEqual(least);
  });

  it('holds a part under a section (Accounts: Claude, Google, ChatGPT) by its own name; each account\'s rows open at that account only', () => {
    const to = (label: string) => index.filter((e) => e.page === 'ai' && e.label === label).map((e) => `${e.kind} ${e.to}`);
    expect(to('Claude')).toEqual(['section /models?section=claude']);
    expect(to('Google')).toEqual(['section /models?section=antigravity']);
    expect(to('Use your Google plan')).toEqual(['setting /models?section=antigravity']);
    expect(to('ChatGPT on this computer')).toEqual(['section /models?section=chatgpt']);
    // The three stand under Accounts; the page has no "Your own plans" any more.
    expect(to('Accounts')).toEqual(['section /models?section=accounts']);
    expect(to('Your own plans')).toEqual([]);
    for (const label of ['Use Claude', 'Claude on this computer', 'Settings on other computers', 'Files this would copy']) expect(to(label), label).toEqual(['setting /models?section=claude']);
    for (const label of ['Quota left', 'Your Google plan', 'Google on this computer']) expect(to(label), label).toEqual(['setting /models?section=antigravity']);
    // Both plans can copy their sign-in to another computer.
    expect(to('Sign-in on other computers')).toEqual(['setting /models?section=claude', 'setting /models?section=antigravity']);
  });

  it('holds every section a view draws itself (Sec) by the name it shows, and none that stands there only at times', () => {
    const src = readSrc('pages/ai/view.tsx')!;
    expect([...src.matchAll(/<Sec id="([a-z-]+)"/g)].map((m) => m[1])).toEqual(['now', 'default', 'accounts', 'spending', 'allowance', 'advanced']);
    expect(index.filter((e) => e.page === 'ai' && e.kind === 'section').map((e) => `${e.label} ${e.to}`)).toEqual([
      // Before a computer is chosen the same section is named Default model.
      'Default model /models?section=default', 'Hoody AI allowance /models?section=allowance',
      'Which AI answers /models?section=default', 'Accounts /models?section=accounts',
      'Claude /models?section=claude', 'Google /models?section=antigravity', 'ChatGPT on this computer /models?section=chatgpt',
      'Spending /models?section=spending', 'Advanced /models?section=advanced',
    ]);
    const prepared = index.map((e) => prepare({ kind: e.kind, label: e.label, under: e.under, body: e.words, to: e.page + e.to }));
    for (const [typed, id] of [['Claude', 'claude'], ['ChatGPT', 'chatgpt'], ['Google', 'antigravity'], ['Spending', 'spending'], ['Accounts', 'accounts']] as const)
      expect(search(prepared, typed)[0]?.to, typed).toBe(`ai/models?section=${id}`);
  });

  it('the matcher finds the real entries the way people type them (passcode, PIN, sign in, signin, login)', () => {
    const prepared = index.map((e) => prepare({ kind: e.kind, label: e.label, under: e.under, body: e.words, to: e.to }));
    const labels = (q: string) => search(prepared, q).map((e) => e.label);
    expect(labels('passcode')[0]).toBe('Passcode lock');
    expect(labels('pin')).toContain('Passcode lock');
    for (const q of ['sign in', 'signin', 'login', 'log in']) expect(labels(q), q).toContain('Sign-in sessions');
    // Every spelling finds the same sign-in places (rows under the sign-in sections included).
    const signIn = new Set(labels('sign in'));
    for (const q of ['signin', 'login', 'log in']) expect(new Set(labels(q)), q).toEqual(signIn);
  });

  it('holds every section of every SettingsPage, by its id, on the path its file is shown at', () => {
    const drawing = files.filter((f) => /<SettingsPage\b/.test(readSrc(f) ?? ''));
    expect(drawing.length).toBeGreaterThan(0);
    for (const rel of drawing) {
      const src = readSrc(rel)!;
      const page = rel.split('/')[1]!;
      const tail = HOSTS[rel];
      // A file drawn for one item only (null) is no place; the reader case below pins that it lists nothing.
      if (tail === null) continue;
      expect(tail, rel).toBeDefined();
      // Every object with an id and a content is a section (the reader also refuses one it could not read). A section
      // under a build flag is read with its flag on (sectionFlags.test.ts: left out while it is off).
      const ids = [...src.matchAll(/\{\s*id:\s*'([a-z0-9-]+)',(?:(?!\{\s*id:)[\s\S]){0,400}?\bcontent:/g)].map((m) => m[1]);
      expect(ids.length, rel).toBeGreaterThan(0);
      for (const id of ids) expect(indexFlagsOn.some((e) => e.page === page && e.kind === 'section' && e.to === `${tail}?section=${id}`), `${rel} ${id}`).toBe(true);
    }
  });

  it('lands where the manifests\' own commands land: a section a command opens has the command\'s path', () => {
    let checked = 0;
    for (const f of files.filter((x) => /^pages\/[^/]+\/page\.ts$/.test(x))) {
      const page = f.split('/')[1]!;
      const base = /\bpath:\s*['"]([^'"]+)['"]/.exec(readSrc(f)!)![1]!;
      for (const m of readSrc(f)!.matchAll(/\bto:\s*['"]([^'"?#]*)\?section=([a-z0-9-]+)['"]/g)) {
        const entry = index.find((e) => e.page === page && e.kind === 'section' && e.to.endsWith(`section=${m[2]}`));
        if (!entry) continue;
        expect(`${base}${entry.to}`, `${f} ${m[2]}`).toBe(`${m[1]}?section=${m[2]}`);
        checked++;
      }
    }
    // The AI page's Claude Code and Spending commands at least (the AI settings live at /ai/models).
    expect(checked).toBeGreaterThanOrEqual(2);
  });

  it('names no host whose file is gone', () => {
    expect(() => checkHosts(files)).not.toThrow();
    expect(() => checkHosts(files.filter((f) => f !== 'pages/programs/view.tsx'))).toThrow(/pages\/programs\/view\.tsx is named here but is gone/);
    expect(() => checkHosts(files.filter((f) => f !== 'pages/ai/parts/Claude.tsx'))).toThrow(/Claude\.tsx is named here but is gone/);
  });

  it('lists every file with Tabs or searchable PageViews, and the one whose title names its screens', () => {
    const drawing = files.filter((f) => /<Tabs\b/.test(readSrc(f) ?? ''));
    const views = ['pages/keys/parts/Frame.tsx', 'pages/notifications/parts/PageTabs.tsx'];
    for (const file of views) expect(readSrc(file)).toMatch(/\bPageViews\b/);
    // Programs has no tab bar: `?tab=` still opens its screens.
    const titled = files.filter((f) => /\btitle=\{t\(\w+ === '[a-z]+' \? 'tab\./.test(readSrc(f) ?? ''));
    expect(titled).toEqual(['pages/programs/view.tsx']);
    // The keys frame draws both: a strip of Tabs, and the PageViews of its layout.
    expect([...new Set([...drawing, ...views, ...titled])].sort()).toEqual(Object.keys(TAB_HOSTS).sort());
  });

  it('holds every question of every page FAQ, landing on its anchor', () => {
    for (const f of files.filter((x) => /^pages\/[^/]+\/faq\.ts$/.test(x))) {
      const page = f.split('/')[1]!;
      const ids = [...readSrc(f)!.matchAll(/\bid:\s*'([a-zA-Z0-9]+)',\s*q:[^\n]*/g)].map((m) => ({ id: m[1]!, link: /\bon: 'link'/.test(m[0]) }));
      expect(ids.length, f).toBeGreaterThan(0);
      // A question on 'link' stands on no page (a FaqLink shows it where it is asked): it is no place to jump to.
      for (const { id, link } of ids) expect(index.some((e) => e.page === page && e.kind === 'faq' && e.to.endsWith(`#faq-${id}`)), `${f} ${id}`).toBe(!link);
    }
    // The AI tab's questions are drawn each on its own screen; Notifications' by Get notified, in the browser and the
    // terminal (the Inbox draws them in the browser alone).
    const ai = (id: string) => index.find((e) => e.page === 'ai' && e.kind === 'faq' && e.to.endsWith(`#faq-${id}`))?.to;
    expect([ai('defaultModel'), ai('rulesHooks'), ai('connections'), ai('autoRun')]).toEqual(['/models#faq-defaultModel','/rules#faq-rulesHooks', '/connections#faq-connections', '/auto/todos#faq-autoRun']);
    expect(index.filter((e) => e.page === 'notifications' && e.kind === 'faq').map((e) => e.to)).toEqual(['kinds', 'bellInbox', 'timing', 'browser', 'email', 'iphone', 'android', 'ownAlerts', 'botTells'].map((id) => `/learn#faq-${id}`));
    // New realm draws its page FAQ in view.tsx at the page path.
    expect(index.find((e) => e.page === 'realms' && e.kind === 'faq')?.to).toBe('#faq-whatIs');
  });

  it('a question and the words of its answer carry no star of a bold mark', () => {
    const faq = index.filter((e) => e.kind === 'faq');
    expect(faq.length).toBeGreaterThan(20);
    expect(faq.filter((e) => /\*/.test(e.label + e.words)).map((e) => e.to)).toEqual([]);
    expect(wordsOf('Kept for **30 days**, then gone.')).toMatch(/\bdays\b/);
    expect(wordsOf('Kept for **30 days**, then gone.')).not.toContain('*');
  });

  it('holds every tab of the tabs kept in the URL', () => {
    for (const [rel, tails] of Object.entries(TAB_HOSTS)) {
      if (!tails) continue;
      const page = rel.split('/')[1]!;
      for (const to of Object.values(tails)) if (to !== null) expect(index.some((e) => e.page === page && e.kind === 'tab' && e.to === to), `${rel} ${to}`).toBe(true);
    }
    // Programs' one screen beside its list; its apps are the Apps page, which the palette lists as a page.
    expect(index.filter((e) => e.page === 'programs' && e.kind === 'tab').map((e) => `${e.label} ${e.to}`)).toEqual(['All program links ?tab=ports']);
    // Keep both PageViews styles searchable alongside literal link tabs.
    expect(index).toContainEqual(expect.objectContaining({ page: 'keys', kind: 'tab', label: 'SSH keys', to: '/ssh' }));
    expect(index).toContainEqual(expect.objectContaining({ page: 'notifications', kind: 'tab', to: '/learn' }));
  });

  it('names only pages that exist, and only text (no placeholders, no empty labels)', () => {
    for (const e of index) {
      expect(files, e.page).toContain(`pages/${e.page}/page.ts`);
      expect(e.label.trim(), JSON.stringify(e)).not.toBe('');
      expect(e.label, JSON.stringify(e)).not.toMatch(/\{\{/);
    }
  });

  it('stays small: the lazy chunk including translation references stays under 96 KB of text', () => {
    // 96, not 80: the pages have 329 questions, 148 more than before, and the words of their answers are searched too. The list is
    // loaded when the search is first opened, never with the start (deep.ts).
    expect(searchIndexModule(index).length).toBeLessThan(96 * 1024);
  });
});

describe('wordsOf', () => {
  it('folds accents and case, drops placeholders, short and common words, keeps each word once', () => {
    expect(wordsOf('Ünïcode PIN and the {{name}} Code code')).toBe('unicode pin code');
    expect(wordsOf('Two-step sign-in')).toBe('two step sign twostep signin');
  });
});

describe('the reader fails closed', () => {
  const page = "export default definePage({ id: 'x', path: '/x' });";
  const strings = JSON.stringify({ 's.a': 'Alpha', 'r.a': 'Row', 'r.h': 'Row help', 'n_one': 'One row', 'n_other': '{{count}} rows', 'faq.one.q': 'One?', 'faq.one.a': 'Yes.' });
  const head = "import strings from './strings.en.json';\nconst t = useStrings(strings);\n";
  const listed = { hosts: { 'pages/x/view.tsx': '/sub' }, tabHosts: {} };
  const tabbed = { ...listed, tabHosts: { 'pages/x/view.tsx': { a: '' } } };
  const run = (extra: Record<string, string>, h: Parameters<typeof searchIndex>[2] = listed) => {
    const fake: Record<string, string> = { 'pages/x/page.ts': page, 'pages/x/strings.en.json': strings, ...extra };
    // Where each text comes from (refs) is checked on the real index in deep.test.ts; these cases read the places.
    return () => searchIndex(Object.keys(fake).filter((f) => !f.endsWith('.json')), (f) => fake[f], h).map(({ refs: _refs, ...e }) => e);
  };
  const settings = (rows: string) => `${head}<SettingsPage sections={[{ id: 'a', title: t('s.a'), content: <>${rows}</> }]} />`;

  it('reads a section and its rows at its host\'s path', () => {
    expect(run({ 'pages/x/view.tsx': settings("<SettingRow label={t('r.a')} help={t('r.h')} />") })()).toEqual([
      { page: 'x', kind: 'section', label: 'Alpha', to: '/sub?section=a', words: '' },
      { page: 'x', kind: 'setting', label: 'Row', to: '/sub?section=a', under: 'Alpha', words: 'row help' },
    ]);
  });

  it('a section drawn in two layouts stands once with the words of both; the same name at another place stays', () => {
    const at = (id: string, row: string) => `<SettingsPage sections={[{ id: '${id}', title: t('s.a'), content: <>${row}</> }]} />`;
    const src = `${head}${at('a', "<SettingRow label={t('r.a')} />")}\n${at('a', "<SettingRow label={t('r.a')} help={t('r.h')} />")}\n${at('b', "<SettingRow label={t('r.a')} />")}`;
    expect(run({ 'pages/x/view.tsx': src })()).toEqual([
      { page: 'x', kind: 'section', label: 'Alpha', to: '/sub?section=a', words: '' },
      { page: 'x', kind: 'setting', label: 'Row', to: '/sub?section=a', under: 'Alpha', words: 'row help' },
      { page: 'x', kind: 'section', label: 'Alpha', to: '/sub?section=b', words: '' },
      { page: 'x', kind: 'setting', label: 'Row', to: '/sub?section=b', under: 'Alpha', words: '' },
    ]);
  });

  it('rejects a dynamic status in place of a stable setting name', () => {
    const row = "<SettingRow label={web ? (status ?? t('r.h')) : t('r.a')} />";
    expect(run({ 'pages/x/view.tsx': settings(row) })).toThrow(/neither a literal string key/);
  });

  it('leaves out a SettingsPage drawn for one item only (host null)', () => {
    expect(run({ 'pages/x/item.tsx': settings("<SettingRow label={t('r.a')} />") }, { ...listed, hosts: { ...listed.hosts, 'pages/x/item.tsx': null } })()).toEqual([]);
  });

  it('a SettingsPage in a file with no host', () => {
    expect(run({ 'pages/x/other.tsx': settings('') })).toThrow(/add where it is shown to HOSTS/);
  });

  it('a section whose title is not a literal key', () => {
    expect(run({ 'pages/x/view.tsx': `${head}<SettingsPage sections={[{ id: 'a', title: t('s.a'), content: null }, { id: 'b', title: name, content: null }]} />` })).toThrow(/section "b" has a title that is not a literal string key/);
  });

  it('a part under a section that has no name here, or cannot be read', () => {
    const view = (more: string) => ({ 'pages/x/view.tsx': `${head}<SettingsPage sections={[{ id: 'a', title: t('s.a'), content: null, more: ${more} }]} />` });
    expect(run(view("[{ id: 'b', content: null }]"))).toThrow(/part "b" of a section has no name/);
    expect(run(view('others'))).toThrow(/the parts of a section this script cannot read/);
  });

  it('reads the rows of a constant a section draws by name; a name it cannot follow, or a row no section draws, fails', () => {
    const view = (consts: string, child: string) => ({ 'pages/x/view.tsx': `${head}${consts}\n<SettingsPage sections={[{ id: 'a', title: t('s.a'), content: <Stack>${child}</Stack> }]} />` });
    const row = "<SettingRow label={t('r.a')} help={t('r.h')} />";
    const places = [
      { page: 'x', kind: 'section', label: 'Alpha', to: '/sub?section=a', words: '' },
      { page: 'x', kind: 'setting', label: 'Row', to: '/sub?section=a', under: 'Alpha', words: 'row help' },
    ];
    expect(run(view(`const rows = ids.map((id) => ${row});`, '{rows}'))()).toEqual(places);
    expect(run(view(`const rows = ${row};\nconst all = <Stack>{rows}</Stack>;`, '<b />{all}'))()).toEqual(places);
    // A prop or a parameter is a text or a child; two constants of one name fail only when one of them draws a row.
    expect(run(view(`const rows = ${row};`, '{given}{rows}'))()).toEqual(places);
    expect(run(view(`const note = 'a';\nconst note = 'b';\nconst rows = ${row};`, '{note}{rows}'))()).toEqual(places);
    expect(run(view(`const rows = ${row};\nconst rows = null;`, '{rows}'))).toThrow(/a section draws \{rows\}, which is not one constant of the file/);
    expect(run(view(`// Each is a <SettingRow> of its own.\nconst rows = <SettingRow /* one */ label={t('r.a')} help={t('r.h')} />;`, '{rows}'))()).toEqual(places);
    expect(run(view(`const rows = ${row};`, '{web && rows}'))).toThrow(/stands in no section this script reads/);
  });

  describe('a section a view draws itself (<Sec id>)', () => {
    const own = (body: string, more: Record<string, string> = {}) => run({ 'pages/x/view.tsx': `${head}import { Part } from './Part';\n${body}`, ...more });
    const part = (body: string) => ({ 'pages/x/Part.tsx': `${head}export function Part({ a }: { a: string }) {\n  return ${body};\n}\n` });

    it('reads its title and rows, also where its component draws the title', () => {
      const places = [
        { page: 'x', kind: 'section', label: 'Alpha', to: '/sub?section=a', words: '' },
        { page: 'x', kind: 'setting', label: 'Row', to: '/sub?section=a', under: 'Alpha', words: 'row help' },
      ];
      const row = "<SettingRow label={t('r.a')} help={t('r.h')} />";
      expect(own(`<Sec id="a"><Area title={t('s.a')}>${row}</Area></Sec>`)()).toEqual(places);
      expect(own(`<Sec id="a"><Disclosure title={t('s.a')}><Part /></Disclosure></Sec>`, part(row))()).toEqual(places);
      expect(own('<Sec id="a"><Part /></Sec>', part(`<Area title={t('s.a')}>${row}</Area>`))()).toEqual(places);
      expect(own('<Sec id="a"><Part /></Sec>', { 'pages/x/Part.tsx': `import { Reading } from '@kit/look';\n${head}export function Part() { return <Area title={t('s.a')}><Reading label={t('r.a')} means={t('r.h')} /></Area>; }` })()).toEqual(places);
    });

    it('leaves out one that is there only under a condition; a build flag or a choice there fails', () => {
      const sure = `<Sec id="a"><Area title={t('s.a')} /></Sec>`;
      expect(own(`{sick && (<Sec id="now"><Area title={t('r.a')} /></Sec>)}${sure}`)()).toEqual([{ page: 'x', kind: 'section', label: 'Alpha', to: '/sub?section=a', words: '' }]);
      expect(own(`{__HUB_DESIGNER__ && ${sure}}`)).toThrow(/sits under a condition this script does not read/);
      expect(own(`{sick ? ${sure} : null}`)).toThrow(/sits under a condition this script does not read/);
      expect(own(`{sick && ${sure}}`)).toThrow(/draws no Sec that is always there/);
    });

    it('one it cannot read: its id, its title, a part without a name, a file with no host', () => {
      expect(own(`<Sec id={id}><Area title={t('s.a')} /></Sec>`)).toThrow(/is a section this script cannot read/);
      expect(own('<Sec id="a"><Area title={name} /></Sec>')).toThrow(/section "a" has a title that is not a literal string key/);
      expect(own('<Sec id="a"><Part /></Sec>', part('<b />'))).toThrow(/section "a" has 0 titles this script can read/);
      expect(own(`<Sec id="a"><Area title={t('s.a')}><Part parts={{ b: <Part /> }} /></Area></Sec>`, part('<b />'))).toThrow(/part "b" of a section has no name/);
      expect(own(`<Sec id="a"><Area title={t('s.a')}><Part parts={{ b: made }} /></Area></Sec>`, part('<b />'))).toThrow(/the parts of section "a" this script cannot read/);
      expect(run({ 'pages/x/other.tsx': `${head}<Sec id="a"><Area title={t('s.a')} /></Sec>` })).toThrow(/add where it is shown to HOSTS/);
    });
  });

  it('a row label that is neither a key nor a row list', () => {
    expect(run({ 'pages/x/view.tsx': settings('<SettingRow label={name} />') })).toThrow(/neither a literal string key/);
  });

  it('reads a row of a list that has no name in one state; any other choice of a label fails', () => {
    const list = "{rows.map((r) => <SettingRow label={web === true ? r.label : ''} />)}";
    const view = (row: string) => ({ 'pages/x/view.tsx': `${settings(row)}\nconst rows = [{ label: t('r.a'), hint: t('r.h') }];` });
    expect(run(view(list))().map((e) => e.label)).toEqual(['Alpha', 'Row']);
    expect(run(view(list.replace("''", 'name')))).toThrow(/neither a literal string key/);
  });

  it('a translator-like call it cannot resolve (help={tk(\'…\')})', () => {
    expect(run({ 'pages/x/view.tsx': settings("<SettingRow label={t('r.a')} help={tk('r.h')} />") })).toThrow(/translator tk reads no strings table/);
  });

  it('a conditional key reads both texts; a key read from a value fails', () => {
    expect(run({ 'pages/x/view.tsx': settings("<SettingRow label={t('r.a')} help={t(on ? 'r.h' : 's.a', { x })} />") })()[1]).toMatchObject({ words: 'row help alpha' });
    expect(run({ 'pages/x/view.tsx': settings("<SettingRow label={t('r.a')} help={t(state)} />") })).toThrow(/t\(state\) reads its key from a value: list it in VALUE_TEXT/);
    expect(run({ 'pages/x/view.tsx': settings("<SettingRow label={t('r.a')} help={t(flag ? 'r.h' : state)} />") })).toThrow(/reads its key from a value/);
    expect(run({ 'pages/x/view.tsx': settings("<SettingRow label={t('r.a')} help={t(a ? 'r.h' : b ? 's.a' : 'r.a', { x: y ? 1 : 2 })} />") })()[1]).toMatchObject({ words: 'row help alpha' });
  });

  it('rejects unreadable PageViews items in a listed host', () => {
    const view = `${head}const views: PageViews = { items: getItems() };`;
    expect(run({ 'pages/x/view.tsx': view }, tabbed)).toThrow(/cannot read the PageViews tab labels/);
  });

  it('a file listed with tabs that draws none', () => {
    expect(run({ 'pages/x/view.tsx': `${head}<Page />` }, tabbed)).toThrow(/is listed with tabs in TAB_HOSTS, but draws none/);
  });

  it('reads the screens a title names; one of another page (null) is no place; one it cannot read fails', () => {
    const at = (title: string) => ({ 'pages/x/view.tsx': `${head}<Top title={${title}} />` });
    const screens = { ...listed, tabHosts: { 'pages/x/view.tsx': { a: '?tab=a', b: null } } };
    expect(run(at("t(place === 'a' ? 's.a' : place === 'b' ? 'r.a' : 'r.h')"), screens)()).toEqual([{ page: 'x', kind: 'tab', label: 'Alpha', to: '?tab=a', words: '' }]);
    expect(run(at("t(place === 'a' ? 's.a' : 'r.h')"), screens)).toThrow(/TAB_HOSTS names tab "b"/);
    expect(run(at("t(place === 'a' ? 's.a' : place === 'c' ? 'r.a' : 'r.h')"), screens)).toThrow(/tab "c" has no tail/);
    expect(run(at("t(place === 'a' ? 's.a' : place === 'b' ? key : 'r.h')"), screens)).toThrow(/names screens this script cannot read/);
  });

  it('a tab item it cannot read, beside ones it can', () => {
    expect(run({ 'pages/x/view.tsx': `${head}<Tabs param="tab" items={[{ id: 'a', label: t('s.a') }, { id: 'b', label: dynamic }]} />` }, tabbed)).toThrow(/a tab this script cannot read/);
    expect(run({ 'pages/x/view.tsx': `${head}<Tabs items={[item('a', t('s.a')), item(nextId, t('s.a'))]} />` }, tabbed)).toThrow(/a tab this script cannot read/);
    expect(run({ 'pages/x/view.tsx': `${head}<Tabs items={[item('a', t('s.a')), item (nextId, t('s.a'))]} />` }, tabbed)).toThrow(/a tab this script cannot read/);
  });

  it('a counted key is read as its plural form', () => {
    expect(run({ 'pages/x/view.tsx': settings("<SettingRow label={t('r.a')} help={t('n', { count: 2 })} />") })()[1]).toMatchObject({ words: 'rows' });
  });

  it('Tabs in a file not listed, even ones kept in local state', () => {
    expect(run({ 'pages/x/other.tsx': `${head}<Tabs value={v} items={[{ id: 'a', label: t('s.a') }]} />` })).toThrow(/add it to TAB_HOSTS/);
  });

  it('a listed tab the file no longer draws', () => {
    expect(run({ 'pages/x/view.tsx': `${head}<Tabs param="tab" items={[{ id: 'b', label: t('s.a') }]} />` }, tabbed)).toThrow(/tab "b" has no tail/);
  });

  it('a FAQ item the reader cannot read', () => {
    const view = { 'pages/x/view.tsx': `${head}<Page faq={{ items }} />` };
    expect(run({ ...view, 'pages/x/faq.ts': `${head}const items = [{ id: 'one', q: t('faq.one.q'), a: t('faq.one.a') }, { id: 'two', q: dyn, a: t('faq.one.a') }];` })).toThrow(/2 questions, 1 read/);
  });

  it('indexes a conditional whole FAQ and rejects an individual link', () => {
    const faq = { 'pages/x/faq.ts': `${head}const items = [{ id: 'one', q: t('faq.one.q'), a: t('faq.one.a') }];` };
    const view = `${head}const faqs = pageFaq(t); <Page faq={showQuestions ? faqs : undefined} />`;
    expect(run({ ...faq, 'pages/x/view.tsx': view })()[0]).toMatchObject({ to: '/sub#faq-one' });
    expect(run({ ...faq, 'pages/x/view.tsx': view.replace('? faqs', '? faqs.byId.one') })).toThrow(/no file of the page draws/);
  });

  it('reads each question at the screen it is on; one on "link" is no place; one on a screen no file draws fails', () => {
    const faq = (on: string) => ({ 'pages/x/faq.ts': `${head}const items = [{ id: 'one', q: t('faq.one.q'), a: t('faq.one.a'), on: '${on}' }];` });
    const views = { 'pages/x/view.tsx': `${head}<Page faq={{ items, on: 'first' }} />`, 'pages/x/b.tsx': `${head}<Page faq={open ? { items, on: 'second' } : undefined} />` };
    const two = { ...listed, hosts: { ...listed.hosts, 'pages/x/b.tsx': '/b' } };
    expect(run({ ...views, ...faq('first') }, two)()).toMatchObject([{ to: '/sub#faq-one' }]);
    expect(run({ ...views, ...faq('second') }, two)()).toMatchObject([{ to: '/b#faq-one' }]);
    expect(run({ ...views, ...faq('link') }, two)()).toEqual([]);
    expect(run({ ...views, ...faq('third') }, two)).toThrow(/question "one" is on "third", which no file of the page draws/);
  });

  it('a FAQ also drawn in a file of no place (host null) lands where its other file draws it; drawn only there it fails', () => {
    const faq = { 'pages/x/faq.ts': `${head}const items = [{ id: 'one', q: t('faq.one.q'), a: t('faq.one.a') }];` };
    const none = { ...listed, hosts: { ...listed.hosts, 'pages/x/b.tsx': null } };
    const list = `${head}<Page faq={{ items }} />`;
    expect(run({ ...faq, 'pages/x/view.tsx': list, 'pages/x/b.tsx': list }, none)()).toMatchObject([{ to: '/sub#faq-one' }]);
    expect(run({ ...faq, 'pages/x/b.tsx': list }, none)).toThrow(/no file of the page draws its questions/);
    expect(run({ ...faq, 'pages/x/view.tsx': list, 'pages/x/c.tsx': list }, none)).toThrow(/add where it is shown to HOSTS/);
  });

  it('a FAQ no file draws as a list', () => {
    expect(run({ 'pages/x/faq.ts': `${head}const items = [{ id: 'one', q: t('faq.one.q'), a: t('faq.one.a') }];` })).toThrow(/no file of the page draws its questions/);
  });

  it('a key its table lacks', () => {
    const view = { 'pages/x/view.tsx': `${head}<Page faq={{ items }} />` };
    expect(run({ ...view, 'pages/x/faq.ts': `${head}const items = [{ id: 'one', q: t('faq.nope.q'), a: t('faq.one.a') }];` })).toThrow(/not in its strings table/);
  });

  it('reads a FAQ with its own words, at the path its list is drawn at', () => {
    const view = { 'pages/x/view.tsx': `${head}<Page faq={{ items }} />` };
    expect(run({ ...view, 'pages/x/faq.ts': `${head}const items = [{ id: 'one', q: t('faq.one.q'), a: t('faq.one.a') }];` })()).toEqual([
      { page: 'x', kind: 'faq', label: 'One?', to: '/sub#faq-one', words: 'yes' },
    ]);
  });

  it('a FAQ answer that is one of two keys by a condition (vault Export, per host) reads both; any other conditional fails', () => {
    const view = { 'pages/x/view.tsx': `${head}<Page faq={{ items }} />` };
    expect(run({ ...view, 'pages/x/faq.ts': `${head}const items = [{ id: 'one', q: t('faq.one.q'), a: hostEnv().browserPage === true ? t('faq.one.a') : t('r.h') }];` })()).toEqual([
      { page: 'x', kind: 'faq', label: 'One?', to: '/sub#faq-one', words: 'yes row help' },
    ]);
    expect(run({ ...view, 'pages/x/faq.ts': `${head}const items = [{ id: 'one', q: t('faq.one.q'), a: web ? t('faq.one.a') : text }];` })).toThrow(/1 questions, 0 read/);
    expect(run({ ...view, 'pages/x/faq.ts': `${head}const items = [{ id: 'one', q: t('faq.one.q'), a: web ? t('faq.nope.a') : t('r.h') }];` })).toThrow(/not in its strings table/);
  });
});
