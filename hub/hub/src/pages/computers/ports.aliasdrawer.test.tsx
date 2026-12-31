// The window that gives a port a short address, opened by a link from another page (?alias=<port>): a port of Hoody's own
// programs is refused, and nothing is sent while it is not known whose port it is.
import { describe, expect, it, vi } from 'vitest';
import { renderPage, screen, waitFor, within } from '@app/testing';
import { interpolate } from '@kit';
import { classifyRuntime } from '@core';
import type * as dataModule from './data';
import page from './page';
import strings from './strings.en.json';

/** How the read of the computer's ports stands. `kit`: it has a Hoody kit program on 12002 and hoody-files on 5050. */
let ports: 'usual' | 'kit' | 'failed' | 'pending' | 'again' = 'usual';
vi.mock('./data', async (orig) => {
  const real = await orig<typeof dataModule>();
  return {
    ...real,
    useRuntime: (id: string | undefined, enabled: boolean) => {
      const q = real.useRuntime(id, enabled);
      if (ports === 'failed') return { ...q, data: undefined, isError: true, error: new Error('read failed') };
      if (ports === 'pending') return { ...q, data: undefined, isError: false, isPending: true };
      if (!q.data || ports === 'usual') return q;
      if (ports === 'again') return { ...q, isFetching: true };
      // As the computer reports them, through the real classifier.
      const own = classifyRuntime({ network_services: [
        { port: 12002, program: '/hoody/plugins/', protocol: 'tcp', ip: '0.0.0.0', path: '/hoody/plugins/hoody-dom/hd', args: '/hoody/plugins/hoody-dom/hd serve' },
        { port: 5050, program: 'hoody-files', protocol: 'tcp', ip: '0.0.0.0', path: '/hoody/plugins/hoody-files/bin/hoody-files', args: '/hoody/plugins/hoody-files/bin/hoody-files' },
      ] });
      return { ...q, data: { ...q.data, yours: [...q.data.yours, ...own.yours], system: [...q.data.system, ...own.system] } };
    },
  };
});

async function drawer(port: number, as: typeof ports) {
  ports = as;
  await renderPage(page, { path: `/computers?sel=atlas.00a1&alias=${port}` });
  const d = await screen.findByRole('dialog', undefined, { timeout: 8000 });
  return { d, go: () => within(d).getByRole('button', { name: strings['aliasd.go'] }) };
}
const NAME = { name: strings['aliasd.name'] };

describe('computers: the window that gives a port a short address', () => {
  it.each([['a kit program', 12002, 'kit'], ['the terminal', 7681, 'usual'], ['hoody-files, a system port never listed as yours', 5050, 'kit']] as const)(
    'refuses a port of Hoody\'s own, %s: no name, nothing to send', async (_n, port, as) => {
      const { d, go } = await drawer(port, as);
      await waitFor(() => expect(d).toHaveTextContent(interpolate(strings['aliasd.kit'], { port })));
      expect(within(d).queryByRole('textbox', NAME)).toBeNull();
      expect(go()).toBeDisabled();
    });

  it.each([['still being read', 'pending'], ['being read again', 'again']] as const)('sends nothing while the ports are %s', async (_n, as) => {
    const { d, go } = await drawer(12002, as);
    expect(await within(d).findByRole('textbox', NAME)).toBeInTheDocument();
    expect(go()).toBeDisabled();
  });

  it.each([['is neither Hoody\'s nor being read again', 'usual'], ['belongs to a computer whose ports could not be read', 'failed']] as const)('allows a port that %s', async (_n, as) => {
    const { d, go } = await drawer(12002, as);
    expect(await within(d).findByRole('textbox', NAME)).toBeInTheDocument();
    await waitFor(() => expect(go()).toBeEnabled());
    expect(d).not.toHaveTextContent(interpolate(strings['aliasd.kit'], { port: 12002 }));
  });
});
