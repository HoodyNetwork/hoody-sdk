import { act, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { PageManifest, SearchHide } from '@kit/page';
import { PagesProvider } from '../../../shell/pageLinks';
import { ServedSync } from './ServedSync';
import { readServedInput, resetServedInput, servedNow, UNKNOWN_INPUT } from './served';

const page = (id: string, hide?: () => SearchHide | null): PageManifest =>
  ({ id, path: `/${id}`, ...(hide ? { searchHide: { load: async () => ({ default: hide }) } } : {}) }) as unknown as PageManifest;

afterEach(() => resetServedInput());

describe('ServedSync', () => {
  it('outside AppShell the input stays unknown (every page served)', () => {
    render(<ServedSync />);
    expect(readServedInput()).toEqual(UNKNOWN_INPUT);
  });
  it('writes the served pages, then each reader’s commands once it answers', async () => {
    const pages = [page('home'), page('mail', () => ({ hide: [], commands: ['forwarding', 'hooks'] })), page('account', () => null)];
    await act(async () => {
      render(<PagesProvider pages={pages}><ServedSync /></PagesProvider>);
    });
    await waitFor(() => expect(readServedInput().hiddenCommands.mail).toEqual(['forwarding', 'hooks']));
    expect(readServedInput().pages).toEqual(['home', 'mail', 'account']);
    expect(readServedInput().hiddenCommands.account ?? null).toBeNull();
    const s = servedNow();
    expect(s.pages.has('programs')).toBe(false);
    expect(s.destinations.has('mail.forwarding')).toBe(false);
    expect(s.destinations.has('mail.compose')).toBe(true);
  });
  it('unmounting (the panel closed) puts the input back to unknown', async () => {
    let r!: ReturnType<typeof render>;
    await act(async () => {
      r = render(<PagesProvider pages={[page('home')]}><ServedSync /></PagesProvider>);
    });
    expect(readServedInput().pages).toEqual(['home']);
    r.unmount();
    expect(readServedInput()).toEqual(UNKNOWN_INPUT);
  });
  it('a reader that throws hides nothing for its page', async () => {
    const pages = [page('mail', () => { throw new Error('boom'); })];
    await act(async () => {
      render(<PagesProvider pages={pages}><ServedSync /></PagesProvider>);
    });
    expect(readServedInput().pages).toEqual(['mail']);
    expect(readServedInput().hiddenCommands.mail ?? null).toBeNull();
    expect(servedNow().destinations.has('mail.compose')).toBe(true);
  });
});
