// Vitest: "Room for VMs" says every fact of the computer once: what has a limit as a row with its bar, the rest as a line
// under them; the KVM switch follows. Nothing in it carries a second heading.
import { renderPage, screen, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import { interpolate } from '@kit';
import strings from './strings.en.json';

const panel = () => document.querySelector('#vms-computer') as HTMLElement;
const SIZES = ['host.fits', 'host.disk', 'host.memory', 'host.running', 'host.cpus', 'host.server'] as const;

describe('Room for VMs: each fact once, then the KVM switch', () => {
  it.each([['the usual answer', undefined, []], ['no memory limit', 'no-memory-limit', ['host.memory', 'host.fits']]] as const)('%s', async (_, state, lines) => {
    await renderPage(page, state ? { state } : {});
    await screen.findByText(strings['host.disk'], undefined, { timeout: 10000 });
    expect(screen.getByRole('heading', { name: strings['host.room'] }).closest('section')).toContainElement(panel());
    expect(within(panel()).getAllByRole('heading').map((h) => h.textContent)).toEqual([interpolate(strings['host.title'], { name: 'atlas' })]);
    for (const key of SIZES) expect(within(panel()).getAllByText(strings[key])).toHaveLength(1);
    // A bar only where there is a limit to measure against.
    for (const key of ['host.memory', 'host.running', 'host.cpus'] as const) {
      expect(within(within(panel()).getByText(strings[key]).closest('li')!).queryAllByRole('meter'), key).toHaveLength((lines as readonly string[]).includes(key) ? 0 : 1);
    }
    // "Largest VM to start" is what one looks for first.
    if (!lines.length) expect(panel().textContent.indexOf(strings['host.fits'])).toBeLessThan(panel().textContent.indexOf(strings['host.disk']));
    expect(within(panel()).getByRole('switch', { name: interpolate(strings['kvm.switch'], { name: 'atlas' }) })).toBeInTheDocument();
  });
});
