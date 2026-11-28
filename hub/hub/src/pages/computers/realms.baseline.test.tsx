// The Realms drawer writes the computer's whole realm set. Save first reads the computer's realms fresh: when another
// tab or person changed them since the drawer opened, nothing is sent, the drawer takes the fresh set and says so, so
// a realm added meanwhile is never taken away by an old form. A read that does not answer sends nothing either.
import { answers, fixtureWorld, reply, type FixtureRule } from '@core';
import { interpolate } from '@kit';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computers } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';
import kit from '@kit/states/strings.en.json';

const atlas = computers.find((c) => c.name === 'atlas')!;
const other = fixtureWorld.realms.find((r) => !(atlas.realm_ids ?? []).includes(r.id) && r.name !== 'Lab')!;
// put: what the API answers the next realm write instead of saving it (once); movedTo: the realms someone else gave the
// computer right before that write was judged (the next read shows them).
const st = { realms: null as string[] | null, down: false, sends: [] as unknown[], id: null as string | null, delay: 0, put: null as [number, string] | null, movedTo: null as string[] | null };
const rules: FixtureRule[] = [
  reply(routes.read, () => (st.down ? answers.refused(500, 'SERVER_ERROR') : answers.ok({ data: { id: st.id ?? atlas.id, realm_ids: st.realms ?? atlas.realm_ids } }, st.delay))),
  reply(routes.setRealms, (r) => {
    st.sends.push(r.body);
    const put = st.put;
    if (!put) return answers.ok({});
    st.put = null;
    if (st.movedTo) st.realms = st.movedTo;
    return answers.refused(put[0], put[1]);
  }),
];

beforeEach(() => { st.realms = null; st.down = false; st.sends = []; st.id = null; st.delay = 0; st.put = null; st.movedTo = null; });

async function openDrawer() {
  await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=ports', rules });
  await userEvent.click(await screen.findByRole('button', { name: strings['menu.actions'].replace('{{name}}', 'atlas') }, { timeout: 8000 }));
  await userEvent.click(await screen.findByRole('menuitem', { name: strings['menu.realms'] }));
  return screen.findByRole('dialog', { name: interpolate(strings['realmsd.title'], { name: 'atlas' }) });
}

describe('computers: Realms Save against a fresh baseline', () => {
  it('a realm added elsewhere since the drawer opened: nothing is sent and the drawer shows it', async () => {
    const d = await openDrawer();
    await userEvent.click(within(d).getByRole('checkbox', { name: /^Lab/ }));
    st.realms = [...(atlas.realm_ids ?? []), other.id];
    await userEvent.click(within(d).getByRole('button', { name: strings['realmsd.save'] }));
    expect(await within(d).findByText(interpolate(strings['realmsd.moved'], { name: 'atlas' }))).toBeInTheDocument();
    expect(st.sends).toEqual([]);
    expect(within(d).getByRole('checkbox', { name: new RegExp(`^${other.name}`) })).toBeChecked();
    // Ticked again on the fresh set, Save sends a set that keeps the realm added meanwhile.
    await userEvent.click(within(d).getByRole('checkbox', { name: /^Lab/ }));
    await userEvent.click(within(d).getByRole('button', { name: strings['realmsd.save'] }));
    await waitFor(() => expect(st.sends).toHaveLength(1));
    expect((st.sends[0] as { realm_ids: string[] }).realm_ids).toContain(other.id);
  }, 40000);

  it('a fresh read that does not answer sends nothing', async () => {
    const d = await openDrawer();
    await userEvent.click(within(d).getByRole('checkbox', { name: /^Lab/ }));
    st.down = true;
    await userEvent.click(within(d).getByRole('button', { name: strings['realmsd.save'] }));
    expect(await within(d).findByText(interpolate(strings['realmsd.unread'], { name: 'atlas' }))).toBeInTheDocument();
    expect(st.sends).toEqual([]);
  }, 40000);

  it('an answer for another computer is no baseline: nothing is sent', async () => {
    const d = await openDrawer();
    await userEvent.click(within(d).getByRole('checkbox', { name: /^Lab/ }));
    // Its realms match the form's starting set; only its id says it is not this computer's row.
    st.id = 'b'.repeat(24);
    await userEvent.click(within(d).getByRole('button', { name: strings['realmsd.save'] }));
    expect(await within(d).findByText(interpolate(strings['realmsd.unread'], { name: 'atlas' }))).toBeInTheDocument();
    expect(st.sends).toEqual([]);
  }, 40000);

  it('while the read before Save is out, the realms cannot be changed', async () => {
    const d = await openDrawer();
    await userEvent.click(within(d).getByRole('checkbox', { name: /^Lab/ }));
    st.delay = 1500;
    await userEvent.click(within(d).getByRole('button', { name: strings['realmsd.save'] }));
    const lab = within(d).getByRole('checkbox', { name: /^Lab/ });
    await waitFor(() => expect(lab).toHaveAttribute('aria-disabled', 'true'));
    // A press during the read changes nothing: the set sent is the one Save was pressed on.
    await userEvent.click(lab);
    await waitFor(() => expect(st.sends).toHaveLength(1), { timeout: 8000 });
    expect((st.sends[0] as { realm_ids: string[] }).realm_ids).toContain(fixtureWorld.realms.find((r) => r.name === 'Lab')!.id);
  }, 40000);

  it('an unchanged baseline sends the picked set', async () => {
    const d = await openDrawer();
    await userEvent.click(within(d).getByRole('checkbox', { name: /^Lab/ }));
    await userEvent.click(within(d).getByRole('button', { name: strings['realmsd.save'] }));
    await waitFor(() => expect(st.sends).toHaveLength(1));
  }, 40000);

  it('the write names the set just read (expected_realm_ids), so the API can refuse a set changed in between', async () => {
    const d = await openDrawer();
    await userEvent.click(within(d).getByRole('checkbox', { name: /^Lab/ }));
    await userEvent.click(within(d).getByRole('button', { name: strings['realmsd.save'] }));
    await waitFor(() => expect(st.sends).toHaveLength(1));
    const body = st.sends[0] as { realm_ids: string[]; expected_realm_ids: string[] };
    expect(body.expected_realm_ids).toEqual(atlas.realm_ids);
    expect(body.realm_ids).not.toEqual(atlas.realm_ids);
  }, 40000);

  it('a change landing between the read and the write (412 REALM_IDS_CHANGED): nothing is held or shown refused, the drawer takes the new set and says it moved', async () => {
    const d = await openDrawer();
    await userEvent.click(within(d).getByRole('checkbox', { name: /^Lab/ }));
    st.put = [412, 'REALM_IDS_CHANGED'];
    st.movedTo = [...(atlas.realm_ids ?? []), other.id];
    await userEvent.click(within(d).getByRole('button', { name: strings['realmsd.save'] }));
    expect(await within(d).findByText(interpolate(strings['realmsd.moved'], { name: 'atlas' }))).toBeInTheDocument();
    expect(st.sends).toHaveLength(1);
    expect(within(d).getByRole('checkbox', { name: new RegExp(`^${other.name}`) })).toBeChecked();
    expect(within(d).getByRole('checkbox', { name: /^Lab/ })).not.toBeChecked();
    // No refusal and no hold: the form is there to decide again.
    expect(within(d).queryByText(kit['err.conflict'])).toBeNull();
    expect(within(d).queryByText(/may have gone through/i)).toBeNull();
    // Decided again on the new set, Save sends it with that set as the expected one.
    await userEvent.click(within(d).getByRole('checkbox', { name: /^Lab/ }));
    await userEvent.click(within(d).getByRole('button', { name: strings['realmsd.save'] }));
    await waitFor(() => expect(st.sends).toHaveLength(2));
    const again = st.sends[1] as { realm_ids: string[]; expected_realm_ids: string[] };
    expect([...again.expected_realm_ids].sort()).toEqual([...st.movedTo].sort());
    expect(again.realm_ids).toContain(other.id);
  }, 40000);

  it('stored realms the API cannot read (409 REALM_IDS_UNREADABLE) are a refusal with its sentence, and nothing is held', async () => {
    const d = await openDrawer();
    await userEvent.click(within(d).getByRole('checkbox', { name: /^Lab/ }));
    st.put = [409, 'REALM_IDS_UNREADABLE'];
    await userEvent.click(within(d).getByRole('button', { name: strings['realmsd.save'] }));
    expect(await within(d).findByText(kit['err.invalid'], { exact: false })).toBeInTheDocument();
    expect(within(d).queryByText(/may have gone through/i)).toBeNull();
    expect(st.sends).toHaveLength(1);
  }, 40000);

  const repairButton = (d: HTMLElement) => within(d).queryByRole('button', { name: strings['realmsd.repair'] });
  async function refusedUnreadable() {
    const d = await openDrawer();
    await userEvent.click(within(d).getByRole('checkbox', { name: /^Lab/ }));
    st.put = [409, 'REALM_IDS_UNREADABLE'];
    await userEvent.click(within(d).getByRole('button', { name: strings['realmsd.save'] }));
    expect(await within(d).findByText(interpolate(strings['realmsd.unreadable'], { name: 'atlas' }))).toBeInTheDocument();
    expect(st.sends).toHaveLength(1);
    return d;
  }

  it('after 409 REALM_IDS_UNREADABLE the drawer offers to replace the stored list; confirmed, it sends the whole selection once WITHOUT expected_realm_ids', async () => {
    const d = await refusedUnreadable();
    await userEvent.click(repairButton(d)!);
    const ask = await screen.findByRole('alertdialog', { name: strings['realmsd.repairTitle'] });
    // It says the stored list is replaced by exactly the selection shown.
    expect(ask.textContent).toContain('Lab');
    expect(st.sends).toHaveLength(1);
    await userEvent.click(within(ask).getByRole('button', { name: strings['realmsd.repairGo'] }));
    await waitFor(() => expect(st.sends).toHaveLength(2));
    const body = st.sends[1] as Record<string, unknown>;
    expect(body).not.toHaveProperty('expected_realm_ids');
    expect(body.realm_ids).toEqual((st.sends[0] as { realm_ids: string[] }).realm_ids);
    await new Promise((r) => setTimeout(r, 300));
    expect(st.sends).toHaveLength(2);
  }, 40000);

  it('the repair question cancelled sends nothing', async () => {
    const d = await refusedUnreadable();
    await userEvent.click(repairButton(d)!);
    const ask = await screen.findByRole('alertdialog', { name: strings['realmsd.repairTitle'] });
    await userEvent.click(within(ask).getByRole('button', { name: /^cancel$/i }));
    await waitFor(() => expect(screen.queryByRole('alertdialog', { name: strings['realmsd.repairTitle'] })).toBeNull());
    await new Promise((r) => setTimeout(r, 300));
    expect(st.sends).toHaveLength(1);
  }, 40000);

  it('a 412 never offers the repair, and neither does another refusal', async () => {
    const d = await openDrawer();
    await userEvent.click(within(d).getByRole('checkbox', { name: /^Lab/ }));
    st.put = [412, 'REALM_IDS_CHANGED'];
    st.movedTo = [...(atlas.realm_ids ?? []), other.id];
    await userEvent.click(within(d).getByRole('button', { name: strings['realmsd.save'] }));
    expect(await within(d).findByText(interpolate(strings['realmsd.moved'], { name: 'atlas' }))).toBeInTheDocument();
    expect(repairButton(d)).toBeNull();
    await userEvent.click(within(d).getByRole('checkbox', { name: /^Lab/ }));
    st.put = [409, 'CONFLICT'];
    await userEvent.click(within(d).getByRole('button', { name: strings['realmsd.save'] }));
    await waitFor(() => expect(st.sends).toHaveLength(2));
    await new Promise((r) => setTimeout(r, 300));
    expect(repairButton(d)).toBeNull();
    for (const b of st.sends) expect(b).toHaveProperty('expected_realm_ids');
  }, 40000);
});
