// Access's other rows: the internet and the firewall say what holds now and open their part under them, a link to the firewall
// lands on its rules, what a sign-in that may not read rules sees, and where the sentence's "why" comes from.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computers } from './fixtures';
import { blockingInbound } from './parts/PermissionsFirewall';
import { nowLine, permissionsFrozen, whyKey } from './parts/AccessDrawer';
import type { FwList } from './parts/Firewall.logic';
import strings from './parts/AccessDrawer.strings.en.json';
import fwStrings from './parts/Firewall.strings.en.json';
import netStrings from './parts/Network.strings.en.json';
import place from './parts/inside/access/strings.en.json';
import { handleOf } from './logic';
import page from './page';
import { permissionsTesting, SLOW } from './permissions.testing';

const { openPermissions } = permissionsTesting({ renderPage, screen, userEvent, waitFor });

const [ATLAS, , THIRD] = computers;
if (!ATLAS || !THIRD) throw new Error('fixture computers');

/** One row of "SSH, network and project": a button that says its name and what holds now. */
const rowOf = (panel: HTMLElement, name: string) => within(panel).getByRole('button', { name: new RegExp(`^${name}`) });
const says = (panel: HTMLElement, name: string, what: string) => waitFor(() => expect(rowOf(panel, name)).toHaveTextContent(`${name}${what}`), SLOW);

describe('computers: Access, the rows for the internet and the firewall', () => {
  it('counts only enabled inbound rules that turn traffic away, and never counts over a rule it could not read', () => {
    const l = (ingress: { action: string; state: string }[], unreadable = 0) => ({ ingress, egress: [], unreadable } as unknown as FwList);
    expect(blockingInbound(l([{ action: 'drop', state: 'enabled' }, { action: 'reject', state: 'enabled' }, { action: 'allow', state: 'enabled' }, { action: 'drop', state: 'disabled' }]))).toBe(2);
    expect(blockingInbound(l([]))).toBe(0);
    expect(blockingInbound(l([{ action: 'drop', state: 'enabled' }], 1))).toBeNull();
  });

  it('says whether the internet is allowed and how many rules block, in and out; a press opens the rules under the row, another closes them', async () => {
    const panel = await openPermissions(THIRD);
    // The fixture firewall: one enabled inbound block, one allow, one disabled refuse; one outbound block.
    await says(panel, place['row.fw'], place['fw.short_other'].replace('{{count}}', '2'));
    await says(panel, place['row.out'], fwStrings['ni.allowed']);
    const fw = rowOf(panel, place['row.fw']);
    const part = document.getElementById(fw.getAttribute('aria-controls') ?? '');
    expect(fw).toHaveAttribute('aria-expanded', 'false');
    expect(part).not.toBeVisible();
    await userEvent.click(fw);
    expect(fw).toHaveAttribute('aria-expanded', 'true');
    expect(part).toBeVisible();
    expect(part?.querySelector('#net-firewall')).not.toBeNull();
    await userEvent.click(fw);
    expect(part).not.toBeVisible();
  });

  it('a blocked internet switch shows as blocked', async () => {
    await says(await openPermissions(THIRD, 'netNoInternet'), place['row.out'], fwStrings['ni.blockedState']);
  });

  it("rules that allow it, and the computer's own network setting that blocks it: blocked", async () => {
    await says(await openPermissions(THIRD, 'netSettingBlocks'), place['row.out'], fwStrings['ni.blockedState']);
  });

  it('a half-set internet switch shows as partly', async () => {
    await says(await openPermissions(THIRD, 'netNoInternetPartial'), place['row.out'], fwStrings['ni.partlyState']);
  });

  it('a link to the firewall opens its row, puts the focus on the heading of the rules and drops the marker from the address', async () => {
    const r = await renderPage(page, { path: `/computers?sel=${encodeURIComponent(handleOf(THIRD))}&tab=access&at=firewall` });
    await waitFor(() => {
      const at = document.activeElement as HTMLElement | null;
      expect(at?.hasAttribute('data-hub-heading')).toBe(true);
      expect(at?.closest('section')?.id).toBe('net-firewall');
    }, { timeout: 30000 });
    expect(rowOf(document.body, place['row.fw'])).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() => expect((r.router.state.location.search as Record<string, unknown>).at).toBeUndefined(), SLOW);
  }, 60000);
});

describe('computers: the Permissions tab, states', () => {
  it('a sign-in that may not read rules or the firewall: the list word as last listed, the rows say they can’t tell, nothing to change', async () => {
    const panel = await openPermissions(ATLAS, 'limited');
    await within(panel).findByText(strings['perm.cant'], undefined, SLOW);
    expect(panel).toHaveTextContent(strings['perm.why.listed']);
    expect(within(panel).queryByRole('radiogroup')).toBeNull();
    // Never "Blocks nothing": the rules were not read.
    await says(panel, place['row.fw'], netStrings['glance.cantTell']);
  });

  it('a computer whose server ended or was reinstalled is frozen; any other is not', () => {
    expect(permissionsFrozen({ status: 'host_reinstalled', server_expired: true })).toBe('reinstalled');
    expect(permissionsFrozen({ status: 'stopped', server_expired: true })).toBe('expired');
    expect(permissionsFrozen({ status: 'stopped', server_expired: false })).toBeUndefined();
    expect(permissionsFrozen({ status: 'running' })).toBeUndefined();
  });

  it('the why line: no rules, the stored choice, a cut add, and the reason that decides most for rules set elsewhere', () => {
    expect(whyKey({ kind: 'anyone' }, 'missing')).toBe('perm.why.none');
    expect(whyKey({ kind: 'anyone' }, undefined)).toBe('perm.why.none');
    expect(whyKey({ kind: 'anyone' }, 'default')).toBe('perm.why.hereAnyone');
    expect(whyKey({ kind: 'private' }, 'applied')).toBe('perm.why.here');
    expect(whyKey({ kind: 'people', entries: [], unfinished: true, open: true, myIp: false }, 'applied')).toBe('perm.why.unfinished');
    expect(whyKey({ kind: 'people', entries: [], unfinished: true, open: false, myIp: true }, 'applied')).toBe('perm.why.unfinished');
    expect(whyKey({ kind: 'people', entries: [], unfinished: true, open: false, myIp: false }, 'applied')).toBe('perm.why.unfinished');
    expect(whyKey({ kind: 'people', entries: [], unfinished: false, open: false, myIp: false }, 'applied')).toBe('perm.why.here');
    expect(whyKey({ kind: 'advanced', why: ['project', 'proxyOff', 'hooks'] }, 'applied')).toBe('perm.why.proxyOff');
    expect(whyKey({ kind: 'advanced', why: ['projectUnknown', 'rules'] }, 'applied')).toBe('perm.why.rules');
    expect(whyKey({ kind: 'advanced', why: [] }, 'applied')).toBe('perm.why.rules');
  });

  it('the verdict after a cut add never says a listed entry can open programs it was given none of', () => {
    const key = (m: Parameters<typeof nowLine>[0]) => nowLine(m, (k) => k);
    const empty = { name: 'ci', group: 'hub-key-ci', kind: 'key', programs: [] } as never;
    const full = { name: 'ci', group: 'hub-key-ci', kind: 'key', programs: ['files'] } as never;
    expect(key({ kind: 'people', entries: [empty], unfinished: true, open: false, myIp: false })).toBe('acc.now.cut');
    expect(key({ kind: 'people', entries: [empty], unfinished: true, open: false, myIp: true })).toBe('acc.now.cutMyIp');
    expect(key({ kind: 'people', entries: [empty], unfinished: true, open: true, myIp: false })).toBe('acc.now.anyone');
    expect(key({ kind: 'people', entries: [full], unfinished: true, open: false, myIp: true })).toBe('acc.now.peopleMyIp');
    expect(key({ kind: 'people', entries: [full], unfinished: false, open: false, myIp: false })).toBe('acc.now.people');
  });
});
