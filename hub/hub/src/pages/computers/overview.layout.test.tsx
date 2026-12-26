// The Overview's structure: Status and usage plate first, then Open on, then its groups in reading order (On <name>,
// Features, Access, Where it runs, Details); every value comes from the computer's row.
import { describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { interpolate } from '@kit';
import page from './page';
import strings from './strings.en.json';

const after = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
const sectionOf = (name: string) => screen.getByRole('heading', { name }).closest('section') as HTMLElement;
const valueOf = (scope: HTMLElement, label: string) => within(scope).getByText(label, { selector: 'dt' }).nextElementSibling as HTMLElement;

describe('computers: Overview layout', () => {
  it('Status and usage, Open on, On <name>, Features, Access, Where it runs, Details, in that reading order', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    const status = await screen.findByRole('heading', { name: strings['ov.status'] }, { timeout: 8000 });
    const order = [interpolate(strings['uses.title'], { name: 'atlas' }), interpolate(strings['on.title'], { name: 'atlas' }), strings['feat.title'], strings['fact.access'], strings['ov.where'], strings['facts.title']].map((n) =>
      screen.getByRole('heading', { name: n }),
    );
    let prev: Element = status;
    for (const h of order) {
      expect(after(prev, h)).toBe(true);
      prev = h;
    }
    // No "Also:" line any more: the other pages are rows of a section.
    expect(screen.queryByText(/^Also:/)).toBeNull();
  }, 40000);

  it('opens desktop 1 from the Desktop tile', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    const desktop = await screen.findByRole('button', { name: /^Desktop New tab/ });
    // What it opens is said to a screen reader; no tooltip that only a mouse would show.
    expect(desktop).toHaveAccessibleDescription(strings['use.screen.body']);
    expect(desktop).not.toHaveAttribute('title');
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    try {
      await userEvent.click(desktop);
      const href = open.mock.calls[0]?.[0];
      expect(typeof href).toBe('string');
      expect(new URL(String(href)).hostname).toMatch(/-desktop-1\./);
    } finally {
      open.mockRestore();
    }
  });

  it('each section holds its facts: state and size in Status, access and SSH key in Access, server and realms in Where it runs', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    await screen.findByRole('heading', { name: strings['ov.status'] }, { timeout: 8000 });
    const status = screen.getByRole('group', { name: strings['ov.status'] });
    expect(status).toHaveAttribute('id', 'status');
    expect(within(status).getByText(strings['ov.state'], { selector: 'dt' })).toBeInTheDocument();
    // A whole machine: the number large, "dedicated cores" the quiet line under it.
    expect(valueOf(status, strings['ov.cpu'])).toHaveTextContent(/^4$/);
    expect(valueOf(status, strings['ov.cpu']).nextElementSibling).toHaveTextContent(strings['card.dedicated_other']);
    // The disk limit is the server's specs.disk_gb (n12: 200 GB), shown as stored, never a guess.
    expect(valueOf(status, strings['ov.disk'])).toHaveTextContent('200 GB');
    expect(valueOf(status, strings['ov.sshCommand'])).toHaveTextContent('ssh atlas.ssh.cloud.example');
    const access = sectionOf(strings['fact.access']);
    expect(within(access).getByText(strings['ov.who'], { selector: 'dt' })).toBeInTheDocument();
    expect(within(access).getByText(strings['ssh.fact.key'], { selector: 'dt' })).toBeInTheDocument();
    const where = sectionOf(strings['ov.where']);
    for (const label of [strings['fact.server'], strings['fact.project'], strings['fact.realms'], strings['ov.location']]) expect(within(where).getByText(label, { selector: 'dt' })).toBeInTheDocument();
    // n12 is a whole machine with a rental: its kind and the date it is paid until.
    expect(valueOf(where, strings['ov.kind'])).toHaveTextContent(strings['ov.kind.metal']);
    // Paid until, or Was paid until once that day has passed (the fixture rental's day is fixed, the clock is not).
    expect(within(where).getByText((_, el) => el?.tagName === 'DT' && [strings['ov.paidUntil'], strings['ov.paidUntil.passed']].includes(el.textContent ?? ''))).toBeInTheDocument();
    const details = sectionOf(strings['facts.title']);
    for (const label of [strings['fact.computer'], strings['fact.image'], strings['fact.created']]) expect(within(details).getByText(label, { selector: 'dt' })).toBeInTheDocument();
    // The features are rows of their own section, never a sentence in Details.
    expect(within(details).queryByText(/Turned on/)).toBeNull();
    const features = sectionOf(strings['feat.title']);
    for (const id of ['hoody_kit', 'dev_kit', 'ai', 'ramdisk', 'autostart', 'kvm'] as const) expect(within(features).getByText(strings[`feat.${id}`])).toBeInTheDocument();
  }, 40000);
});
