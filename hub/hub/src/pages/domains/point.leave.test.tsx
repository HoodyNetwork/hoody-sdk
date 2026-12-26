// Point's form stands in the domain's page: another tab picked over a changed port asks "Discard changes?" first; the form as
// the point has it, and a form whose point just went through, ask nothing.
import { act, cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import { api, fixtureWorld } from '@core';
import { afterEach, describe, expect, it } from 'vitest';
import { invalidate } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const SLOW = { timeout: 20000 };
const port = () => screen.findByRole('textbox', { name: strings['point.port'] }, SLOW);
const open = async () => {
  const r = await renderPage(page, { path: '/domains/ada.dev?tab=point' });
  await port();
  const toDns = () => act(async () => { void r.router.navigate({ href: '/domains/ada.dev?tab=dns' } as never); await new Promise((res) => setTimeout(res, 20)); });
  const tab = () => (r.router.state.location.search as { tab?: string }).tab;
  return { toDns, tab };
};
const typePort = async (v: string) => {
  await userEvent.clear(await port());
  await userEvent.type(await port(), v);
  await userEvent.tab();
};

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

describe('leaving the Point form', () => {
  it('a changed port: another tab asks; Discard goes on', { timeout: 60000 }, async () => {
    const { toDns, tab } = await open();
    await typePort('8080');
    await toDns();
    const ask = await screen.findByRole('alertdialog', { name: kitStrings['drawer.discardAsk'] }, SLOW);
    expect(tab()).toBe('point');
    await userEvent.click(within(ask).getByRole('button', { name: kitStrings['drawer.discard'] }));
    await waitFor(() => expect(tab()).toBe('dns'), SLOW);
  });

  it('nothing changed: no question', { timeout: 60000 }, async () => {
    const { toDns, tab } = await open();
    await toDns();
    await waitFor(() => expect(tab()).toBe('dns'), SLOW);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('the point stopped with nothing typed: no question; a port typed before asks still', { timeout: 60000 }, async () => {
    const stop = async () => {
      await userEvent.click(screen.getAllByRole('button', { name: strings['point.stop'] })[0]!);
      await userEvent.click(within(await screen.findByRole('alertdialog', undefined, SLOW)).getByRole('button', { name: strings['point.stop'] }));
      await waitFor(() => expect(screen.queryByRole('button', { name: strings['point.stop'] })).toBeNull(), SLOW);
    };
    const plain = await open();
    await stop();
    await plain.toDns();
    await waitFor(() => expect(plain.tab()).toBe('dns'), SLOW);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    cleanup();
    resetFixtureServer();
    const typed = await open();
    await typePort('8080');
    await stop();
    await typed.toDns();
    expect(await screen.findByRole('alertdialog', { name: kitStrings['drawer.discardAsk'] }, SLOW)).toBeInTheDocument();
    expect(await port()).toHaveValue('8080');
  });

  /** Another device points the domain elsewhere, and this page reads it again. */
  const pointElsewhere = async (computer: 'atlas' | 'cedar', to: number) => {
    await act(async () => {
      await api(routes.point as never, { params: { domain: 'ada.dev' }, body: { computer_id: fixtureWorld.computer(computer).id, program: 'http', port: to, apex: 'none' } } as never);
      await invalidate(['domain']);
    });
    // The facts above the form.
    await screen.findByText(String(to), { selector: 'dd, dd *' }, SLOW);
  };
  const picker = () => screen.getByRole('button', { name: new RegExp(`${strings['point.computer']}$`) });

  it.each(['atlas', 'cedar'] as const)('pointed at %s, port 9191, on another device: the untouched form shows that, has nothing to save and asks nothing', { timeout: 60000 }, async (computer) => {
    const { toDns, tab } = await open();
    await pointElsewhere(computer, 9191);
    await waitFor(async () => expect(await port()).toHaveValue('9191'), SLOW);
    expect(picker()).toHaveTextContent(computer);
    expect(isOff(screen.getAllByRole('button', { name: strings['point.goAgain'] })[0]!)).toBe(true);
    await toDns();
    await waitFor(() => expect(tab()).toBe('dns'), SLOW);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('a port typed here stays when another device points the domain elsewhere, also while it is still being typed', { timeout: 60000 }, async () => {
    await open();
    await userEvent.clear(await port());
    await userEvent.type(await port(), '80');
    await pointElsewhere('atlas', 9191);
    expect(await port()).toHaveValue('80');
    await userEvent.type(await port(), '80');
    await userEvent.tab();
    expect(await port()).toHaveValue('8080');
    await pointElsewhere('cedar', 9292);
    expect(await port()).toHaveValue('8080');
    expect(picker()).toHaveTextContent('atlas');
  });

  it('the port field had the focus and nothing was typed: it shows the new port', { timeout: 60000 }, async () => {
    await open();
    await userEvent.click(await port());
    await pointElsewhere('atlas', 9191);
    await waitFor(async () => expect(await port()).toHaveValue('9191'), SLOW);
  });

  it('the port field keeps the focus: every change from another device is shown, not only the first', { timeout: 60000 }, async () => {
    await open();
    await userEvent.click(await port());
    await pointElsewhere('atlas', 9191);
    await waitFor(async () => expect(await port()).toHaveValue('9191'), SLOW);
    await pointElsewhere('cedar', 9292);
    await waitFor(async () => expect(await port()).toHaveValue('9292'), SLOW);
    expect(picker()).toHaveTextContent('cedar');
    expect(await port()).toHaveFocus();
    // Digits typed after that are the person's again.
    await userEvent.type(await port(), '{Backspace}');
    await pointElsewhere('atlas', 9393);
    expect(await port()).toHaveValue('929');
  });

  it('a port saved with Enter, the field still in use: a later change from another device is shown', { timeout: 60000 }, async () => {
    await open();
    await userEvent.clear(await port());
    await userEvent.type(await port(), '8080{Enter}');
    await screen.findByText('8080', { selector: 'dd, dd *' }, SLOW);
    if (document.activeElement !== await port()) await userEvent.click(await port());
    await pointElsewhere('atlas', 9191);
    await waitFor(async () => expect(await port()).toHaveValue('9191'), SLOW);
  });

  it('a digit typed and taken back while another device changes the port: Enter shows the new one and sends nothing', { timeout: 60000 }, async () => {
    await open();
    const box = await port();
    const was = (box as HTMLInputElement).value;
    await userEvent.click(box);
    await userEvent.type(box, '7');
    await pointElsewhere('atlas', 9191);
    expect(await port()).toHaveValue(`${was}7`);
    await userEvent.type(await port(), '{Backspace}');
    expect(await port()).toHaveValue(was);
    await userEvent.type(await port(), '{Enter}');
    await waitFor(async () => expect(await port()).toHaveValue('9191'), SLOW);
    const r = await api(routes.domain as never, { params: { domain: 'ada.dev' } } as never) as unknown as { point?: { port?: number }; data?: { point?: { port?: number } } };
    expect((r.data ?? r).point?.port).toBe(9191);
  });

  it('the changed port saved: no question',{ timeout: 60000 }, async () => {
    const { toDns, tab } = await open();
    await typePort('8080');
    const save = () => screen.getAllByRole('button', { name: strings['point.goAgain'] })[0]!;
    await waitFor(() => expect(isOff(save())).toBe(false), SLOW);
    await userEvent.click(save());
    await waitFor(() => expect(isOff(save())).toBe(true), SLOW);
    await toDns();
    await waitFor(() => expect(tab()).toBe('dns'), SLOW);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});
