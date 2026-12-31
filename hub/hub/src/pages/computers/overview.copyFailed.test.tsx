// A copy that failed on its server: the computer's page says so and names the way out. The API gives one code for every
// failed copy (COPY_FAILED), so the firewall rules are named as a possible reason, with what a copy without them is missing:
// nobody is sent into an open copy unaware.
import { definePage } from '@kit';
import { describe, expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import { computers } from './fixtures';
import { failureOf } from './logic';
import { Overview } from './parts/Overview';
import copyStrings from './parts/CopyRules.strings.en.json';
import strings from './strings.en.json';
import type { Computer } from './types';

const failed = (code: string): Computer => ({ ...computers[0]!, status: 'failed', failure_reason: { code, message: 'It could not be completed on its host.' } });
async function mount(c: Computer) {
  const Harness = () => <Overview c={c} projects={undefined} realms={undefined} usageOn={false} onUsageOn={() => {}} canStart={false} onStart={() => {}} />;
  const p = definePage({ id: 'computers', path: '/computers', title: 'title', description: 'harness', nav: { group: 'main', order: 20, icon: 'computer', label: 'nav' }, layout: 'list-detail', load: async () => ({ default: Harness }), status: 'preview', sensitive: false, strings });
  await renderPage(p, { path: '/computers' });
  return (await screen.findByText(strings['ov.failed'], { selector: 'dt' }, { timeout: 15000 })).nextElementSibling;
}

describe('the Overview of a computer that failed', () => {
  it('a copy: the firewall rules as a possible reason, and what a copy without them is missing', async () => {
    expect(await mount(failed('COPY_FAILED'))).toHaveTextContent(strings['ov.failed.COPY_FAILED']);
    const why = screen.getByText(copyStrings['failed.again'], { selector: 'dt' }).nextElementSibling;
    expect(why).toHaveTextContent('nothing is blocked on the copy until you set it there');
  }, 60000);

  it('every reason the server gives has its sentence, and one the Hub does not know says nothing', () => {
    for (const code of ['CREATE_NOT_STARTED', 'CREATE_FAILED', 'COPY_FAILED', 'SERVER_NETWORK_LIMITS_PENDING'] as const) {
      expect(failureOf(failed(code))).toBe(code);
      expect(strings[`ov.failed.${code}`]).toBeTruthy();
    }
    expect(failureOf(failed('SOMETHING_NEW'))).toBeUndefined();
    expect(failureOf({ ...failed('CREATE_FAILED'), status: 'running' })).toBeUndefined();
  });

  it('a new computer that was never a copy says nothing of firewall rules', async () => {
    expect(await mount(failed('CREATE_FAILED'))).toHaveTextContent(strings['ov.failed.CREATE_FAILED']);
    expect(screen.queryByText(copyStrings['failed.again'])).toBeNull();
  }, 60000);
});
