// Vitest: Billing has its own entry in the sidebar, so its header starts at the title. A trail back to Account
// is for a screen reached only through another page; here it would be a second way to say where the sidebar already
// shows the person is. Checked on each view the header is drawn for.
import { describe, expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import codeWords from './codes/strings.en.json';
import page from './page';
import strings from './strings.en.json';

describe('Billing header', () => {
  for (const [path, title] of [
    ['/billing?view=wallet', strings['view.wallet']],
    ['/billing?view=wallet&show=usage', strings['aiu.title']],
    ['/billing?view=wallet&show=codes', codeWords.title],
    // Plans and whole machines are one page.
    ['/billing?view=servers', strings['view.plans']],
    ['/billing?view=documents', strings['view.documents']],
  ] as const) {
    it(`${path}: the title, with no trail above it and no link back to Account`, async () => {
      await renderPage(page, { path });
      expect(await screen.findByRole('heading', { level: 1, name: title }, { timeout: 10_000 })).toBeInTheDocument();
      expect(screen.queryByLabelText(kitStrings.breadcrumbs)).toBeNull();
      expect(document.querySelector('main a[href$="/account"]')).toBeNull();
    });
  }
});
