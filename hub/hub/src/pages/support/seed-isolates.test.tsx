// Vitest: New ticket's words are the person's to send. A draft seeded from shown text (a follow-up's "Follow-up: <old
// subject>", another page's prefill) comes from `t()`, and on an RTL page a Latin run in it (".env", "--port") is drawn
// in invisible isolates. The drawer takes those out before the fields are seeded, so they never reach the API; a mark
// that is the person's own stays.
import { act, renderPage, screen } from '@app/testing';
import { installLanguage } from '@kit/lang';
import { afterEach, describe, expect, it } from 'vitest';
import { putPrefill, resetPrefillForTests } from './links';
import page from './page';
import strings from './strings.en.json';

const LRI = String.fromCharCode(0x2066);
const RLI = String.fromCharCode(0x2067);
const PDI = String.fromCharCode(0x2069);
const iso = (run: string) => `${LRI}${run}${PDI}`;
const SLOW = { timeout: 10000 };

afterEach(() => {
  resetPrefillForTests();
  installLanguage('en', null, []);
});

describe('New ticket seeded from shown text on an RTL page', () => {
  it('the subject and the message arrive without the page\'s isolates', { timeout: 30000 }, async () => {
    installLanguage('ar', {}, ['ar']);
    const r = await renderPage(page, { path: '/support' });
    putPrefill({ category: 'servers', subject: `متابعة: ملف ${iso('.env')}`, body: `جرب ${iso('--port')} و ${RLI}שלום${PDI}` });
    await act(async () => {
      await r.router.navigate({ href: '/support?new=1' } as never);
    });
    const subject = await screen.findByRole('textbox', { name: strings['new.subject'] }, SLOW);
    expect(subject).toHaveValue('متابعة: ملف .env');
    expect(screen.getByRole('textbox', { name: strings['new.message'] })).toHaveValue(`جرب --port و ${RLI}שלום${PDI}`);
  });
});
