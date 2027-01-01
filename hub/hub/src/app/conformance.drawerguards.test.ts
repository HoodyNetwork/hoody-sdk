// What a person typed into a drawer is not lost to an address of the same page. A drawer opened by a search value
// (`?new=1`) goes when an address without it comes, with no change of path: its question ("Discard changes?") comes only
// when the drawer names that value in `guardParams`. Read from the sources (app/conformance/drawerGuardScan.ts):
// - every drawer and dialog of a page with `dirty` that a search value opens names it, or stands in the list of known
//   faults, app/conformance/drawerGuards.debt.ts, which only shrinks;
// - one that the page's state opens inside a part a search value shows (a tab, the list's open item) names that value, by the
//   same list. One that stays although the value goes stands in STAYS with its reason;
// - one with `busy` names it under a condition: named always, it also holds a person on the page while its write runs. One
//   that means to do that stands in HOLDS with its reason;
// - one the scan cannot read stands in UNREAD with its reason.
// Left out: a form drawn in the page itself, which asks with LeaveGuard and its own `params`; the terminal, where an open
// drawer takes every key, so that no palette opens over it (term/prim/Overlay.ts). Only pages/ is read: ask/ and shell/ have
// no drawer with `dirty`, and the kit's (ModelPick) is opened by its own state.
import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { DRAWER_GUARD_DEBT } from './conformance/drawerGuards.debt';
import { dirtyDrawers, unguarded, type DirtyDrawer } from './conformance/drawerGuardScan';
import { webDrawn } from './conformance/termFiles';

const SRC = join(import.meta.dirname, '..');

/** Drawers that name their value while their write runs too, and why the person has to wait there. */
const HOLDS: Readonly<Record<string, string>> = {
  'pages/mail/parts/Hooks.tsx overlay:mail-hook-new': 'the answer of its create carries the signing secret, shown once',
  'pages/billing/parts/ExtendDialog.tsx overlay:billing-extend-rental': 'it charges the wallet, and whether it did is said in this window',
  'pages/billing/parts/TermSwitchDialog.tsx overlay:billing-term-switch': 'it changes what the next renewal charges, and whether it did is said in this window',
  'pages/files/places/ChangeKey.tsx overlay:files-storage-key': 'whether it was saved is said in this window',
  'pages/files/places/FolderSettings.tsx overlay:files-folder-settings': 'whether it was saved is said in this window',
  'pages/scripts/parts/MoveScript.tsx overlay:scripts-move': 'the script changes its place with the answer: code typed at the old place meanwhile would be lost. The hold ends with the answer, an error, or the 30 s limit of the request (core/kit.ts TIMEOUT)',
  'pages/files/storage/AddStorage.tsx overlay:files-storage-connect': 'whether it was saved is said in this window',
};
/** Drawers whose opener or guard the scan cannot read, and what opens them. */
const UNREAD: Readonly<Record<string, string>> = {
  'pages/board/quick/Host.tsx overlay:board-ssh-server': 'a store of its own opens it over any page (kit/quick/ssh), and it is drawn beside the page: no address of the page takes it away',
};
/** Drawers the page's state opens that no address of the page takes away, although the scan finds a value around them. */
const STAYS: Readonly<Record<string, string>> = {};

const holdsOn = (d: DirtyDrawer): boolean => (d.opener === 'address' || d.under.length > 0) && d.busy && d.guard !== null && d.guard.always;
const lost = (d: DirtyDrawer): readonly string[] => (Object.hasOwn(STAYS, d.key) ? [] : unguarded(d));
const dark = (d: DirtyDrawer): boolean => d.opener === 'unread' || (d.guard !== null && d.guard.names === null);

describe('the scan', () => {
  const KIT = "import { Drawer, lazyPanel, useDrawerParam, useSearch, useSearchParam } from '@kit';\n";
  const page = (body: string, more = '') => `${KIT}${more}export function View() {\n${body}\n}\n`;
  const scan = (files: Record<string, string>): DirtyDrawer[] => dirtyDrawers(new Map(Object.entries(files)));
  const one = (files: Record<string, string>): DirtyDrawer => {
    const all = scan(files);
    expect(all).toHaveLength(1);
    return all[0]!;
  };
  const FORM = `${KIT}export function Form({ isOpen = true, onClose }: { isOpen?: boolean; onClose: () => void }) {\n  return <Drawer overlayId="x-new" isOpen={isOpen} dirty={typed !== ''} />;\n}\n`;
  const guarded = (guard: string, more = '') => one({ 'pages/x/view.tsx': page(`  const [adding] = useDrawerParam('new');\n  return adding === '1' && <Drawer overlayId="x-new" isOpen dirty={typed} ${guard} />;`, more) });

  it('a drawer under `adding === "1" &&`, in the page itself: the value it leaves out', () => {
    const d = guarded('');
    expect(d).toMatchObject({ key: 'pages/x/view.tsx overlay:x-new', opener: 'address', kept: ['new'], guard: null });
    expect(unguarded(d)).toEqual(['new']);
  });

  it.each([
    ['imported', "import { Form } from './parts/Form';\n"],
    ['loaded late', "const Form = lazyPanel(() => import('./parts/Form'), 'Form');\n"],
  ])('a form in a file of its own, %s, is judged where it is drawn', (_, more) => {
    const under = { 'pages/x/parts/Form.tsx': FORM, 'pages/x/view.tsx': page("  const [adding, , close] = useDrawerParam('new');\n  return adding && <Form onClose={close} />;", more) };
    expect(unguarded(one(under))).toEqual(['new']);
    const handed = { 'pages/x/parts/Form.tsx': FORM, 'pages/x/view.tsx': page("  const [edit, setEdit] = useSearchParam('edit');\n  return <Form isOpen={edit !== undefined} onClose={() => setEdit(undefined)} />;", more) };
    expect(unguarded(one(handed))).toEqual(['edit']);
  });

  it('a row found by the value is opened by it, also through a hook of the page', () => {
    const files = {
      'pages/x/open.ts': "import { useSearchParam } from '@kit';\nexport function useOpenRow(rows: Row[]) {\n  const [id] = useSearchParam('row');\n  return rows.find((r) => r.id === id);\n}\n",
      'pages/x/view.tsx': page('  const row = useOpenRow(rows);\n  return row && <Drawer overlayId="x-row" isOpen dirty={typed} />;', "import { useOpenRow } from './open';\n"),
    };
    expect(unguarded(one(files))).toEqual(['row']);
  });

  it("the kit's window in the address (useWindow) is the value `win`", () => {
    const d = one({ 'pages/x/view.tsx': page("  const [open, setOpen] = useWindow('new');\n  return open && <Drawer overlayId=\"x-new\" isOpen dirty={typed} />;", "import { useWindow } from '@kit';\n") });
    expect(d.opener).toBe('address');
    expect(unguarded(d)).toEqual(['win']);
  });

  it('a state that an effect empties when the value goes is opened by the value', () => {
    const d = one({ 'pages/x/view.tsx': page("  const [asked] = useDrawerParam('record');\n  const [pin, setPin] = useState(null);\n  useEffect(() => { if (asked === undefined) setPin(null); }, [asked]);\n  return pin && <Drawer overlayId=\"x-pin\" isOpen dirty={typed} />;") });
    expect(unguarded(d)).toEqual(['record']);
  });

  const rules = (guard: string) => one({ 'pages/x/view.tsx': page("  const [tab] = useSearchParam('tab');\n  const [open, setOpen] = useState(false);\n  return tab === 'rules' && <Rules open={open} />;", `function Rules({ open }) {\n  return open && <Drawer overlayId="x-rule" isOpen dirty={typed} ${guard} />;\n}\n`) });

  it("the page's own state opens it inside a part a value shows: it names that value", () => {
    expect(rules('')).toMatchObject({ opener: 'state', under: ['tab'], held: [] });
    expect(unguarded(rules(''))).toEqual(['tab']);
    expect(unguarded(rules("guardParams={['tab']}"))).toEqual([]);
    expect(holdsOn(rules("busy={saving} guardParams={['tab']}"))).toBe(true);
    expect(unguarded(one({ 'pages/x/view.tsx': page('  const [open, setOpen] = useState(false);\n  return open && <Drawer overlayId="x-own" isOpen dirty={typed} />;') })), 'nothing around it').toEqual([]);
  });

  // Parts of the kit that read the address themselves: the page's own condition says nothing of it.
  const IN = (part: string) => one({ 'pages/x/view.tsx': page(`  const [open, setOpen] = useState(false);\n${part}`, 'function Ports() {\n  const [open, setOpen] = useState(false);\n  return open && <Drawer overlayId="x-port" isOpen dirty={typed} />;\n}\n') });
  it.each<[string, string, string[]]>([
    ["the list's open item", '  return <ListDetailPage list={rows} detail={<Ports />} />;', ['sel']],
    ["the list's open item under a value of its own", '  return <ListDetailPage selectionParam="op" detail={<Ports />} />;', ['op']],
    ['a tab', "  return <DetailPage tabs={[{ id: 'ports', content: <Ports /> }]} />;", ['tab']],
    ['a tab added later', "  const tabs = [];\n  if (ready) tabs.push({ id: 'ports', content: <Ports /> });\n  return <DetailPage tabs={tabs} />;", ['tab']],
    ['a tab of the open item', "  return <ListDetailPage detail={<DetailPage tabs={[{ id: 'ports', content: <Ports /> }]} />} />;", ['sel', 'tab']],
    ['a strip of tabs with its value', '  return <Tabs param="part" items={[{ id: \'ports\', content: <Ports /> }]} />;', ['part']],
    ['a strip of tabs the page keeps itself', "  return <Tabs value={open} items={[{ id: 'ports', content: <Ports /> }]} />;", []],
    ['the list beside the open item', '  return <ListDetailPage list={<Ports />} detail={null} />;', []],
  ])('in %s: each value the kit reads for it has to be named', (_, part, held) => {
    expect(IN(part)).toMatchObject({ opener: 'state', held });
    expect(unguarded(IN(part))).toEqual(held);
  });

  it('also when the address opens the part between them (an email of the open conversation)', () => {
    const d = one({ 'pages/x/view.tsx': page("  return <ListDetailPage detail={<Reader />} />;", "function Reader() {\n  const [m] = useSearchParam('m');\n  const [open, setOpen] = useState(false);\n  return m && <Mail open={open} />;\n}\nfunction Mail({ open }) {\n  return open && <Drawer overlayId=\"x-report\" isOpen dirty={typed} />;\n}\n") });
    expect(d).toMatchObject({ opener: 'state', under: ['m', 'sel'], held: ['sel'] });
  });

  it('`dirty={false}` has nothing to lose', () => {
    expect(scan({ 'pages/x/view.tsx': page("  const [tab] = useSearchParam('tab');\n  return tab === 'x' && <Drawer overlayId=\"x-no\" isOpen dirty={false} />;") })).toEqual([]);
  });

  it('a tab that is the first one without any value holds nothing open', () => {
    const d = one({ 'pages/x/view.tsx': page("  const [asked] = useSearchParam('tab');\n  const tab = asked === 'made' ? 'made' : 'list';\n  const [open, setOpen] = useState(false);\n  return tab === 'list' && open && <Drawer overlayId=\"x-ask\" isOpen dirty={typed} />;") });
    expect(d).toMatchObject({ opener: 'state', under: [] });
  });

  it('drawn at two places, one of them without the value: the value does not hold it open', () => {
    const d = one({ 'pages/x/view.tsx': page("  const [mode] = useSearchParam('view');\n  const [open, setOpen] = useState(false);\n  const drawer = open && <Drawer overlayId=\"x-two\" isOpen dirty={typed} />;\n  if (mode === 'runs') return <Runs>{drawer}</Runs>;\n  return <List>{drawer}</List>;") });
    expect(d.opener).toBe('state');
  });

  it('a page frame around the Drawer is read where it is used, and `dirty` in a written-out spread counts', () => {
    const frame = "import { Drawer } from '@kit';\nexport function Rail({ tabs, ...rest }) {\n  return <Drawer {...rest}>{tabs}</Drawer>;\n}\n";
    const d = one({ 'pages/x/Rail.tsx': frame, 'pages/x/view.tsx': page("  const [app] = useSearchParam('app');\n  return app && <Rail overlayId=\"x-rail\" {...(typed ? { dirty: true } : {})} />;", "import { Rail } from './Rail';\n") });
    expect(d).toMatchObject({ kind: 'Rail', key: 'pages/x/view.tsx overlay:x-rail' });
    expect(unguarded(d)).toEqual(['app']);
  });

  it('a guard counts for the values it names, through constants, a choice and another file', () => {
    expect(unguarded(guarded("guardParams={['new']}"))).toEqual([]);
    expect(unguarded(guarded("{...(typed && !busy ? { guardParams: NEW } : {})}", "const NEW = ['new'] as const;\n"))).toEqual([]);
    expect(unguarded(guarded("{...(typed ? { guardParams: mode === 'new' ? ['new'] : ['reply'] } : {})}"))).toEqual([]);
    expect(unguarded(guarded("guardParams={['sel']}"))).toEqual(['new']);
    const files = {
      'pages/x/common.tsx': "export const NEW = ['new'] as const;\n",
      'pages/x/view.tsx': page("  const [adding] = useDrawerParam('new');\n  return adding && <Drawer overlayId=\"x-new\" isOpen dirty={typed} guardParams={NEW} />;", "import { NEW } from './common';\n"),
    };
    expect(unguarded(one(files))).toEqual([]);
  });

  it('a guard named always is told from one under a condition; only with `busy` does it hold the person', () => {
    expect(holdsOn(guarded("busy={saving} guardParams={['new']}"))).toBe(true);
    expect(holdsOn(guarded("busy={saving} {...(typed ? { guardParams: ['new'] } : { guardParams: ['new'] })}"))).toBe(true);
    expect(holdsOn(guarded("busy={saving} guardParams={mode === 'new' ? ['new'] : ['reply']}")), 'a choice that names something at both ends').toBe(true);
    expect(holdsOn(guarded("busy={saving} {...(typed && !saving ? { guardParams: ['new'] } : {})}"))).toBe(false);
    expect(holdsOn(guarded('busy={saving} guardParams={saving ? undefined : NEW}', "const NEW = ['new'] as const;\n"))).toBe(false);
    expect(holdsOn(guarded('busy={saving} guardParams={kept}', "const kept = saving ? [] : ['new'];\n"))).toBe(false);
    expect(holdsOn(guarded("guardParams={['new']}"))).toBe(false);
  });

  it('what it cannot read, it says', () => {
    expect(dark(guarded('guardParams={guardsOf(kind)}'))).toBe(true);
    expect(dark(one({ 'pages/x/view.tsx': page('  return <Drawer overlayId="x-new" isOpen={isIt()} dirty={typed} />;') }))).toBe(true);
    expect(dark(guarded("guardParams={['new']}"))).toBe(false);
  });
});

describe('the drawers of the Hub', () => {
  let all: DirtyDrawer[] = [];
  beforeAll(() => {
    const web = webDrawn('drawerguards', 'in a terminal an open drawer takes every key: no palette opens over it, so no address of its page takes it away');
    const files = new Map<string, string>();
    for (const f of readdirSync(join(SRC, 'pages'), { recursive: true, encoding: 'utf8' })) {
      const p = `pages/${f.split(sep).join('/')}`;
      // A harness mounts a part for the tests alone.
      if (/\/harness[^/]*\.tsx$/.test(p) || !/\.tsx?$/.test(p) || /\.(test|spec|scenario|fixture|d)\.tsx?$/.test(p) || /\/fixtures[^/]*\.tsx?$/.test(p) || !web(p)) continue;
      files.set(p, readFileSync(join(SRC, p), 'utf8'));
    }
    all = dirtyDrawers(files);
  }, 180_000);

  it('are found: the ones known to be opened by the address among them', () => {
    expect(all.length).toBeGreaterThan(60);
    const known = ['pages/mail/parts/Compose.tsx overlay:mail-compose', 'pages/support/parts/NewTicket.tsx overlay:support-new', 'pages/vault/parts/EditDrawer.tsx overlay:vault-edit'];
    expect(all.filter((d) => known.includes(d.key)).map((d) => `${d.key} ${d.opener}`)).toEqual(known.map((k) => `${k} address`));
    // By the page's state, in the open item.
    const inside = { 'pages/computers/parts/Firewall.tsx overlay:computers-firewall-drawer': ['sel'], 'pages/bots/parts/link/KeyAccess.tsx overlay:bots-link-keys-choose': ['sel'], 'pages/programs/parts/EditProgram.tsx overlay:programs-edit': ['sel'] };
    // By the kit's window in the address (useWindow).
    expect(all.find((d) => d.key === 'pages/browsers/StartMany.tsx overlay:browsers-start')).toMatchObject({ opener: 'address', params: ['win'] });
    expect(Object.fromEntries(all.filter((d) => Object.hasOwn(inside, d.key)).map((d) => [d.key, d.held]))).toEqual(inside);
  });

  it('name the search value that opens them or shows the part they stand in, but for the known faults', () => {
    const grown = all.filter((d) => lost(d).length > 0 && !Object.hasOwn(DRAWER_GUARD_DEBT, d.key)).map((d) => `${d.at} (${d.key}): ${lost(d).join(', ')}`);
    expect(grown, "an address of this page without the value takes the drawer and what was typed: name it while there is something to lose, `{...(dirty && !busy ? { guardParams: ['new'] } : {})}` (kit/overlays/Drawer)").toEqual([]);
  });

  it('no known fault is stale: each row is what the scan still finds (a repaired drawer deletes its row)', () => {
    const now = new Map<string, string[]>();
    for (const d of all) if (lost(d).length > 0) now.set(d.key, [...(now.get(d.key) ?? []), lost(d).join(',')]);
    const stale = Object.entries(DRAWER_GUARD_DEBT).filter(([key, left]) => (now.get(key) ?? []).join(' and ') !== left).map(([key, left]) => `${key}: the row says ${left}, the scan finds ${(now.get(key) ?? []).join(' and ') || 'nothing'}`);
    expect(stale, 'rows of app/conformance/drawerGuards.debt.ts that differ from the sources').toEqual([]);
    expect(Object.keys(STAYS).filter((key) => !all.some((d) => d.key === key && unguarded(d).length > 0)), 'rows of STAYS that no drawer needs').toEqual([]);
  });

  it('hold nobody on the page while a write runs, but for those that say why', () => {
    const held = all.filter(holdsOn).map((d) => d.key);
    expect(held.filter((k) => !Object.hasOwn(HOLDS, k)), 'named always, the value also stops a person from leaving while the write runs: name it only while there is something to lose, or give the reason in HOLDS').toEqual([]);
    expect(Object.keys(HOLDS).filter((k) => !held.includes(k)), 'rows of HOLDS that no drawer needs').toEqual([]);
  });

  it('can all be read, but for those that say what opens them', () => {
    const unread = all.filter(dark).map((d) => d.key);
    expect(unread.filter((k) => !Object.hasOwn(UNREAD, k)), 'the scan cannot read what opens this drawer, or what its guard names: write it plainly, or give the reason in UNREAD').toEqual([]);
    expect(Object.keys(UNREAD).filter((k) => !unread.includes(k)), 'rows of UNREAD that no drawer needs').toEqual([]);
  });
});
