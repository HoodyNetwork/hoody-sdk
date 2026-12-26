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
    expect(index.filter((e) => e.label === 'Live status')).toEqual([expect.objectContaining({ page: 'ai', kind: 'setting', to: '/models?section=allowance' })]);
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
    expect(new Set(index.filter((e) => e.kind === 'setting').map((e) => `${e.page} ${e.label}`)).size).toBeGreaterThanOrEqual(57);
  });

  it('holds a part under a section (Your own plans: Google, ChatGPT) by its own name; each plan\'s rows open at that plan only', () => {
    const to = (label: string) => index.filter((e) => e.page === 'ai' && e.label === label).map((e) => `${e.kind} ${e.to}`);
    expect(to('Google')).toEqual(['section /models?section=antigravity']);
    expect(to('Use your Google plan')).toEqual(['setting /models?section=antigravity']);
    expect(to('ChatGPT on this computer')).toEqual(['section /models?section=chatgpt']);
    expect(to('Your own plans')).toEqual(['section /models?section=claude']);
    for (const label of ['Claude', 'Use Claude', 'Claude on this computer', 'Settings on other computers', 'Files this would copy']) expect(to(label), label).toEqual(['setting /models?section=claude']);
    for (const label of ['Quota left', 'Your Google plan', 'Google on this computer']) expect(to(label), label).toEqual(['setting /models?section=antigravity']);
    // Both plans can copy their sign-in to another computer.
    expect(to('Sign-in on other computers')).toEqual(['setting /models?section=claude', 'setting /models?section=antigravity']);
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

  it('lists every file with Tabs or searchable PageViews', () => {
    const drawing = files.filter((f) => /<Tabs\b/.test(readSrc(f) ?? ''));
    const views = ['pages/keys/parts/Frame.tsx', 'pages/notifications/parts/PageTabs.tsx', 'pages/programs/view.tsx'];
    for (const file of views) expect(readSrc(file)).toMatch(/\bPageViews\b/);
    expect([...drawing, ...views].sort()).toEqual(Object.keys(TAB_HOSTS).sort());
  });

  it('holds every question of every page FAQ, landing on its anchor', () => {
    for (const f of files.filter((x) => /^pages\/[^/]+\/faq\.ts$/.test(x))) {
      const page = f.split('/')[1]!;
      const ids = [...readSrc(f)!.matchAll(/\bid:\s*'([a-zA-Z0-9]+)',\s*q:[^\n]*/g)].map((m) => ({ id: m[1]!, link: /\bon: 'link'/.test(m[0]) }));
      expect(ids.length, f).toBeGreaterThan(0);
      // A question on 'link' stands on no page (a FaqLink shows it where it is asked): it is no place to jump to.
      for (const { id, link } of ids) expect(index.some((e) => e.page === page && e.kind === 'faq' && e.to.endsWith(`#faq-${id}`)), `${f} ${id}`).toBe(!link);
    }
    // The AI tab's questions are drawn each on its own screen; Notifications' by Get notified.
    const ai = (id: string) => index.find((e) => e.page === 'ai' && e.kind === 'faq' && e.to.endsWith(`#faq-${id}`))?.to;
    expect([ai('defaultModel'), ai('rulesHooks'), ai('connections'), ai('autoRun')]).toEqual(['/models#faq-defaultModel','/rules#faq-rulesHooks', '/connections#faq-connections', '/auto/todos#faq-autoRun']);
    expect(index.find((e) => e.page === 'notifications' && e.kind === 'faq')?.to).toMatch(/^\/learn#faq-/);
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
      for (const to of Object.values(tails)) expect(index.some((e) => e.page === page && e.kind === 'tab' && e.to === to), `${rel} ${to}`).toBe(true);
    }
    // Keep both PageViews styles searchable alongside literal link tabs.
    expect(index).toContainEqual(expect.objectContaining({ page: 'programs', kind: 'tab', label: 'Ports & aliases', to: '?tab=ports' }));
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

  it('stays small: the lazy chunk including translation references stays under 80 KB of text', () => {
    expect(searchIndexModule(index).length).toBeLessThan(80 * 1024);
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
  const listed = { hosts: { 'pages/x/view.tsx': '/sub' }, tabHosts: { 'pages/x/view.tsx': { a: '' } } };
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

  it('a row label that is neither a key nor a row list', () => {
    expect(run({ 'pages/x/view.tsx': settings('<SettingRow label={name} />') })).toThrow(/neither a literal string key/);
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
    expect(run({ 'pages/x/view.tsx': view })).toThrow(/cannot read the PageViews tab labels/);
  });

  it('a tab item it cannot read, beside ones it can', () => {
    expect(run({ 'pages/x/view.tsx': `${head}<Tabs param="tab" items={[{ id: 'a', label: t('s.a') }, { id: 'b', label: dynamic }]} />` })).toThrow(/a tab this script cannot read/);
    expect(run({ 'pages/x/view.tsx': `${head}<Tabs items={[item('a', t('s.a')), item(nextId, t('s.a'))]} />` })).toThrow(/a tab this script cannot read/);
    expect(run({ 'pages/x/view.tsx': `${head}<Tabs items={[item('a', t('s.a')), item (nextId, t('s.a'))]} />` })).toThrow(/a tab this script cannot read/);
  });

  it('a counted key is read as its plural form', () => {
    expect(run({ 'pages/x/view.tsx': settings("<SettingRow label={t('r.a')} help={t('n', { count: 2 })} />") })()[1]).toMatchObject({ words: 'rows' });
  });

  it('Tabs in a file not listed, even ones kept in local state', () => {
    expect(run({ 'pages/x/other.tsx': `${head}<Tabs value={v} items={[{ id: 'a', label: t('s.a') }]} />` })).toThrow(/add it to TAB_HOSTS/);
  });

  it('a listed tab the file no longer draws', () => {
    expect(run({ 'pages/x/view.tsx': `${head}<Tabs param="tab" items={[{ id: 'b', label: t('s.a') }]} />` })).toThrow(/tab "b" has no tail/);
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
