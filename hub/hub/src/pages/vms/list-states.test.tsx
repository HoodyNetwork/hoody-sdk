// Vitest: the list screen's states in the browser, and the rules behind them.
//  1. Access rules that keep the Hub out (401, 403) are their own state, never "cannot reach".
//  2. A server that does not allow VMs offers no New VM; the empty list says why.
//  3. Every gate says its reason once (the notice, no action there) and its next step once (the list's place).
//  4. A running VM that stopped answering says so in the table; a fact not read is a dash; a search that hides rows
//     counts "0 of 17 VMs"; a row's Remove says the verb alone.
//  5. A download is named by its site and image file; a link's other parts are never shown.
//  6. "KVM on computers" has no list place: there the notice keeps its way out. A healthy list draws no empty notices
//     box above the table. The refusal reads right in Italian and Turkish.
import { renderPage, screen, waitFor, within } from '@app/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { FX, requestLog } from './fixtures';
import { hostFactsOf, hostState, refusedRead, vmsNotAllowed, type FactsRead } from './logic';
import { linkFile, linkPlace, shortSha } from './images-logic';
import page from './page';
import strings from './strings.en.json';
import it_ from './strings.it.json';
import tr_ from './strings.tr.json';

const WAIT = { timeout: 10000 };
const say = (key: keyof typeof strings, vars: Record<string, string | number> = {}): string =>
  Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, String(v)), strings[key]);
const ATLAS = { name: 'atlas' };
const factsOf = (row: Record<string, unknown>): FactsRead => {
  const f = hostFactsOf(row, 'running', 'bare_metal');
  return f ? { kind: 'ok', facts: f } : { kind: 'unknown' };
};

beforeEach(() => { requestLog.length = 0; });

describe('the rules', () => {
  it('a 401 or 403 is the access rules keeping the Hub out; any other failure is not', () => {
    expect(refusedRead({ status: 403 })).toBe(true);
    expect(refusedRead({ status: 401 })).toBe(true);
    for (const e of [{ status: 404 }, { status: 500 }, {}, null, undefined, 'x']) expect(refusedRead(e)).toBe(false);
    expect(hostState(true, factsOf(FX.COMPUTERS.bareMetal), { kind: 'refused' })).toEqual({ kind: 'refused' });
    expect(hostState(true, factsOf(FX.COMPUTERS.bareMetal), { kind: 'failed' })).toEqual({ kind: 'unreachable' });
  });

  it('VMs are not allowed only on bare metal that refuses them while KVM is not on', () => {
    expect(vmsNotAllowed({ kind: 'bare_metal', kvmSupported: false, kvm: false })).toBe(true);
    expect(vmsNotAllowed({ kind: 'bare_metal', kvmSupported: false, kvm: null })).toBe(true);
    expect(vmsNotAllowed({ kind: 'bare_metal', kvmSupported: false, kvm: true })).toBe(false);
    expect(vmsNotAllowed({ kind: 'bare_metal', kvmSupported: null, kvm: false })).toBe(false);
    expect(vmsNotAllowed({ kind: 'bare_metal', kvmSupported: true, kvm: false })).toBe(false);
    expect(vmsNotAllowed({ kind: 'shared', kvmSupported: false, kvm: false })).toBe(false);
  });

  it('a download shows its site and image file, never the rest of the link', () => {
    expect(linkFile('https://a.example/x/y/debian-13.iso?key=secret#z')).toBe('debian-13.iso');
    expect(linkFile('https://a.example/win11.img.xz')).toBe('win11.img.xz');
    expect(linkFile('https://a.example/get?file=x.iso')).toBe('');
    expect(linkFile('https://a.example/download/abc')).toBe('');
    expect(linkFile('https://a.example/a%20b.iso')).toBe('');
    expect(linkFile('https://a.example/%E0%A4%A.iso')).toBe('');
    expect(linkFile('ftp://a.example/x.iso')).toBe('');
    expect(linkPlace('https://a.example/x/y/debian-13.iso?key=secret')).toBe('a.example/…/debian-13.iso');
    expect(linkPlace('https://a.example/debian-13.iso')).toBe('a.example/debian-13.iso');
    expect(linkPlace('https://a.example/get?file=x.iso')).toBe('a.example');
    expect(linkPlace('nope')).toBe('');
  });

  it('a short image identity says it goes on', () => {
    expect(shortSha('a'.repeat(64))).toBe(`${'a'.repeat(12)}…`);
  });
});

describe('the page', () => {
  it('blocked by the computer\'s access rules: said as such, where the rules are set, with Check again, never "cannot reach"', async () => {
    await renderPage(page, { state: 'blocked' });
    expect(await screen.findByText(say('st.refused', ATLAS), undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByText(say('st.unreachable', ATLAS))).toBeNull();
    const blocked = document.querySelector('#vms-blocked') as HTMLElement;
    expect(within(blocked).getByText(say('blocked.refused.title', ATLAS))).toBeInTheDocument();
    expect(within(blocked).getByText(strings['blocked.refused.body'])).toBeInTheDocument();
    expect(within(blocked).getByRole('button', { name: strings['blocked.check.name'] })).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it.each(['unreachable', 'computer-stopped', 'shared', 'blocked'])('%s: the notice carries the reason and no action; the list\'s place carries the next step', async (state) => {
    await renderPage(page, { state });
    const blocked = await waitFor(() => { const b = document.querySelector('#vms-blocked') as HTMLElement | null; expect(b).not.toBeNull(); return b!; }, WAIT);
    const actions = (root: ParentNode) => [...root.querySelectorAll('button, a[href]')].map((x) => x.textContent?.trim() ?? '');
    const nexts = [strings['st.check'], strings['st.openComputers'], strings['st.shared.action']];
    expect(actions(blocked).some((a) => nexts.includes(a))).toBe(true);
    // Outside the list's place (the notice included) none of these steps is offered again.
    const rest = [...document.querySelectorAll('button, a[href]')].filter((x) => !blocked.contains(x)).map((x) => x.textContent?.trim() ?? '');
    expect(rest.filter((a) => nexts.includes(a))).toEqual([]);
  });

  it('a server that does not allow VMs: no New VM anywhere, and the empty list says why', async () => {
    await renderPage(page, { state: 'server-no' });
    expect(await screen.findByText(strings['list.empty.notAllowed'], undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['create.open'] })).toBeNull();
    expect(screen.queryByText(strings['list.empty.body'])).toBeNull();
  });

  it('KVM not usable inside: a warning with Open Computers, not the switch\'s help', async () => {
    await renderPage(page, { state: 'kvm-not-inside' });
    const room = document.querySelector('#vms-computer') as HTMLElement;
    const note = await within(room).findByText(strings['host.note.notInside'], undefined, WAIT);
    expect(note.closest('[role="alert"], [role="status"]')).not.toBeNull();
    expect(within(room).getByRole('link', { name: strings['st.openComputers'] })).toBeInTheDocument();
    const kvm = screen.queryByRole('switch', { name: strings['kvm.switch'] });
    if (kvm) expect(kvm).not.toHaveAccessibleDescription(strings['host.note.notInside']);
  });

  it('a server kind not checked: a warning with Check again', async () => {
    await renderPage(page, { state: 'kind-not-known' });
    const room = document.querySelector('#vms-computer') as HTMLElement;
    expect(await within(room).findByText(strings['host.note.kindUnknown'], undefined, WAIT)).toBeInTheDocument();
    expect(within(room).getByRole('button', { name: strings['st.check'] })).toBeInTheDocument();
  });

  it('the table: a stalled VM says Not answering, a VM not created says Remove, a search that hides all counts 0 of 17', async () => {
    await renderPage(page, { path: '/vms' });
    const table = await screen.findByRole('table', { name: say('list.label', ATLAS) }, WAIT);
    const row = (vm: string) => within(table).getByText(vm).closest('tr') as HTMLElement;
    await waitFor(() => expect(within(row('stuck')).getByText(strings['state.stalled'])).toBeInTheDocument(), WAIT);
    expect(within(row('stuck')).queryByText(strings['state.running'])).toBeNull();
    expect(within(row('web-1')).getByText(strings['state.running'])).toBeInTheDocument();
    expect(within(row('import-1')).getByText(strings['delete.remove.go'])).toBeInTheDocument();
    expect(within(row('import-1')).queryByText(strings['delete.remove'])).toBeNull();
  });

  it('no match: the count says 0 of all the VMs', async () => {
    await renderPage(page, { path: '/vms?q=zzzz' });
    expect(await screen.findByText(say('list.countOf', { shown: 0, total: say('list.count_other', { count: 17 }) }), undefined, WAIT)).toBeInTheDocument();
  });

  it('a VM with no settings read shows a dash in its fact cells', async () => {
    await renderPage(page, { state: 'power-nospec' });
    const table = await screen.findByRole('table', { name: say('list.label', ATLAS) }, WAIT);
    const tr = (await within(table).findByText('web-1', undefined, WAIT)).closest('tr') as HTMLElement;
    await waitFor(() => expect(within(tr).getAllByText('—').length).toBeGreaterThanOrEqual(3), WAIT);
  });
});

describe('the KVM view, the notices and the words', () => {
  it.each([
    ['unreachable', 'st.unreachable', 'button', 'st.check'],
    ['computer-stopped', 'st.stopped', 'link', 'st.openComputers'],
  ] as const)('KVM view, %s: the notice keeps its way out (no list place there)', async (state, textKey, role, actKey) => {
    await renderPage(page, { state, path: '/vms?view=kvm' });
    expect(await screen.findByText(say(textKey, ATLAS), undefined, WAIT)).toBeInTheDocument();
    expect(document.querySelector('#vms-blocked')).toBeNull();
    expect(screen.getAllByRole(role, { name: strings[actKey] }).length).toBe(1);
  });

  it('a healthy VM list: the table frame is the first thing in the section, no empty notices box', async () => {
    await renderPage(page, { state: 'power-ok', path: '/vms' });
    const frame = await waitFor(() => { const f = document.querySelector('#vms-list [data-table-frame]'); expect(f).not.toBeNull(); return f as HTMLElement; }, WAIT);
    expect(frame.parentElement!.firstElementChild).toBe(frame);
  });

  it('the refusal in Italian takes "l\'Hub", and in Turkish the polite form and the file\'s word for images', () => {
    const keys = ['st.refused', 'blocked.refused.title', 'blocked.images.refused.title', 'blocked.refused.body'] as const;
    for (const k of keys) expect(it_[k]).not.toMatch(/\b(il|al) Hub\b/);
    for (const k of keys) expect(tr_[k]).not.toMatch(/\b(izin ver|kontrol et)\.|imaj|Hub’/);
  });
});
