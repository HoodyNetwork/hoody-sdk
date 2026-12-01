// Vitest: the list's "N left" chip in a language whose verb follows the count. The page's strings are read in the
// language when its modules load (app/lang-boot.ts settles it from the address's ?lang= among others), so the address
// asks for Spanish first and the page's modules are loaded fresh after it.
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(async () => {
  vi.restoreAllMocks();
  const { installLanguage } = await import('@kit/lang');
  installLanguage('en', null, []);
  vi.resetModules();
});

describe('"N left" in Spanish', () => {
  it('one left reads singular, two read plural', async () => {
    vi.resetModules();
    // A link that asks for Spanish (?lang=es), as a shared link would; the language is settled when the page loads.
    const at = window.location.href;
    window.history.replaceState(null, '', '/?lang=es');
    const { renderPage, screen, waitFor, within } = await import('@app/testing');
    const page = (await import('../page')).default;
    window.history.replaceState(null, '', at);
    await renderPage(page, { path: '/billing?view=servers' });
    // l03 (AMD EPYC 7502P) has 1 left; o03 (Intel Xeon E-2386G), a pre-order, has 2.
    const row = async (cpu: string) => {
      await waitFor(() => expect(screen.getAllByText(cpu).length).toBeGreaterThan(0), { timeout: 15000 });
      return screen.getAllByText(cpu)[0]!.closest('tr') as HTMLElement;
    };
    expect(within(await row('AMD EPYC 7502P')).getByText('Queda 1')).toBeInTheDocument();
    expect(within(await row('Intel Xeon E-2386G')).getByText('Quedan 2')).toBeInTheDocument();
  }, 30000);
});
