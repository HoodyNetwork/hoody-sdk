// Vitest: on a Computers card the access reads as a state, as Running beside it: a kit status pill (StatusToggle with no
// pressed state) in its state's tone, never a secondary Button with an end chevron. It stays one focusable button that
// opens the access popover. With no access rules the pill is in the warning tone, and the popover says what an open
// computer asks of you (trust every device and network that sees its address, DNS included) and offers Set access rules.
import { describe, expect, it, vi } from 'vitest';
import { render, screen, userEvent, within } from '@app/testing';
import { interpolate } from '@kit';
import { rulesFrom } from './parts/access.logic';
import { ReplaceConfirm } from './parts/AccessReplace';
import { WhoList } from './parts/AccessSites';
import drawer from './parts/AccessDrawer.strings.en.json';
import { AccessLock } from './parts/Bits';
import { computers } from './fixtures';
import { access } from './logic';
import strings from './strings.en.json';

const base = computers[0]!;
const open = { ...base, proxy_permissions_scope: 'none', has_proxy_permissions: false, name: 'cedar' } as typeof base;
const ruled = { ...base, proxy_permissions_scope: 'computer', has_proxy_permissions: true, name: 'cedar' } as typeof base;
const openName = interpolate(strings['access.aria'], { name: 'cedar', state: strings['access.open'] });

// An access rule may name a program by the proxy's short name (`n` is Notifications, `t` the terminal): the rules shown say
// the program's word, and the rules as read keep what was written.
describe('a rule by a short name', () => {
  it('is shown as the program it is, and stays as written', () => {
    const password = { type: 'password', password: 'x' };
    const rules = rulesFrom({ data: { project: 'p', computer: 'c', file_version: 1, default: 'deny', groups: { team: password, ops: password }, permissions: { team: { n: true }, ops: { notifications: true, t: true } } } })!;
    expect(rules.grants.map((g) => g.programs.map((p) => p.program))).toEqual([['n'], ['notifications', 't']]);
    const text = render(<WhoList rules={rules} label="Rules" />).container.textContent ?? '';
    const all = (program: 'notifications' | 'terminal'): string => drawer[`acc.p.prog.${program}`];
    expect(text.split(all('notifications'))).toHaveLength(3);
    expect(text).toContain(all('terminal'));
  });
});

// A range ending in /0 is every address: the rows never show it as "Connections from 10.0.0.0/0".
describe('a rule that lets every address in', () => {
  it('says Everyone, alone and as one of several sign-ins', () => {
    const wide = { type: 'ip', range: '10.0.0.0/0' };
    const rules = rulesFrom({ data: { project: 'p', computer: 'c', file_version: 1, default: 'deny', groups: { office: wide, team: [{ type: 'password', password: 'x' }, wide] }, permissions: { office: { http: [8080] }, team: { terminal: true } } } })!;
    const text = render(<WhoList rules={rules} label="Rules" />).container.textContent ?? '';
    expect(text.split(drawer['acc.who.everyone'])).toHaveLength(3);
    expect(text).not.toContain('10.0.0.0');
  });

  it('an IPv6 range lets nobody in at the proxy: shown as written, never Everyone', () => {
    const rules = rulesFrom({ data: { project: 'p', computer: 'c', file_version: 1, default: 'deny', groups: { six: { type: 'ip', range: '::/0' } }, permissions: { six: { http: [8080] } } } })!;
    const text = render(<WhoList rules={rules} label="Rules" />).container.textContent ?? '';
    expect(text).not.toContain(drawer['acc.who.everyone']);
    expect(text).toContain('::/0');
  });
});

// The API judges rules more strictly than it once did, and spares only the stored ones: what it may not take back is said
// before they are replaced.
describe('the question before replacing rules', () => {
  const password = { type: 'password', password: 'x' };
  const ask = (groups: Record<string, unknown>, permissions: Record<string, unknown>, hooks: Record<string, unknown> = {}) => {
    const before = rulesFrom({ data: { project: 'p', computer: 'c', file_version: 1, default: 'deny', groups, permissions, hooks } })!;
    const shown = render(<ReplaceConfirm ask={{ before, body: { groups: {}, permissions: {}, default: 'deny' }, lines: [] }} name="cedar" project={false} me={null} onClose={() => undefined} onConfirm={() => undefined} />);
    const text = screen.getByRole('alertdialog').textContent ?? '';
    shown.unmount();
    return text.includes(drawer['acc.rep.mayRefuse']);
  };
  it('says that the API may refuse them later only where something in them is a sign of it', () => {
    expect(ask({ team: password }, { team: { terminal: true } })).toBe(false);
    expect(ask({ team: password }, { team: { terminal: true } }, { terminal: [{ id: 'h' }] })).toBe(true);
    expect(ask({ team: { type: 'jwt', secret: 'x' } }, { team: { terminal: true } })).toBe(true);
    expect(ask({ team: [password, { type: 'ip', range: '203.0.113.7/32' }] }, { team: { terminal: true } })).toBe(true);
    expect(ask({ team: password }, { team: { t: true } })).toBe(true);
  });
});

describe('computers card: the access is a status pill', () => {
  it('no rules: one button named by its state, drawn as the kit status pill in the warning tone, no chevron button', () => {
    expect(access(open).state).toBe('open');
    render(<AccessLock computer={open} worded onView={() => undefined} />);
    const b = screen.getByRole('button', { name: openName });
    // The kit's pressable pill (StatusToggle), not a kit Button: no button variant, no aria-pressed (it is no switch).
    expect(b.hasAttribute('data-status-pill-press')).toBe(true);
    expect(b.hasAttribute('data-variant')).toBe(false);
    expect(b.hasAttribute('aria-pressed')).toBe(false);
    // The pill inside carries the warning tone of the kit's tone map, and shows the state's word.
    const pill = b.firstElementChild as HTMLElement;
    expect(pill.className).toMatch(/\bpill\b/);
    expect(pill.className).toMatch(/\bwarn\b/);
    expect(b.textContent).toBe(strings['access.short.open']);
    expect(strings['access.short.open']).not.toMatch(/shared/i);
  });

  it('rules set: the same pill, neutral, never the warning tone', () => {
    render(<AccessLock computer={ruled} worded onView={() => undefined} />);
    const b = screen.getByRole('button', { name: interpolate(strings['access.aria'], { name: 'cedar', state: strings['access.set'] }) });
    expect(b.hasAttribute('data-status-pill-press')).toBe(true);
    const pill = b.firstElementChild as HTMLElement;
    expect(pill.className).toMatch(/\bneutral\b/);
    expect(pill.className).not.toMatch(/\bwarn\b/);
  });

  it('a click opens the explanation: trust, DNS, and Set access rules opens the rules', async () => {
    const onView = vi.fn();
    render(<AccessLock computer={open} worded onView={onView} />);
    await userEvent.click(screen.getByRole('button', { name: openName }));
    const pop = await screen.findByRole('dialog', { name: strings['access.title'] });
    expect(pop).toHaveTextContent(strings['access.open']);
    const body = interpolate(strings['access.open.body'], { name: 'cedar' });
    expect(pop).toHaveTextContent(body);
    expect(body).toMatch(/\btrust\b/);
    expect(body).toMatch(/\bDNS\b/);
    expect(body).toMatch(/\bcedar\b/);
    await userEvent.click(within(pop).getByRole('button', { name: strings['access.setRules'] }));
    expect(onView).toHaveBeenCalledTimes(1);
  });

  it('the keyboard reaches it: Tab focuses the pill and Enter opens the same explanation', async () => {
    render(<AccessLock computer={open} worded onView={() => undefined} />);
    await userEvent.tab();
    expect(screen.getByRole('button', { name: openName })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    const pop = await screen.findByRole('dialog', { name: strings['access.title'] });
    expect(within(pop).getByRole('button', { name: strings['access.setRules'] })).toBeInTheDocument();
  });

  it('rules set keep View access rules', async () => {
    render(<AccessLock computer={ruled} worded onView={() => undefined} />);
    await userEvent.click(screen.getByRole('button', { name: interpolate(strings['access.aria'], { name: 'cedar', state: strings['access.set'] }) }));
    const pop = await screen.findByRole('dialog', { name: strings['access.title'] });
    expect(within(pop).getByRole('button', { name: strings['access.view'] })).toBeInTheDocument();
    expect(within(pop).queryByRole('button', { name: strings['access.setRules'] })).toBeNull();
  });

  it('every language keeps the open body whole: its {{name}} slot, and DNS by name', async () => {
    const langs = import.meta.glob<{ default: Record<string, string> }>('./strings.*.json', { eager: true });
    const tags = Object.keys(langs);
    expect(tags.length).toBe(12);
    for (const [file, m] of Object.entries(langs)) {
      const v = m.default['access.open.body'] ?? '';
      expect(v, file).toContain('{{name}}');
      expect(v, file).toContain('DNS');
      expect(m.default['access.setRules'], file).toBeTruthy();
      expect(m.default['access.short.open'], file).toBe(m.default['access.open']);
    }
  });
});
