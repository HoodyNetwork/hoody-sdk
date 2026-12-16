// A sent email the AI filter refused for its daily allowance: the reader's delivery says so in words and what to do,
// never the raw refusal code.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen } from '@app/testing';
import { MB_MAIN } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 5000 };

describe('reader delivery: AI filter allowance used up', () => {
  it('shows the friendly sentence, not ai_filter:ai_filter_quota', async () => {
    await renderPage(page, { state: 'sendAiQuota', path: `/mail?group=0&box=sent&sel=${MB_MAIN}%2Fm0012` });
    expect(await screen.findByText(strings['delivery.quotaUsed'], undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByText(/ai_filter:ai_filter_quota/)).toBeNull();
    cleanup();
  });
});
