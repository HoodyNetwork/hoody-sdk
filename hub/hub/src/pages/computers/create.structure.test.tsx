// Decisions are followed by a single review only when the request can be sent.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fixtureWorld } from '@core';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { nameField, openList, picker, toPlace } from './create.testkit';
import pick from '@kit/pick/strings.en.json';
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
  if (rec.mode !== 'empty') await vi.waitFor(() => expect(review(d)).not.toBeNull(), { timeout: 20000 });
  return d;
}
/** The review: one line at the end of the form (name, system or source, city, size, project, realms). */
const isReview = (text: string) => text.includes(` · ${strings['create.imageFixed']} · `) || text.includes(` · ${strings['create.copyFiles'].split('{{')[0]!}`);
const review = (d: HTMLElement) => within(d).queryByText((_, el) => el?.tagName === 'BDI' && isReview(el.textContent ?? ''));
const plate = (d: HTMLElement) => { const el = review(d); if (!el) throw new Error('no review'); return el; };
/** What it comes with, as the line under the fields says it. */
const comes = (d: HTMLElement) => within(within(d).getByRole('region', { name: strings['create.comesTitle'] })).getAllByRole('listitem').map((x) => x.textContent);
const off = (name: string) => strings['create.comesOff'].replace('{{name}}', name);
const more = (d: HTMLElement) => within(d).getByRole('button', { name: strings['create.changeAll'] });
const back = (d: HTMLElement) => userEvent.click(within(d).getByRole('button', { name: strings['create.backToFirst'] }));
const before = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
const row = (el: Element) => el.closest('[data-sg-row]');
const serverRow = (d: HTMLElement) => d.querySelector('[data-create-row="server"]') as HTMLElement;
const serverField = (d: HTMLElement) => picker(serverRow(d), strings['field.server']);
const projectField = (d: HTMLElement) => picker(d, strings['field.project']);

describe('Get a computer: structure', () => {
  beforeEach(() => {
    rec.mode = 'real';
    rec.calls = [];
  });

  it('reads top to bottom: what it starts from, computer details, options and review', async () => {
    const d = await open();
    const from = within(d).getByRole('radiogroup', { name: strings['create.from'] });
    const comesWith = within(d).getByRole('region', { name: strings['create.comesTitle'] });
    const order = [from, nameField(d), serverField(d), projectField(d), comesWith, more(d), plate(d)];
    order.slice(1).forEach((el, i) => expect(before(order[i]!, el), `${i}`).toBe(true));
    // The colour belongs to the name's own row.
    expect(row(within(d).getByRole('button', { name: strings['create.color'] }))).toBe(row(nameField(d)));
    // The realm it lands in stands once, in the project's row or the review.
    expect(d.querySelectorAll('[data-create-row="realm"]').length).toBeLessThanOrEqual(1);
    await userEvent.click(more(d));
    const menu = within(d).getByRole('navigation', { name: strings['create.mine'] });
    const inside = (['create.two.on', 'create.two.start', 'create.ssh'] as const).map((k) => within(menu).getByRole('button', { name: strings[k] }));
    expect(before(inside[0]!, inside[1]!) && before(inside[1]!, inside[2]!)).toBe(true);
  }, 40000);

  it('every choice is a row of a group, named as before, and its help is read with it', async () => {
    const d = await open();
    for (const el of [nameField(d), serverField(d), projectField(d)]) {
      expect(row(el)).not.toBeNull();
      expect(el.closest('[data-setting-group="field"]')).not.toBeNull();
    }
    // Their help stands behind a help button in the same row.
    for (const [label, el] of [[`About ${strings['field.name']}`, nameField(d)], [pick['pr.help'], projectField(d)]] as const) expect(row(within(d).getByRole('button', { name: label }))).toBe(row(el));
    // The swatches offered fit one line; the colour picked at random is one of them.
    await userEvent.click(within(d).getByRole('button', { name: strings['create.color'] }));
    const colour = await screen.findByRole('radiogroup', { name: strings['create.color'] });
    expect(within(colour).getAllByRole('radio')).toHaveLength(8);
    expect(within(colour).getAllByRole('radio').filter((r) => (r as HTMLInputElement).checked)).toHaveLength(1);
    await userEvent.keyboard('{Escape}');
    await userEvent.click(more(d));
    for (const k of ['create.hoodyKit', 'create.devKit', 'create.ai'] as const) expect(within(d).getByRole('switch', { name: strings[k] })).toBeInTheDocument();
    await toPlace(d, strings['create.two.start']);
    for (const k of ['create.autostart', 'create.ramdisk', 'create.kvm'] as const) expect(row(within(d).getByRole('switch', { name: strings[k] }))).not.toBeNull();
    for (const [k, place] of [['create.ssh', 'create.ssh'], ['create.comment', 'create.two.words']] as const) {
      await toPlace(d, strings[place]);
      expect(row(within(d).getByRole('textbox', { name: strings[k] }))).not.toBeNull();
    }
    // One primary action: the footer's.
    expect(d.querySelectorAll('[data-variant="primary"]')).toHaveLength(1);
  }, 40000);

  it('keeps capacity with the server, the software in its own line and both out of the review', async () => {
    const d = await open();
    expect(serverRow(d)).toHaveTextContent(strings['card.dedicated_other']);
    // The review names the place and size it runs on; the sharing help and the room left stay with the server.
    expect(plate(d)).toHaveTextContent(strings['card.dedicated_other']);
    expect(plate(d)).not.toHaveTextContent(strings['create.dedicatedHelp']);
    expect(plate(d)).not.toHaveTextContent(/Room for \d+ more|\d+ computers?\b/);
    expect(plate(d)).toHaveTextContent(strings['create.imageFixed']);
    expect(comes(d)).toEqual([strings['create.hoodyKit'], strings['create.devKit'], strings['create.ai']]);
  }, 40000);

  // A new computer always starts; Autostart only decides whether it starts again after its server restarts. So with it
  // off nothing may say that the computer stays stopped, and the switch says what it does.
  it('the line follows More options: software switched off is said to be off, and Autostart off never promises a stopped computer', async () => {
    const d = await open();
    await userEvent.click(more(d));
    await userEvent.click(within(d).getByRole('switch', { name: strings['create.ai'] }));
    await toPlace(d, strings['create.two.start']);
    const autostart = within(d).getByRole('switch', { name: strings['create.autostart'] });
    expect(autostart).toHaveAccessibleDescription(/after its server restarts.*starts right away/);
    await userEvent.click(autostart);
    await back(d);
    expect(comes(d)).toEqual([strings['create.hoodyKit'], strings['create.devKit'], off(strings['create.ai'])]);
    expect(plate(d)).not.toHaveTextContent(/stopped|until you start/);
    expect(within(d).getByText('2 options changed')).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: strings['create.go'] }));
    await vi.waitFor(() => expect(rec.calls).toHaveLength(1));
    expect(rec.calls[0]!.body).toMatchObject({ ai: false, autostart: false });
  }, 40000);

  // Check the selected server and review against the request for each software configuration.
  it.each([
    ['as filled in', [] as string[]],
    ['with AI, Developer kit and autostart off', ['create.ai', 'create.devKit', 'create.autostart']],
    ['with Hoody Kit off (Developer kit follows it)', ['create.hoodyKit']],
  ])('what the window says equals the request body the press sends: %s', async (_name, turnedOff) => {
    const d = await open();
    if (turnedOff.length) {
      await userEvent.click(more(d));
      for (const k of turnedOff) {
        if (k === 'create.autostart') await toPlace(d, strings['create.two.start']);
        await userEvent.click(within(d).getByRole('switch', { name: strings[k as keyof typeof strings] }));
        // Turning Hoody Kit off asks first.
        const ask = screen.queryByRole('alertdialog', { name: strings['create.kitOffTitle'] }) ?? screen.queryByRole('dialog', { name: strings['create.kitOffTitle'] });
        if (ask) await userEvent.click(within(ask).getByRole('button', { name: strings['create.kitOffGo'] }));
      }
      await back(d);
    }
    const selected = serverRow(d).textContent ?? '';
    const plateText = plate(d).textContent ?? '';
    const said = comes(d);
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
    const as = (on: boolean, name: string) => (on ? name : off(name));
    expect(said).toEqual([as(hoody, strings['create.hoodyKit']), as(dev, strings['create.devKit']), as(ai, strings['create.ai'])]);
    // The start: the body carries the switch, and the review never says that the computer stays stopped.
    expect(body.autostart === false).toBe(turnedOff.includes('create.autostart'));
    expect(plateText).not.toMatch(/stopped|until you start/);
  }, 60000);

  it('a single project is shown and is the one sent', async () => {
    rec.mode = 'one';
    const d = await open();
    expect(projectField(d)).toHaveTextContent('Alpha');
    await userEvent.click(within(d).getByRole('button', { name: strings['create.go'] }));
    await vi.waitFor(() => expect(rec.calls).toHaveLength(1));
    expect(rec.calls[0]!.project).toBe('pA');
  }, 40000);

  it('an empty project row owns the message, creation button and footer jump', async () => {
    rec.mode = 'empty';
    const d = await open();
    expect(review(d)).toBeNull();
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
    expect(review(d)).toBeNull();
    expect(within(d).getByRole('button', { name: strings['create.sum.copyPick'] })).toBeInTheDocument();
    const copyList = await openList(d, strings['create.copyFrom']);
    await userEvent.click(within(copyList).getAllByRole('option')[0]!);
    await vi.waitFor(() => expect(plate(d)).toHaveTextContent(strings['create.copyFiles'].split('{{')[0]!));
    expect(plate(d)).not.toHaveTextContent(strings['create.sum.copyPick']);
    // The copy's own fields are rows of The copy group.
    const group = within(d).getByRole('group', { name: strings['create.g.copy'] });
    for (const el of [nameField(d), picker(d, strings['field.server'])]) {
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
    expect(await within(d).findByRole('button', { name: why }, { timeout: 20000 })).toBeVisible();
    expect(within(d).getByRole('button', { name: strings['create.go'] })).toHaveAccessibleDescription(why);
    expect(rec.calls).toEqual([]);
  }, 40000);

  it('a short window on a wide screen does the same (DOCKED_SCROLLS matches on height alone)', async () => {
    vi.stubGlobal('matchMedia', vi.fn((q: string) => ({ matches: /height\s*<\s*800px/.test(q), media: q, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, onchange: null, dispatchEvent: () => false })));
    rec.mode = 'empty';
    const d = await open();
    await vi.waitFor(() => expect(within(d).getByRole('button', { name: strings['create.go'] })).toHaveAccessibleDescription(strings['create.needProject']), { timeout: 20000 });
  }, 40000);

  it('ready, the footer has no reason line', async () => {
    const d = await open();
    expect(within(d).getByRole('button', { name: strings['create.go'] })).toBeEnabled();
    expect(within(d).getByRole('button', { name: strings['create.go'] })).not.toHaveAttribute('aria-disabled', 'true');
  }, 40000);
});
