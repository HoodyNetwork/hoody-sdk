// What the page says of an upload once its dialog is closed: a file the computer did not take is named, until it is closed;
// Dismiss of files never sent takes their line away; Continue is off, and says why, while another upload runs.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { hostEnv } from '@core';
import { exists, putFile, resetFiles, sentChanges, setHashOf, uploadFaults } from './fixtures';
import page from './page';
import us from './Upload.strings.en.json';
import { resetUploads } from './uploadRun';

beforeAll(async () => { await import('./view'); }, 120_000);
beforeEach(() => { resetFiles(); resetUploads(); hostEnv().local?.clear?.(); });
const TMP = `/files?a=atlas.00a1&ap=${encodeURIComponent('/tmp')}`;
const SHA_ABC = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
const LONG = { timeout: 20_000 };
/** Picks the files, starts the upload and returns its dialog. */
async function upload(...names: string[]) {
  const input = await screen.findByLabelText(us['pick.label'], undefined, LONG);
  await userEvent.upload(input, names.map((n) => new File(['abc'], n)));
  const d = await screen.findByRole('dialog');
  const go = await within(d).findByRole('button', { name: us[names.length === 1 ? 'primary_one' : 'primary_other'].replace('{{count}}', String(names.length)) });
  await waitFor(() => expect(go).toBeEnabled(), LONG);
  await userEvent.click(go);
  return d;
}
const close = async (d: HTMLElement) => {
  await userEvent.click(within(d).getByRole('button', { name: (n, el) => n === us.close && !el.hasAttribute('data-dialog-close') }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
};
const notSent = us['held.paused_one'].replace('{{count}}', '1').replace('{{folder}}', '/tmp');

describe('an upload whose dialog was closed', () => {
  it('a file the computer refuses is named on the page, until the person closes the line', async () => {
    uploadFaults.push({ match: '/tmp/big.iso', mode: 'refused' });
    await renderPage(page, { path: TMP, latency: 'slow' });
    const d = await upload('big.iso');
    await within(d).findByText(us.background, undefined, LONG);
    await close(d);
    const line = await screen.findByText(`${us['row.refused']} (/tmp/big.iso)`, undefined, LONG);
    expect(exists('/tmp/big.iso')).toBe(false);
    await userEvent.click(within(line.closest('[role="alert"]') as HTMLElement).getByRole('button', { name: 'Close' }));
    expect(screen.queryByText(/big\.iso/)).toBeNull();
  });

  it('a file refused once and uploaded the second time is no longer named as refused', async () => {
    uploadFaults.push({ match: '/tmp/big.iso', mode: 'refused' });
    await renderPage(page, { path: TMP, latency: 'slow' });
    const first = await upload('big.iso');
    await within(first).findByText(us.background, undefined, LONG);
    await close(first);
    const said = `${us['row.refused']} (/tmp/big.iso)`;
    await screen.findByText(said, undefined, LONG);
    uploadFaults.length = 0;
    const second = await upload('big.iso');
    await within(second).findByText(us['result.done_one'].replace('{{count}}', '1'), undefined, LONG);
    await close(second);
    expect(exists('/tmp/big.iso')).toBe(true);
    expect(screen.queryByText(said)).toBeNull();
  });

  it('a refusal read in the dialog is not said again after it is closed', async () => {
    uploadFaults.push({ match: '/tmp/big.iso', mode: 'refused' });
    await renderPage(page, { path: TMP });
    const d = await upload('big.iso');
    await within(d).findByText(us['row.refused'], undefined, LONG);
    await within(d).findByText(us['result.failed_one'].replace('{{count}}', '1'));
    await close(d);
    expect(screen.queryByText(/big\.iso/)).toBeNull();
  });

  it('Dismiss takes the line "was not sent" away', async () => {
    uploadFaults.push({ match: '/tmp/a.txt', mode: 'lost' }, { match: '/tmp/b.txt', mode: 'slow', ms: 1500 }, { match: '/tmp/c.txt', mode: 'slow', ms: 1500 });
    await renderPage(page, { path: TMP });
    const d = await upload('a.txt', 'b.txt', 'c.txt', 'd.txt');
    await within(d).findByText(us['row.notSent'], undefined, LONG);
    await waitFor(() => expect(within(d).getAllByText(us['row.done'])).toHaveLength(2), LONG);
    await close(d);
    // The connection is back: Check again proves a.txt, and only the file never sent is left.
    putFile('/tmp/a.txt', 3);
    setHashOf('/tmp/a.txt', SHA_ABC);
    await userEvent.click(await screen.findByRole('button', { name: /check again/i }));
    expect(await screen.findByText(notSent)).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: us.dismiss }));
    await waitFor(() => expect(screen.queryByText(notSent)).toBeNull());
  });

  it('Continue sends its files when another upload only remembers files it never sent; those stay listed', async () => {
    uploadFaults.push({ match: '/tmp/a.txt', mode: 'lost' }, { match: '/tmp/b.txt', mode: 'slow', ms: 1500 }, { match: '/tmp/c.txt', mode: 'slow', ms: 1500 });
    await renderPage(page, { path: TMP });
    const first = await upload('a.txt', 'b.txt', 'c.txt', 'd.txt');
    await within(first).findByText(us['row.notSent'], undefined, LONG);
    await waitFor(() => expect(within(first).getAllByText(us['row.done'])).toHaveLength(2), LONG);
    await close(first);
    // a.txt may have gone through, so the second upload is refused.
    const second = await upload('small.txt');
    await within(second).findByText(us['result.overlap'].replace('{{computer}}', 'atlas'));
    await close(second);
    putFile('/tmp/a.txt', 3);
    setHashOf('/tmp/a.txt', SHA_ABC);
    await userEvent.click(await screen.findByRole('button', { name: /check again/i }));
    // Both lines read alike now; the second upload's is the one with Close (the first one's hold has Dismiss).
    const lines = () => screen.queryAllByText(notSent).map((x) => x.closest('[role="alert"]') as HTMLElement);
    await waitFor(() => expect(lines()).toHaveLength(2), LONG);
    const mine = lines().find((x) => within(x).queryByRole('button', { name: 'Close' }))!;
    await userEvent.click(within(mine).getByRole('button', { name: us.continue }));
    await waitFor(() => expect(exists('/tmp/small.txt')).toBe(true), LONG);
    await waitFor(() => expect(lines()).toHaveLength(1), LONG);
    expect(exists('/tmp/d.txt')).toBe(false);
  });

  it('Continue is off while another upload runs, and says why; its line can be closed', async () => {
    uploadFaults.push({ match: '/tmp/big.iso', mode: 'slow', ms: 20_000 });
    await renderPage(page, { path: TMP });
    const first = await upload('big.iso');
    await waitFor(() => expect(sentChanges).toEqual(['upload:/tmp/big.iso']));
    await close(first);
    const second = await upload('small.txt');
    const why = us['result.overlap'].replace('{{computer}}', 'atlas');
    await within(second).findByText(why);
    await close(second);
    const cont = await screen.findByRole('button', { name: us.continue });
    expect(cont).toHaveAttribute('aria-disabled', 'true');
    expect(cont).toHaveAccessibleDescription(why);
    await userEvent.click(cont);
    expect(sentChanges).toEqual(['upload:/tmp/big.iso']);
    await userEvent.click(within(screen.getByText(notSent).closest('[role="alert"]') as HTMLElement).getByRole('button', { name: 'Close' }));
    expect(screen.queryByText(notSent)).toBeNull();
  });
});
