// Vitest: on "Room for VMs" the read-only Server value is one of the readings (the value with its label under it), never a
// SettingRow. The KVM switch is a row. A kind that could not be checked keeps its reason on screen, in the section's note.
import { renderPage, screen, within } from '@app/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { requestLog } from './fixtures';
import page from './page';
import { interpolate } from '@kit';
import strings from './strings.en.json';

const WAIT = { timeout: 10000 };

beforeEach(() => { requestLog.length = 0; });

/** The words of the line a value stands in: its label, then the value. */
const reading = (value: HTMLElement) => [...(value.closest('li')?.firstElementChild?.children ?? [])].map((x) => x.textContent);
const section = () => document.querySelector<HTMLElement>('#vms-computer') as HTMLElement;

describe('This computer', () => {
  it('shows the server kind as a line with its label, never as a setting row', async () => {
    await renderPage(page);
    // A name is no figure: it stays a line under the numbers. Judged once the VM program has answered.
    await screen.findByText(strings['host.server.bare'], undefined, WAIT);
    await within(section()).findByText(strings['host.disk'], undefined, WAIT);
    const value = within(section()).getByText(strings['host.server.bare']);
    expect(section().contains(value)).toBe(true);
    expect(reading(value)).toEqual([strings['host.server'], strings['host.server.bare']]);
    expect(value.closest('[data-sg-row]'), 'not a SettingGroup row').toBeNull();
    // The KVM switch is still a row of its own.
    expect(within(section()).getByRole('switch', { name: interpolate(strings['kvm.switch'], { name: 'atlas' }) }).closest('[data-sg-row]')).not.toBeNull();
  });

  it('a kind that is not known: "Not known" with its label, its reason in the section', async () => {
    await renderPage(page, { state: 'kind-not-known' });
    const note = await screen.findByText(strings['host.note.kindUnknown'], undefined, WAIT);
    expect(section().contains(note)).toBe(true);
    await within(section()).findByText(strings['host.disk'], undefined, WAIT);
    expect(reading(within(section()).getByText(strings['host.server.unknown']))).toEqual([strings['host.server'], strings['host.server.unknown']]);
  });

  it('drops the lone KVM sub-section heading above the single KVM row', async () => {
    await renderPage(page);
    await screen.findByText(strings['host.server.bare'], undefined, WAIT);
    expect(within(section()).queryByRole('heading', { name: strings['host.facts'] })).toBeNull();
  });
});
