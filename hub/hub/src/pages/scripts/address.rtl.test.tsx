// Vitest: a script's address on an Arabic page reads from its first slash on ("/weather" was drawn "weather/"), in the
// list and under the open script's name; the Copy of the list gives the whole address.
import { afterEach, expect, it } from 'vitest';
import { cleanup, renderPage, screen } from '@app/testing';
import { installLanguage } from '@kit/lang';
import page from './page';

afterEach(() => {
  cleanup();
  installLanguage('en', null, []);
});

for (const [where, path] of [['the list', '/scripts'], ['the open script', '/scripts?sel=atlas.00a1~weather.ts']] as const) {
  it(`${where}: the address stands in a left-to-right element of its own`, async () => {
    installLanguage('ar', {}, ['ar']);
    await renderPage(page, { path });
    const shown = await screen.findAllByText('/weather');
    expect(shown.filter((n) => n.closest('[dir]:not(html)')?.getAttribute('dir') !== 'ltr').map((n) => n.parentElement?.outerHTML)).toEqual([]);
  });
}
