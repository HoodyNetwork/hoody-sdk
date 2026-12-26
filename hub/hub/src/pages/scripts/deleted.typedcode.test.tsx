// Somebody deletes the script while its code is being edited here: the page says the script isn't here any more, and shows
// the code that was not saved, with Copy. A script nobody typed in shows no code.
import { describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { queryClient } from '@core';
import page from './page';
import strings from './strings.en.json';

vi.setConfig({ testTimeout: 60000 });
const SLOW = { timeout: 20000 };
/** The list as the next read brings it, without weather.ts. */
const dropScript = async () => {
  const named = (x: unknown) => !!x && typeof x === 'object' && Object.values(x).some((y) => typeof y === 'string' && /weather(\.ts)?$/.test(y));
  const drop = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.filter((x) => !named(x)).map(drop);
    if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, drop(x)]));
    return v;
  };
  await act(async () => {
    for (const q of queryClient.getQueryCache().getAll()) {
      if (JSON.stringify(q.state.data ?? null).includes('weather.ts')) queryClient.setQueryData(q.queryKey, drop(q.state.data));
    }
  });
};
const open = async () => {
  await renderPage(page, { path: '/scripts?sel=atlas.00a1~weather.ts&tab=code' });
  const box = (await screen.findByRole('textbox', { name: strings['code.label'] }, SLOW)) as HTMLTextAreaElement;
  await waitFor(() => expect(box.readOnly).toBe(false), SLOW);
  return box;
};

describe('a script deleted by somebody else while it is open', () => {
  it('the typed code is shown, with Copy', async () => {
    const box = await open();
    await userEvent.type(box, '// an hour of work\n', { initialSelectionStart: 0, initialSelectionEnd: 0 });
    await dropScript();
    expect(await screen.findByText(strings['detail.gone'], undefined, SLOW)).toBeInTheDocument();
    const shown = await screen.findByRole('figure', { name: strings['code.unsaved'] });
    expect(shown).toHaveTextContent('// an hour of work');
    expect(screen.getByRole('button', { name: strings['code.copy'] })).toBeInTheDocument();
  });

  it('nothing typed: no code is shown', async () => {
    await open();
    await dropScript();
    expect(await screen.findByText(strings['detail.gone'], undefined, SLOW)).toBeInTheDocument();
    expect(screen.queryByText(strings['code.unsaved'])).toBeNull();
  });
});
