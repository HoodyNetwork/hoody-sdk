// Decisions are followed by a single review only when the request can be sent.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fixtureWorld } from '@core';
import { renderPage, screen, userEvent, within } from '@app/testing';
import type * as Data from './data';
import page from './page';
import strings from './strings.en.json';

const rec = vi.hoisted(() => ({ mode: 'real' as 'real' | 'one' | 'empty', calls: [] as { project: string; body: Record<string, unknown> }[] }));
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  return {
    ...real,
    useProjects: () => {
      const q = real.useProjects();
      if (rec.mode === 'one') return { ...q, data: [{ id: 'pA', name: 'Alpha' }] as typeof q.data };
      if (rec.mode === 'empty') return { ...q, data: [] };
      return q;
    },
    useCreate: () => ({ ...real.useCreate(), mutateAsync: (v: { project: string; body: Record<string, unknown> }) => (rec.calls.push(v), Promise.resolve({ outcome: 'done' as const })) }),
  };
});

async function open() {
  await renderPage(page, { path: '/computers' });
  await userEvent.click((await screen.findAllByRole('button', { name: strings['action.get'] }, { timeout: 20000 }))[0] as HTMLElement);
  const d = await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: 20000 });
  if (rec.mode !== 'empty') await within(d).findByRole('group', { name: strings['create.sum.label'] }, { timeout: 20000 });
  return d;
}
const plate = (d: HTMLElement) => within(d).getByRole('group', { name: strings['create.sum.label'] });
const more = (d: HTMLElement) => within(d).getByRole('button', { name: new RegExp(`^${strings['create.more']}`) });
const before = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
const row = (el: Element) => el.closest('[data-sg-row]');
const serverList = (d: HTMLElement) => within(d.querySelector('[data-create-row="server"]') as HTMLElement).getByRole('radiogroup', { name: strings['field.server'] });
const selectedServerText = (d: HTMLElement) => within(serverList(d)).getAllByRole('radio').find((r) => r.getAttribute('aria-checked') === 'true')?.textContent ?? '';

describe('Get a computer: structure', () => {
  beforeEach(() => {
    rec.mode = 'real';
    rec.calls = [];
  });

  it('reads top to bottom: what it starts from, computer details, options and review', async () => {
    const d = await open();
    const from = within(d).getByRole('radiogroup', { name: strings['create.from'] });
    const group = within(d).getByRole('group', { name: strings['create.details'] });
    expect(before(from, group)).toBe(true);
    expect(before(group, more(d))).toBe(true);
    expect(before(more(d), plate(d))).toBe(true);
    // The review is a plain section in the form's flow: never the kit's pinned summary, never docked on the footer.
    expect(plate(d)).toHaveAttribute('data-form-section', 'group');
    expect(plate(d)).not.toHaveAttribute('data-form-docked');
    expect(d.querySelectorAll('[data-create-row="realm"]')).toHaveLength(1);
    // The review repeats the realm it lands in as a fact, never as a second realm row.
    expect(within(plate(d)).getByText(strings['create.realm'])).toBeInTheDocument();
    expect(plate(d).querySelector('[data-create-row]')).toBeNull();
    expect(d.querySelector('[data-create-row="project"]')).toContainElement(d.querySelector('[data-create-row="realm"]'));
    expect(group).toContainElement(within(d).getByRole('textbox', { name: strings['field.name'] }));
    expect(group).toContainElement(within(d).getByRole('radiogroup', { name: strings['create.color'] }));
    expect(group).toContainElement(serverList(d));
    expect(group).toContainElement(within(d).getByRole('button', { name: new RegExp(`${strings['field.project']}$`) }));
    // The fold says what is inside while nothing in it changed.
    expect(more(d)).toHaveTextContent(strings['create.optionsHelp']);
    await userEvent.click(more(d));
    const inside = (['create.g.software', 'create.g.machine', 'create.g.access'] as const).map((k) => within(d).getByRole('heading', { name: strings[k] }));
    // One heading style (the kit group title) everywhere; the ones in the fold share a level, under More options.
    for (const h of inside) expect(h).toHaveAttribute('data-hub-heading');
    expect(new Set(inside.map((h) => h.tagName)).size).toBe(1);
    expect(before(inside[0]!, inside[1]!) && before(inside[1]!, inside[2]!)).toBe(true);
    // Every group has the same frame: the kit card around its rows.
    for (const h of inside) expect(h.closest('section')?.querySelector('[data-setting-group="field"]')).not.toBeNull();
  }, 40000);

  it('every choice is a row of a group, named as before, and its help is read with it', async () => {
    const d = await open();
    const name = within(d).getByRole('textbox', { name: strings['field.name'] });
    const colour = within(d).getByRole('radiogroup', { name: strings['create.color'] });
    const server = serverList(d);
    const project = within(d).getByRole('button', { name: new RegExp(`${strings['field.project']}$`) });
    for (const el of [name, colour, server, project]) {
      expect(row(el)).not.toBeNull();
      expect(el.closest('[data-setting-group="field"]')).not.toBeNull();
    }
    expect(name).toHaveAccessibleDescription(strings['create.suggestedName']);
    expect(within(row(project) as HTMLElement).getByText(strings['create.projectHelp'])).toBeInTheDocument();
    // New project is the Project row's own button, not a link between fields.
    expect(row(within(d).getByRole('button', { name: strings['create.newProject'] }))).toBe(row(project));
    // The swatches offered fit one line; the colour picked at random is one of them.
    expect(within(colour).getAllByRole('radio')).toHaveLength(8);
    expect(within(colour).getAllByRole('radio').filter((r) => (r as HTMLInputElement).checked)).toHaveLength(1);
    await userEvent.click(more(d));
    for (const k of ['create.hoodyKit', 'create.devKit', 'create.ai', 'create.autostart', 'create.ramdisk', 'create.kvm'] as const) expect(row(within(d).getByRole('switch', { name: strings[k] }))).not.toBeNull();
    for (const k of ['create.ssh', 'create.comment'] as const) expect(row(within(d).getByRole('textbox', { name: strings[k] }))).not.toBeNull();
    // One primary action: the footer's.
    expect(d.querySelectorAll('[data-variant="primary"]')).toHaveLength(1);
  }, 40000);

  it('keeps capacity with the server and tucks software inside the review', async () => {
    const d = await open();
    expect(selectedServerText(d)).toContain(strings['card.dedicated_other']);
    expect(row(serverList(d))).toHaveTextContent(strings['create.dedicatedHelp']);
    // The review names the place and size it runs on; the sharing help and the room left stay with the server list.
    expect(plate(d)).toHaveTextContent(strings['card.dedicated_other']);
    expect(plate(d)).not.toHaveTextContent(strings['create.dedicatedHelp']);
    expect(plate(d)).not.toHaveTextContent(/Room for \d+ more|\d+ computers?\b/);
    expect(plate(d)).toHaveTextContent(strings['create.imageFixed']);
    const included = within(plate(d)).getByRole('button', { name: strings['create.sum.comes'] });
    expect(included).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(included);
    expect(plate(d)).toHaveTextContent(strings['program.terminal']);
    expect(plate(d)).toHaveTextContent(strings['create.inc.dev']);
    expect(plate(d)).toHaveTextContent(strings['create.ai']);
    // With the Hoody Kit, the plate has no second line.
    expect(within(plate(d)).queryByText(strings['create.inc.bare'])).toBeNull();
    expect(plate(d).querySelector('[data-verdict-mark]')).toBeNull();
  }, 40000);

  // A new computer always starts; Autostart only decides whether it starts again after its server restarts. So with it
  // off nothing may say that the computer stays stopped, and the switch says what it does.
  it('the plate follows More options: software switched off leaves it, and Autostart off never promises a stopped computer', async () => {
    const d = await open();
    await userEvent.click(more(d));
    await userEvent.click(within(d).getByRole('switch', { name: strings['create.ai'] }));
    await userEvent.click(within(plate(d)).getByRole('button', { name: strings['create.sum.comes'] }));
    expect(within(plate(d)).queryByText(strings['create.ai'])).toBeNull();
    expect(within(plate(d)).getByText(strings['create.inc.dev'])).toBeInTheDocument();
    const autostart = within(d).getByRole('switch', { name: strings['create.autostart'] });
    expect(autostart).toHaveAccessibleDescription(/starts right away.*after its server restarts/);
    await userEvent.click(autostart);
    expect(plate(d)).not.toHaveTextContent(/stopped|until you start/);
    expect(more(d)).toHaveTextContent('2 options changed');
    await userEvent.click(within(d).getByRole('button', { name: strings['create.go'] }));
    await vi.waitFor(() => expect(rec.calls).toHaveLength(1));
    expect(rec.calls[0]!.body).toMatchObject({ ai: false, autostart: false });
  }, 40000);

  // Check the selected server and review against the request for each software configuration.
  it.each([
    ['as filled in', [] as string[]],
    ['with AI, Developer kit and autostart off', ['create.ai', 'create.devKit', 'create.autostart']],
    ['with Hoody Kit off (Developer kit follows it)', ['create.hoodyKit']],
  ])('"You get" equals the request body the press sends: %s', async (_name, off) => {
    const d = await open();
    if (off.length) {
      await userEvent.click(more(d));
      for (const k of off) {
        await userEvent.click(within(d).getByRole('switch', { name: strings[k as keyof typeof strings] }));
        // Turning Hoody Kit off asks first.
        const ask = screen.queryByRole('alertdialog', { name: strings['create.kitOffTitle'] }) ?? screen.queryByRole('dialog', { name: strings['create.kitOffTitle'] });
        if (ask) await userEvent.click(within(ask).getByRole('button', { name: strings['create.kitOffGo'] }));
      }
    }
    const selected = selectedServerText(d);
    await userEvent.click(within(plate(d)).getByRole('button', { name: strings['create.sum.comes'] }));
    const plateText = plate(d).textContent ?? '';
    const hasTerminal = within(plate(d)).queryByText(strings['program.terminal']) !== null;
    const hasDev = within(plate(d)).queryByText(strings['create.inc.dev']) !== null;
    const hasAi = within(plate(d)).queryByText(strings['create.ai']) !== null;
    await userEvent.click(within(d).getByRole('button', { name: strings['create.go'] }));
    await vi.waitFor(() => expect(rec.calls).toHaveLength(1));
    const body = rec.calls[0]!.body;
    const sv = fixtureWorld.servers.find((x) => x.id === body.server_id)!;
    expect(selected).toContain(sv.display_name);
    expect(selected).not.toContain(sv.name);
    expect(selected).toContain(String(sv.cpu));
    expect(plateText).toContain(sv.city.split(',')[0]);
    expect(plateText).toContain(body.name);
    // The software: exactly the kits the body leaves on (Developer kit follows Hoody Kit unless set on its own).
    const hoody = body.hoody_kit !== false;
    const dev = 'dev_kit' in body ? body.dev_kit === true : hoody;
    const ai = body.ai !== false;
    expect(hasTerminal).toBe(hoody);
    expect(hasDev).toBe(dev);
    expect(hasAi).toBe(ai);
    // The start: the body carries the switch, and the plate never says that the computer stays stopped.
    expect(body.autostart === false).toBe(off.includes('create.autostart'));
    expect(plateText).not.toMatch(/stopped|until you start/);
  }, 60000);

  it('a single project is shown and is the one sent', async () => {
    rec.mode = 'one';
    const d = await open();
    expect(within(d).getByRole('button', { name: new RegExp(`${strings['field.project']}$`) })).toHaveTextContent('Alpha');
    await userEvent.click(within(d).getByRole('button', { name: strings['create.go'] }));
    await vi.waitFor(() => expect(rec.calls).toHaveLength(1));
    expect(rec.calls[0]!.project).toBe('pA');
  }, 40000);

  it('an empty project row owns the message, creation button and footer jump', async () => {
    rec.mode = 'empty';
    const d = await open();
    expect(within(d).queryByRole('group', { name: strings['create.sum.label'] })).toBeNull();
    expect(within(d).getAllByText(strings['create.emptyRealm'])).toHaveLength(1);
    const projectRow = d.querySelector('[data-create-row="project"]') as HTMLElement;
    await userEvent.click(await within(d).findByRole('button', { name: strings['create.needProject'] }));
    expect(within(projectRow).getByRole('button', { name: strings['create.newProject'] })).toHaveFocus();
    const go = within(d).getByRole('button', { name: strings['create.go'] });
    expect(go.matches(':disabled, [aria-disabled="true"]')).toBe(true);
    await userEvent.click(go);
    expect(rec.calls).toEqual([]);
  }, 40000);

  it('a copy: the plate names the computer copied, and asks for one while none is picked', async () => {
    const d = await open();
    await userEvent.click(within(within(d).getByRole('radiogroup', { name: strings['create.from'] })).getByRole('radio', { name: new RegExp(`^${strings['create.fromCopy']}`) }));
    expect(within(d).queryByRole('group', { name: strings['create.sum.label'] })).toBeNull();
    expect(within(d).getByRole('button', { name: strings['create.sum.copyPick'] })).toBeInTheDocument();
    const copyList = within(d).getByRole('radiogroup', { name: strings['create.copyFrom'] });
    const first = within(copyList).getAllByRole('radio')[0] as HTMLElement;
    await userEvent.click(first);
    await vi.waitFor(() => expect(plate(d)).toHaveTextContent(strings['create.copyFiles'].split('{{')[0]!));
    expect(plate(d)).not.toHaveTextContent(strings['create.sum.copyPick']);
    // The copy's own fields are rows of The copy group.
    const group = within(d).getByRole('group', { name: strings['create.g.copy'] });
    for (const el of [within(d).getByRole('textbox', { name: strings['field.name'] }), serverList(d)]) {
      expect(group).toContainElement(el);
      expect(row(el)).not.toBeNull();
    }
  }, 40000);
});

describe('Get a computer where the plate scrolls with the form (a phone, a short window)', () => {
  // DOCKED_SCROLLS and the phone query both match; nothing else does.
  const phoneMedia = (q: string) => /width\s*<\s*600px/.test(q);
  beforeEach(() => {
    rec.mode = 'real';
    rec.calls = [];
    vi.stubGlobal('matchMedia', vi.fn((q: string) => ({ matches: phoneMedia(q), media: q, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, onchange: null, dispatchEvent: () => false })));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('the footer says what is missing beside the off button', async () => {
    rec.mode = 'empty';
    const d = await open();
    const why = strings['create.needProject'];
    expect(within(d).getByRole('button', { name: why })).toBeVisible();
    expect(within(d).getByRole('button', { name: strings['create.go'] })).toHaveAccessibleDescription(why);
    expect(rec.calls).toEqual([]);
  }, 40000);

  it('a short window on a wide screen does the same (DOCKED_SCROLLS matches on height alone)', async () => {
    vi.stubGlobal('matchMedia', vi.fn((q: string) => ({ matches: /height\s*<\s*800px/.test(q), media: q, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, onchange: null, dispatchEvent: () => false })));
    rec.mode = 'empty';
    const d = await open();
    expect(within(d).getByRole('button', { name: strings['create.go'] })).toHaveAccessibleDescription(strings['create.needProject']);
  }, 40000);

  it('ready, the footer has no reason line', async () => {
    const d = await open();
    expect(within(d).getByRole('button', { name: strings['create.go'] })).toBeEnabled();
    expect(within(d).getByRole('button', { name: strings['create.go'] })).not.toHaveAttribute('aria-disabled', 'true');
  }, 40000);
});
