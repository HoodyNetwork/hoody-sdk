// Vitest: the "This computer" panel is two headed groups over one facts grid. "KVM" holds the KVM
// row; "Room for VMs" holds every read-only fact of the card in one list (the kind of server first, the disk last), so no fact sits alone between the groups.
import { renderPage, screen, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const panel = () => document.querySelector('#vms-computer') as HTMLElement;

describe('This computer: KVM row and unframed Room for VMs facts', () => {
  it.each([['the usual answer', undefined], ['no memory limit', 'no-memory-limit']] as const)('%s', async (_, state) => {
    await renderPage(page, state ? { state } : {});
    await screen.findByText(strings['host.disk'], undefined, { timeout: 10000 });
    const groups = within(panel()).getAllByRole('heading').map((h) => h.textContent);
    expect(groups).toEqual([strings['host.title'], strings['host.room']]);
    // Every fact in one unframed list, inside the Room group, in reading order.
    const lists = [...panel().querySelectorAll('dl')];
    expect(lists).toHaveLength(1);
    expect(lists[0]!.closest('section')?.getAttribute('aria-labelledby')).toBe(within(panel()).getByRole('heading', { name: strings['host.room'] }).id);
    const labels = [...lists[0]!.querySelectorAll('dt')].map((d) => d.textContent);
    expect(labels[0]).toBe(strings['host.server']);
    expect(labels.at(-1)).toBe(strings['host.disk']);
    expect(labels.indexOf(strings['host.memory'])).toBe(1);
    // The limits in use carry a bar, named for a screen reader.
    expect(within(lists[0]!).getAllByRole('meter').length).toBeGreaterThanOrEqual(2);
    // The KVM switch sits in the panel's setting row without a lone "KVM" subheading.
    expect(within(panel()).getByRole('switch', { name: strings['kvm.switch'] })).toBeInTheDocument();
  });
});
