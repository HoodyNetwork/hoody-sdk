// The mail list: emails ticked in one folder are not carried into another; switching folders starts with nothing ticked.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, userEvent, waitFor } from '@app/testing';
import { WAIT, boxes, go, listed, ticked } from './list.testkit';
import page from './page';

afterEach(() => cleanup());

describe('mail list selection and folders', () => {
  it('an email ticked in Inbox is no longer ticked after going to Sent and back', async () => {
    const r = await renderPage(page, { path: '/mail' });
    await listed();
    await userEvent.click(boxes()[0]!);
    await waitFor(() => expect(ticked()).toHaveLength(1), WAIT);
    await go(r, '/mail?box=sent');
    await go(r, '/mail');
    await listed();
    expect(ticked()).toEqual([]);
  });

  it('Back to the folder before does not bring back a tick made there', async () => {
    const r = await renderPage(page, { path: '/mail' });
    await listed();
    await userEvent.click(boxes()[0]!);
    await waitFor(() => expect(ticked()).toHaveLength(1), WAIT);
    await go(r, '/mail?box=sent');
    await act(async () => { r.router.history.back(); });
    await waitFor(() => expect(r.router.state.location.search).not.toHaveProperty('box'), WAIT);
    await listed();
    expect(ticked()).toEqual([]);
  });
});
