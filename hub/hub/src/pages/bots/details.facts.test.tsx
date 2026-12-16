// Vitest: the Details rail's Status is one fact list, a kit
// Facts in the spec layout (label at the start, value at the end), with no hand-built dl beside it; the link, which carries an
// action, is its own labelled row (a Facts list holds no control). Settings is a kit ItemList: one openable row per
// settings section, its name with its current value under it, the whole row the control that opens that section (named
// "Model: <value>, open settings"), and no separate Open link. Each group sits under its own heading.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeAll, describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const sel = (id: string) => `c-atlas~a1b2c3d4e5f60718293a4b5c~${id}`;
const open = (id = 'chief') => renderPage(page, { path: `/bots?sel=${encodeURIComponent(sel(id))}&details=1` });
const panel = () => screen.findByRole('complementary', { name: strings['rail.details'] });
const SECTIONS = ['model', 'behaviour', 'workers', 'guardrails', 'voice', 'advanced'] as const;
const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// The row's accessible name: the section, its value (the fixture's when known, else any) and "open settings".
const openName = (r: (typeof SECTIONS)[number], value?: string) =>
  new RegExp(`^${esc(strings['rail.openSection']).replace(esc('{{section}}'), esc(strings[`about.${r}`])).replace(esc('{{value}}'), value ? esc(value) : '.+')}$`);
// The fixture chief: asks before risky steps, helpers on the agent's model, two strict guardrails, default voices, routing off.
const CHIEF_SUMMARY: Partial<Record<(typeof SECTIONS)[number], string>> = {
  behaviour: strings['about.behaviour.ask'],
  workers: strings['details.helperDefault'],
  guardrails: strings['about.guardrails_other'].replace('{{count}}', '2').replace('{{mode}}', strings['guard.mode.strict']),
  voice: strings['voice.rail.default'],
  advanced: strings['advanced.routing.off'],
};
describe('the Details rail', () => {
  it('Status holds one fact list, in the spec layout, with Last active and the Identifier, and no other dl', async () => {
    await open();
    const side = await panel();
    const lists = side.querySelectorAll('dl');
    expect(lists).toHaveLength(1);
    const dl = lists[0] as HTMLElement;
    expect(dl).toHaveAttribute('aria-label', strings['rail.status']);
    expect(dl.parentElement?.className ?? '').toMatch(/spec/);
    const terms = [...dl.querySelectorAll('dt')].map((d) => d.textContent);
    expect(terms).toEqual([strings['rail.lastActive'], strings['rail.id']]);
    const values = [...dl.querySelectorAll('dd')].map((d) => d.textContent ?? '');
    expect(values).toHaveLength(2);
    expect(values[0]).not.toBe('');
    expect(values[0]).not.toBe(strings['col.never']);
    expect(values[1]).toMatch(/^0192…/); // the kit's short id form (start…end)
  }, 30000);

  it('the link is a setting row in Status, named Link, whose value is the button that opens the link and keys', async () => {
    const { router } = await open();
    const side = await panel();
    const status = within(side).getByRole('group', { name: strings['rail.link'] });
    const link = within(status).getByRole('button', { name: strings['rail.linkOpen'].replace('{{status}}', strings['link.status.active']) });
    await userEvent.click(link);
    await waitFor(() => expect((router.state.location.search as Record<string, unknown>).tab).toBe('link'));
  }, 30000);

  it('a Bot with no link offers to give one in the same Link row', async () => {
    await open('digest');
    const side = await panel();
    const status = within(side).getByRole('group', { name: strings['rail.link'] });
    expect(within(status).getByRole('button', { name: strings['rail.linkGive'] })).toBeInTheDocument();
  }, 30000);

  it('Settings is one list: a row per section whose whole row opens it, named with its current value, and no Open link', async () => {
    await open();
    const side = await panel();
    const list = within(side).getByRole('list', { name: strings['rail.settings'] });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(SECTIONS.length);
    SECTIONS.forEach((r, i) => {
      const row = rows[i] as HTMLElement;
      const want = CHIEF_SUMMARY[r];
      // One control per row: the row's opener, named "<section>: <value>, open settings".
      const buttons = within(row).getAllByRole('button');
      expect(buttons).toHaveLength(1);
      expect(buttons[0]).toHaveAccessibleName(openName(r, want));
      expect(row.textContent).toContain(strings[`about.${r}`]);
      // The value shows under the name (the model's comes from the provider list).
      if (want) expect(row.textContent).toContain(want);
      else expect((row.textContent ?? '').replace(strings[`about.${r}`], '').trim()).not.toBe('');
    });
    expect(within(side).queryByRole('button', { name: /^Open$/ })).toBeNull();
  }, 30000);

  it('each group has its own heading: Bot information, Open tasks, Access and Settings', async () => {
    await open();
    const side = await panel();
    for (const k of ['rail.status', 'rail.tasks', 'details.reach', 'rail.settings'] as const) {
      const h = within(side).getByRole('heading', { name: strings[k] });
      expect(h.closest('section')?.getAttribute('aria-labelledby')).toBe(h.id);
    }
  }, 30000);

  it.each(SECTIONS)('the %s row opens that settings section', async (r) => {
    const { router } = await open();
    const side = await panel();
    const list = within(side).getByRole('list', { name: strings['rail.settings'] });
    await userEvent.click(within(list).getByRole('button', { name: openName(r, CHIEF_SUMMARY[r]) }));
    await waitFor(() => expect((router.state.location.search as Record<string, unknown>).settings).toBe(r));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  }, 30000);

  it('the Bot ID shows masked with its Copy', async () => {
    await open();
    const side = await panel();
    const dl = side.querySelector<HTMLElement>(`dl[aria-label="${strings['rail.status']}"]`) as HTMLElement;
    expect(dl.textContent).toMatch(/0192…/);
    expect(within(dl).getByRole('button', { name: /copy/i })).toBeInTheDocument();
  }, 30000);
});
