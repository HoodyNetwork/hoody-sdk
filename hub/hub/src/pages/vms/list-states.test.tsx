// Vitest: the list screen's states in the browser, and the rules behind them.
//  1. Access rules that keep the Hub out (401, 403) are their own state, never "cannot reach".
//  2. A server that does not allow VMs offers no New VM; the empty list says why.
//  3. Every gate says its reason once (the notice, no action there) and its next step once (the list's place).
//  4. A running VM that stopped answering says so in the table; a fact not read is a dash; a search that hides rows
//     counts "0 of 17 VMs"; a row's Remove says the verb alone.
//  5. A download is named by its site and image file; a link's other parts are never shown.
//  6. "KVM on computers" has no list place: there the notice keeps its way out. A healthy list draws no empty notices
//     box above the table. The refusal reads right in Italian and Turkish.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { FX, requestLog } from './fixtures';
import { hostFactsOf, hostState, refusedRead, vmsNotAllowed, type FactsRead } from './logic';
import { linkFile, linkPlace, shortSha } from './images-logic';
import page from './page';
import { interpolate } from '@kit';
import stateStrings from '@kit/states/strings.en.json';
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
    const blocked = await waitFor(() => { const b = document.querySelector('#vms-blocked') as HTMLElement | null; expect(b).not.toBeNull(); return b!; }, WAIT);
    expect(within(blocked).getByText(say('blocked.refused.title', ATLAS))).toBeInTheDocument();
    expect(within(blocked).getByText(strings['blocked.refused.body'])).toBeInTheDocument();
    expect(within(blocked).getByRole('button', { name: strings['blocked.check.name'] })).toBeInTheDocument();
    expect(screen.queryByText(say('st.unreachable', ATLAS))).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it.each(['unreachable', 'computer-stopped', 'shared', 'blocked'])('%s: the list\'s place carries the reason and next step once', async (state) => {
    await renderPage(page, { state });
    const blocked = await waitFor(() => { const b = document.querySelector('#vms-blocked') as HTMLElement | null; expect(b).not.toBeNull(); return b!; }, WAIT);
    const actions = (root: ParentNode) => [...root.querySelectorAll('button, a[href]')].map((x) => x.textContent?.trim() ?? '');
    const nexts = [strings['st.check'], strings['st.openComputers'], strings['st.shared.action']];
    expect(actions(blocked).some((a) => nexts.includes(a))).toBe(true);
    // Outside the list's place none of these steps is offered again.
    const rest = [...document.querySelectorAll('button, a[href]')].filter((x) => !blocked.contains(x)).map((x) => x.textContent?.trim() ?? '');
    expect(rest.filter((a) => nexts.includes(a))).toEqual([]);
  });

  it.each([['/vms', '#vms-blocked'], ['/vms?view=images', '#vms-images-blocked']])('%s refused by the access rules: the notice above says the reason with its Details, and no action', async (path, place) => {
    await renderPage(page, { state: 'blocked', path });
    const blocked = await waitFor(() => { const b = document.querySelector(place) as HTMLElement | null; expect(b).not.toBeNull(); return b!; }, WAIT);
    const reason = await screen.findByText(say('st.refused', ATLAS), { exact: false }, WAIT);
    expect(blocked.contains(reason)).toBe(false);
    const details = screen.getAllByRole('button', { name: stateStrings['err.details'] });
    expect(details.some((d) => !blocked.contains(d))).toBe(true);
    const nexts = [strings['st.check'], strings['st.openComputers'], strings['st.shared.action']];
    const rest = [...document.querySelectorAll('button, a[href]')].filter((x) => !blocked.contains(x)).map((x) => x.textContent?.trim() ?? '');
    expect(rest.filter((x) => nexts.includes(x))).toEqual([]);
  });

  it('a server that does not allow VMs: no New VM anywhere, and the empty list says why', async () => {
    await renderPage(page, { state: 'server-no' });
    expect(await screen.findByText(strings['list.empty.notAllowed'], undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['create.open'] })).toBeNull();
    expect(screen.queryByText(interpolate(strings['list.empty.body'], ATLAS))).toBeNull();
    // The words name support, so the one button goes there: this server is rented already, another one is no answer.
    expect(screen.getByRole('link', { name: 'Contact support' })).toHaveAttribute('href', expect.stringMatching(/\/support\?new=1$/));
    expect(screen.queryByRole('link', { name: strings['st.shared.action'] })).toBeNull();
  });

  it('KVM not usable inside: folded into the KVM row with Open Computers', async () => {
    await renderPage(page, { state: 'kvm-not-inside' });
    const room = document.querySelector('#vms-computer') as HTMLElement;
    expect(await within(room).findByText(strings['host.note.notInsidePlain'], undefined, WAIT)).toBeInTheDocument();
    expect(within(room).getByRole('link', { name: strings['st.openComputers'] })).toBeInTheDocument();
  });

  it('a server kind not checked: folded into the KVM row with Check again', async () => {
    await renderPage(page, { state: 'kind-not-known' });
    const room = document.querySelector('#vms-computer') as HTMLElement;
    expect(await within(room).findByText(strings['host.note.kindUnknown'], undefined, WAIT)).toBeInTheDocument();
    expect(within(room).getByRole('button', { name: strings['st.check'] })).toBeInTheDocument();
  });

  it('the table: a stalled VM says Not answering, a VM not created offers Remove in its row menu', async () => {
    await renderPage(page, { path: '/vms' });
    const table = await screen.findByRole('table', { name: say('list.label', ATLAS) }, WAIT);
    const row = (vm: string) => within(table).getByText(vm).closest('tr') as HTMLElement;
    await waitFor(() => expect(within(row('stuck')).getByText(strings['state.stalled'])).toBeInTheDocument(), WAIT);
    expect(within(row('stuck')).queryByText(strings['state.running'])).toBeNull();
    expect(within(row('web-1')).getByText(strings['state.running'])).toBeInTheDocument();
    // Remove sits inside the row's ⋯ menu.
    await userEvent.click(within(row('import-1')).getByRole('button', { name: 'Row actions' }));
    expect(await screen.findByRole('menuitem', { name: new RegExp(`^${say('delete.remove.named', { vm: 'import-1' })}`) }, WAIT)).toBeInTheDocument();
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
    ['unreachable', 'button', 'blocked.check.name'],
    ['computer-stopped', 'link', 'st.openComputers'],
  ] as const)('KVM on each computer, %s: a window over the page, which keeps its one way out under it', async (state, role, actKey) => {
    await renderPage(page, { state, path: '/vms?view=kvm' });
    const over = await screen.findByRole('dialog', { name: strings['view.kvm'] }, WAIT);
    expect(await within(over).findByRole('list', { name: strings['kvm.tab.label'] }, WAIT)).toBeInTheDocument();
    const blocked = await waitFor(() => { const b = document.querySelector('#vms-blocked') as HTMLElement | null; expect(b).not.toBeNull(); return b!; }, WAIT);
    // The page under the window is out of reach for a screen reader until it closes.
    expect(within(blocked).getAllByRole(role, { name: strings[actKey], hidden: true })).toHaveLength(1);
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
