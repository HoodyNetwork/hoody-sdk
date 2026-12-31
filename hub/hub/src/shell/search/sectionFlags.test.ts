// Jump to and the build's section flags: a settings section drawn only under a build flag (`...(__HUB_X__ ? [{ … }]
// : [])`) is in the deep index only while that flag is on, so a build with the flag off holds no result for a section
// it never draws. The AI theme designer's Account section is the one flagged section today.
import { describe, expect, it } from 'vitest';
import { DEEP } from 'virtual:hub-search-index';
import { hubDesignerFor } from '../../../vite.modes';
import { blankComments, FLAGS_OFF, pageFiles, readSrc, searchIndex, SECTION_FLAGS } from '../../../scripts/search-index-gen';

const files = pageFiles();
const isTheme = (e: { to: string }) => /[?&]section=theme(?:&|$)/.test(e.to);

describe('the designer section in Jump to', () => {
  it('is in no index while __HUB_DESIGNER__ is off: the loaded module, and every build and dev mode', () => {
    expect(DEEP.filter(isTheme)).toEqual([]);
    for (const [command, mode] of [['build', 'production'], ['build', 'fixtures'], ['serve', 'development'], ['serve', 'test']] as const)
      expect(hubDesignerFor(command, mode), `${command} ${mode}`).toBe(false);
    expect(searchIndex(files, readSrc).filter(isTheme)).toEqual([]);
    expect(searchIndex(files, readSrc, undefined, FLAGS_OFF).filter(isTheme)).toEqual([]);
  });

  it('is indexed at its section once the flag is on (the flag hides it; the reader still reads it)', () => {
    const on = searchIndex(files, readSrc, undefined, { __HUB_DESIGNER__: true });
    // The section and the rows of its own that always have the same name; a person's themes are items, not places.
    expect(on.filter(isTheme).map((e) => `${e.page} ${e.kind} ${e.label}`)).toEqual(['account section Theme', 'account setting On now', 'account setting Add one from a file']);
    // Nothing else moves with the flag.
    expect(on.filter((e) => !isTheme(e))).toEqual(searchIndex(files, readSrc));
  });

  it('knows each flag the pages put a section under', () => {
    const used = new Set<string>();
    const elsewhere = new Set<string>();
    for (const f of files) {
      const src = readSrc(f) ?? '';
      for (const m of src.matchAll(/\(\s*(__HUB_[A-Z_]+__)\s*\?\s*\[\s*\{\s*id:/g)) {
        if (/<(?:SettingsPage|Sec)\b/.test(src)) used.add(m[1]!);
        else elsewhere.add(`${f} ${m[1]}`);
      }
    }
    expect([...used].sort()).toEqual([...SECTION_FLAGS].sort());
    // The same shape in a file that draws no section: a list of a page's screens (PageScreen), which the index never reads.
    expect([...elsewhere]).toEqual(['pages/onboarding/screens.ts __HUB_FIXTURES__']);
  });
});

describe('the reader and a flagged section', () => {
  const page = "export default definePage({ id: 'x', path: '/x' });";
  const strings = JSON.stringify({ 's.a': 'Alpha', 's.b': 'Beta', 'r.b': 'Beta row' });
  const head = "import strings from './strings.en.json';\nconst t = useStrings(strings);\n";
  const listed = { hosts: { 'pages/x/view.tsx': '' }, tabHosts: {} };
  const run = (sections: string, flags = FLAGS_OFF) => {
    const fake: Record<string, string> = {
      'pages/x/page.ts': page,
      'pages/x/strings.en.json': strings,
      'pages/x/view.tsx': `${head}<SettingsPage sections={[{ id: 'a', title: t('s.a'), content: null },\n${sections}]} />`,
    };
    return () => searchIndex(Object.keys(fake).filter((f) => !f.endsWith('.json')), (f) => fake[f], listed, flags).map((e) => `${e.kind} ${e.label} ${e.to}`);
  };
  const flagged = "...(__HUB_DESIGNER__ ? [{ id: 'b', title: t('s.b'), content: <SettingRow label={t('r.b')} /> }] : []),";

  it('leaves the section and its rows out while the flag is off, and reads them while it is on', () => {
    expect(run(flagged)()).toEqual(['section Alpha ?section=a']);
    expect(run(flagged, { __HUB_DESIGNER__: true })()).toEqual(['section Alpha ?section=a', 'section Beta ?section=b', 'setting Beta row ?section=b']);
  });

  it('a row named by what the person called it fails in a file that is not listed for it, so no row drops out unseen', () => {
    const rows = "{ id: 'b', title: t('s.b'), content: <>{own.map((e) => <SettingRow key={e.id} label={e.name} />)}<SettingRow label={t('r.b')} /></> },";
    expect(run(rows)).toThrow(/pages\/x\/view\.tsx: SettingRow label \{e\.name\} is neither a literal string key nor a row list's label/);
  });

  it('a flag named only in a comment before a section changes nothing', () => {
    expect(run("// shown while __HUB_DESIGNER__ is off too\n{ id: 'b', title: t('s.b'), content: null },")()).toEqual(['section Alpha ?section=a', 'section Beta ?section=b']);
  });

  it('a flag in another shape, or a flag it is not given, fails and serves nothing', () => {
    expect(run("...(!__HUB_DESIGNER__ ? [{ id: 'b', title: t('s.b'), content: null }] : []),")).toThrow(/section "b" sits under a build flag in a shape/);
    expect(run("...(web && __HUB_DESIGNER__ ? [{ id: 'b', title: t('s.b'), content: null }] : []),")).toThrow(/section "b" sits under a build flag in a shape/);
    expect(run("...(__HUB_OTHER__ ? [{ id: 'b', title: t('s.b'), content: null }] : []),")).toThrow(/section "b" sits under __HUB_OTHER__, which is not in SECTION_FLAGS/);
  });

  it('a flagged spread holding two sections fails (the second would be indexed while the flag hides it)', () => {
    expect(run("...(__HUB_DESIGNER__ ? [{ id: 'b', title: t('s.b'), content: null }, { id: 'c', title: t('s.a'), content: null }] : []),")).toThrow(/section "b" shares its build-flag spread/);
    // One section with a trailing comma is still one.
    expect(run("...(__HUB_DESIGNER__ ? [{ id: 'b', title: t('s.b'), content: null },] : []),")()).toEqual(['section Alpha ?section=a']);
  });

  it('a long comment between the flag and its section still leaves the section out', () => {
    const long = `/* ${'x'.repeat(2000)} */\n// ${'y'.repeat(600)}\n`;
    expect(run(`...(__HUB_DESIGNER__ ? [${long}{ id: 'b', title: t('s.b'), content: null }] : []),`)()).toEqual(['section Alpha ?section=a']);
  });

  it('a "//" inside a string before a section is not a comment', () => {
    const s = "{ id: 'u', title: t('s.a'), content: link('https://x/') },\n...(__HUB_DESIGNER__ ? [{ id: 'b', title: t('s.b'), content: null }] : []),";
    expect(run(s)()).toEqual(['section Alpha ?section=a', 'section Alpha ?section=u']);
    expect(blankComments("a 'x//y' // c\nb /* d */ e")).toBe("a 'x//y'     \nb         e");
  });

  it('the else branch of a flag is drawn while the flag is off, so it is read', () => {
    expect(run("...(__HUB_DESIGNER__ ? [] : [{ id: 'b', title: t('s.b'), content: null }]),")()).toEqual(['section Alpha ?section=a', 'section Beta ?section=b']);
  });
});
