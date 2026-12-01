// Get a computer's structure: what it starts from, a plate that says what you get (and the one thing missing, when
// something is), one framed group whose rows hold every required choice, then More options with its own framed groups.
// The plate follows the form: the server and the software named there are the ones the create will use, and the size
// is that server's. A project is always shown, also when the list holds one; with none, the plate says so and the
// Project row offers New project.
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
  return screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: 20000 });
}
const plate = (d: HTMLElement) => within(d).getByRole('group', { name: strings['create.sum.label'] });
/** A fact of the plate, by its label: the text of its value. */
const fact = (d: HTMLElement, label: string) => within(plate(d)).getByText(label, { selector: 'dt' }).parentElement!.querySelector('dd')!.textContent ?? '';
const more = (d: HTMLElement) => within(d).getByRole('button', { name: new RegExp(`^${strings['create.more']}`) });
const before = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
const row = (el: Element) => el.closest('[data-sg-row]');

describe('Get a computer: structure', () => {
  beforeEach(() => {
    rec.mode = 'real';
    rec.calls = [];
  });

  it('reads top to bottom: what it starts from, the computer, more options, then what you get as its closing section; one heading style', async () => {
    const d = await open();
    const from = within(d).getByRole('radiogroup', { name: strings['create.from'] });
    const computer = within(d).getByRole('heading', { name: strings['create.g.computer'] });
    expect(before(from, computer)).toBe(true);
    expect(before(computer, more(d))).toBe(true);
    expect(before(more(d), plate(d))).toBe(true);
    // The plate is the form's closing section, docked on the footer, with every fact under its label.
    const section = plate(d).closest('[data-form-section]');
    expect(section).toHaveAttribute('data-form-section', 'summary');
    expect(section!.className).toMatch(/docked/);
    expect(within(plate(d)).getAllByRole('term').map((x) => x.textContent)).toEqual([strings['create.sum.size'], strings['create.image'], strings['create.g.software']]);
    // The heading names the one group that holds every required choice.
    const group = within(d).getByRole('group', { name: strings['create.g.computer'] });
    expect(group).toContainElement(within(d).getByRole('textbox', { name: strings['field.name'] }));
    expect(group).toContainElement(within(d).getByRole('button', { name: new RegExp(`${strings['field.server']}$`) }));
    expect(group).toContainElement(within(d).getByRole('button', { name: new RegExp(`${strings['field.project']}$`) }));
    // The colour is no required choice: it waits in More options.
    expect(within(d).queryByRole('radiogroup', { name: strings['create.color'] })).toBeNull();
    // The fold says what is inside while nothing in it changed.
    expect(more(d)).toHaveTextContent(strings['create.moreWhat']);
    await userEvent.click(more(d));
    const inside = (['create.g.look', 'create.g.software', 'create.g.machine', 'create.g.access'] as const).map((k) => within(d).getByRole('heading', { name: strings[k] }));
    // One heading style (the kit group title) everywhere; the ones in the fold share a level, under More options.
    for (const h of [computer, ...inside]) expect(h).toHaveAttribute('data-hub-heading');
    expect(new Set(inside.map((h) => h.tagName)).size).toBe(1);
    expect(before(inside[0]!, inside[1]!) && before(inside[1]!, inside[2]!) && before(inside[2]!, inside[3]!)).toBe(true);
    // Every group has the same frame: the kit card around its rows.
    for (const h of [computer, ...inside]) expect(h.closest('section')?.querySelector('[data-setting-group="field"]')).not.toBeNull();
  }, 40000);

  it('every choice is a row of a group, named as before, and its help is read with it', async () => {
    const d = await open();
    const name = within(d).getByRole('textbox', { name: strings['field.name'] });
    const server = within(d).getByRole('button', { name: new RegExp(`${strings['field.server']}$`) });
    const project = within(d).getByRole('button', { name: new RegExp(`${strings['field.project']}$`) });
    for (const el of [name, server, project]) {
      expect(row(el)).not.toBeNull();
      expect(el.closest('[data-setting-group="field"]')).not.toBeNull();
    }
    expect(name).toHaveAccessibleDescription(strings['create.nameHelp']);
    expect(within(row(project) as HTMLElement).getByText(strings['create.projectHelp'])).toBeInTheDocument();
    // New project is the Project row's own button, not a link between fields.
    expect(row(within(d).getByRole('button', { name: strings['create.newProject'] }))).toBe(row(project));
    await userEvent.click(more(d));
    const colour = within(d).getByRole('radiogroup', { name: strings['create.color'] });
    expect(row(colour)).not.toBeNull();
    // The swatches offered fit one line; the colour picked at random is one of them.
    expect(within(colour).getAllByRole('radio')).toHaveLength(8);
    expect(within(colour).getAllByRole('radio').filter((r) => (r as HTMLInputElement).checked)).toHaveLength(1);
    for (const k of ['create.hoodyKit', 'create.devKit', 'create.ai', 'create.autostart', 'create.ramdisk', 'create.kvm'] as const) expect(row(within(d).getByRole('switch', { name: strings[k] }))).not.toBeNull();
    for (const k of ['create.ssh', 'create.comment'] as const) expect(row(within(d).getByRole('textbox', { name: strings[k] }))).not.toBeNull();
    // One primary action: the footer's.
    expect(d.querySelectorAll('[data-variant="primary"]')).toHaveLength(1);
  }, 40000);

  it('the plate says what the form does not ask: the size the server gives it, the system and the software', async () => {
    const d = await open();
    const server = within(d).getByRole('button', { name: new RegExp(`${strings['field.server']}$`) }).textContent ?? '';
    const sentence = plate(d).querySelector('p')!.textContent ?? '';
    expect(sentence).toMatch(/^A new computer on .+\.$/);
    // The server named is the one picked (its name is the first word after the flag in the field).
    const serverName = sentence.replace(/^A new computer on /, '').split(',')[0]!;
    expect(server).toContain(serverName);
    expect(fact(d, strings['create.sum.size'])).toMatch(/^\d+ dedicated cores.*, shared by your computers$/);
    // What the rows under it choose is not repeated as a fact.
    expect(within(plate(d)).queryByText(strings['field.project'], { selector: 'dt' })).toBeNull();
    expect(fact(d, strings['create.image'])).toBe(strings['create.imageFixed']);
    expect(fact(d, strings['create.g.software'])).toBe([strings['create.hoodyKit'], strings['create.devKit'], strings['create.ai']].join(', '));
    // Ready and starting by itself, the plate has no second line.
    expect(within(plate(d)).queryByText(strings['create.sum.stays'])).toBeNull();
    expect(plate(d).querySelector('[data-verdict-mark]')).toBeNull();
  }, 40000);

  it('the plate follows More options: software switched off leaves it, and a computer that will not start says so', async () => {
    const d = await open();
    await userEvent.click(more(d));
    await userEvent.click(within(d).getByRole('switch', { name: strings['create.ai'] }));
    expect(fact(d, strings['create.g.software'])).toBe([strings['create.hoodyKit'], strings['create.devKit']].join(', '));
    await userEvent.click(within(d).getByRole('switch', { name: strings['create.autostart'] }));
    expect(within(plate(d)).getByText(strings['create.sum.stays'])).toBeInTheDocument();
    expect(more(d)).toHaveTextContent('2 options changed');
    await userEvent.click(within(d).getByRole('button', { name: strings['create.go'] }));
    await vi.waitFor(() => expect(rec.calls).toHaveLength(1));
    expect(rec.calls[0]!.body).toMatchObject({ ai: false, autostart: false });
  }, 40000);

  // "You get" is what the order sends. Get a computer carries no plan or price (a computer takes a share of a server
  // the account already has), so the plate's values are the server, its size, the software and the start: each one
  // read from the plate and checked against the request body the press sent, for the defaults and for every switch
  // the plate follows turned off.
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
    const sentence = plate(d).querySelector('p')!.textContent ?? '';
    const size = fact(d, strings['create.sum.size']);
    const software = fact(d, strings['create.g.software']);
    const stays = within(plate(d)).queryByText(strings['create.sum.stays']) !== null;
    await userEvent.click(within(d).getByRole('button', { name: strings['create.go'] }));
    await vi.waitFor(() => expect(rec.calls).toHaveLength(1));
    const body = rec.calls[0]!.body;
    // The server: the one sent is the one the sentence names, and the size is that server's.
    const sv = fixtureWorld.servers.find((x) => x.id === body.server_id);
    expect(sv).toBeDefined();
    expect(sentence).toBe(`A new computer on ${sv!.name}, ${sv!.city.split(',')[0]}.`);
    expect(size.startsWith(`${sv!.cpu} dedicated cores`)).toBe(true);
    // The software: exactly the kits the body leaves on (Developer kit follows Hoody Kit unless set on its own).
    const hoody = body.hoody_kit !== false;
    const dev = 'dev_kit' in body ? body.dev_kit === true : hoody;
    const ai = body.ai !== false;
    const want = [hoody && strings['create.hoodyKit'], dev && strings['create.devKit'], ai && strings['create.ai']].filter(Boolean).join(', ');
    expect(software).toBe(want || strings['create.sum.noSoftware']);
    // The start: "stays stopped" exactly when the body turns autostart off.
    expect(stays).toBe(body.autostart === false);
  }, 60000);

  it('a single project is shown and is the one sent', async () => {
    rec.mode = 'one';
    const d = await open();
    expect(within(d).getByRole('button', { name: new RegExp(`${strings['field.project']}$`) })).toHaveTextContent('Alpha');
    await userEvent.click(within(d).getByRole('button', { name: strings['create.go'] }));
    await vi.waitFor(() => expect(rec.calls).toHaveLength(1));
    expect(rec.calls[0]!.project).toBe('pA');
  }, 40000);

  it('with no project the plate names the one thing missing and where to fix it; Get computer cannot send', async () => {
    rec.mode = 'empty';
    const d = await open();
    expect(plate(d)).toHaveTextContent(strings['create.sum.notReady']);
    const marks = plate(d).querySelectorAll('[data-verdict-mark]');
    expect(marks).toHaveLength(1);
    expect(marks[0]).toHaveTextContent(strings['create.sum.noProject']);
    expect(within(plate(d)).getByText(strings['create.sum.fixProject'])).toBeInTheDocument();
    expect(within(plate(d)).queryByText(strings['field.project'], { selector: 'dt' })).toBeNull();
    const projectRow = d.querySelector('[data-create-row="project"]') as HTMLElement;
    expect(within(projectRow).getByRole('button', { name: strings['create.newProject'] })).toBeInTheDocument();
    const go = within(d).getByRole('button', { name: strings['create.go'] });
    expect(go.matches(':disabled, [aria-disabled="true"]')).toBe(true);
    await userEvent.click(go);
    expect(rec.calls).toEqual([]);
    // Wide, the plate sits right above the footer and says it: the footer adds no second copy.
    expect(within(d).queryByText(`${strings['create.sum.notReady']} ${strings['create.sum.noProject']}`)).toBeNull();
  }, 40000);

  it('a copy: the plate names the computer copied, and asks for one while none is picked', async () => {
    const d = await open();
    await userEvent.click(within(within(d).getByRole('radiogroup', { name: strings['create.from'] })).getByRole('radio', { name: new RegExp(`^${strings['create.fromCopy']}`) }));
    expect(plate(d)).toHaveTextContent(strings['create.sum.copyAny']);
    expect(within(plate(d)).getByText(strings['create.sum.copyPick'])).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: new RegExp(`${strings['create.copyFrom']}$`) }));
    const first = (await screen.findAllByRole('radio')).at(-1) as HTMLElement;
    await userEvent.click(first);
    await vi.waitFor(() => expect(plate(d)).toHaveTextContent(/A copy of .+ on .+\./));
    expect(within(plate(d)).queryByText(strings['create.sum.copyPick'])).toBeNull();
    expect(fact(d, strings['create.sum.files'])).toMatch(/^Same as .+ has now$/);
    expect(fact(d, strings['create.sum.size'])).toMatch(/, shared$/);
    // The copy's own fields are rows of the same group as Copy from.
    const group = within(d).getByRole('group', { name: strings['create.g.computer'] });
    for (const el of [within(d).getByRole('button', { name: new RegExp(`${strings['create.copyFrom']}$`) }), within(d).getByRole('textbox', { name: strings['field.name'] }), within(d).getByRole('button', { name: new RegExp(`${strings['field.server']}$`) })]) {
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

  it('the plate is the last section, out of view: the footer says what is missing beside the off button', async () => {
    rec.mode = 'empty';
    const d = await open();
    const why = `${strings['create.sum.notReady']} ${strings['create.sum.noProject']}`;
    expect(within(d).getByText(why, { ignore: '[hidden]' })).toBeVisible();
    expect(within(d).getByRole('button', { name: strings['create.go'] })).toHaveAccessibleDescription(why);
    expect(rec.calls).toEqual([]);
  }, 40000);

  it('a short window on a wide screen does the same (DOCKED_SCROLLS matches on height alone)', async () => {
    vi.stubGlobal('matchMedia', vi.fn((q: string) => ({ matches: /height\s*<\s*800px/.test(q), media: q, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, onchange: null, dispatchEvent: () => false })));
    rec.mode = 'empty';
    const d = await open();
    expect(within(d).getByRole('button', { name: strings['create.go'] })).toHaveAccessibleDescription(`${strings['create.sum.notReady']} ${strings['create.sum.noProject']}`);
  }, 40000);

  it('ready, the footer has no reason line', async () => {
    const d = await open();
    expect(within(d).getByRole('button', { name: strings['create.go'] })).toBeEnabled();
    expect(within(d).queryByText(new RegExp(`^${strings['create.sum.notReady']}`))).toBeNull();
  }, 40000);
});
