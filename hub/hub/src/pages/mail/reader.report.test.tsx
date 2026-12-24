// Report abuse: a refused report keeps the dialog open with the kind and note the person chose and typed; a report
// that went closes it.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { MB_MAIN } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };

/** The pane's own header: the nearest one outside the conversation (each email has its own inside it). */
async function readerHeader(): Promise<HTMLElement> {
  const list = await screen.findByRole('list', { name: strings['reader.thread'] }, WAIT);
  let head: Element | undefined;
  for (let p = list.parentElement; p && !head; p = p.parentElement) head = [...p.querySelectorAll('header')].find((h) => !list.contains(h));
  return head as HTMLElement;
}

async function openReport(): Promise<HTMLElement> {
  await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
  await userEvent.click(within(await readerHeader()).getAllByRole('button', { name: /more|actions|⋯/i })[0]!);
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(strings['report.title']) }, WAIT));
  return (await screen.findByText(strings['report.body'], undefined, WAIT)).closest('[role="alertdialog"], [role="dialog"]') as HTMLElement;
}

describe('report abuse', () => {
  it('refused: the dialog stays open with the typed note', async () => {
    await renderPage(page, { path: `/mail?sel=${MB_MAIN}%2Ft0001`, rules: [reply(routes.report, () => answers.refused(400, 'VALIDATION_ERROR'))] });
    const d = await openReport();
    await userEvent.type(within(d).getByRole('textbox', { name: strings['report.note'] }), 'It asks for my password');
    await userEvent.click(within(d).getByRole('button', { name: strings['report.send'] }));
    await waitFor(() => expect(within(d).getByRole('button', { name: strings['report.send'] }).getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    expect(screen.getByText(strings['report.body'])).toBeInTheDocument();
    expect(within(d).getByRole('textbox', { name: strings['report.note'] })).toHaveValue('It asks for my password');
    cleanup();
  });

  it('sent: the dialog closes', async () => {
    await renderPage(page, { path: `/mail?sel=${MB_MAIN}%2Ft0001`, rules: [reply(routes.report, () => answers.ok({}))] });
    const d = await openReport();
    await userEvent.click(within(d).getByRole('button', { name: strings['report.send'] }));
    await waitFor(() => expect(screen.queryByText(strings['report.body'])).toBeNull(), WAIT);
    cleanup();
  });
});
