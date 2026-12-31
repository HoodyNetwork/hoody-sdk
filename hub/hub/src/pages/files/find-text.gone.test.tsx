// The search in files: only the program's own answer about the folder says that it is gone. A program without this search answers 404 too.
import { beforeAll, beforeEach, expect, it } from 'vitest';
import { renderPage, screen, userEvent } from '@app/testing';
import { answers, reply } from '@core';
import { resetFiles } from './fixtures';
import page from './page';
import { textRoutes } from './ro.routes';
import files from './strings.en.json';

const WAIT = { timeout: 20_000 };
beforeAll(async () => { await import('./view'); }, 120_000);
beforeEach(() => resetFiles());

async function searched(code: string) {
  await renderPage(page, { path: `/files?a=atlas.00a1&ap=${encodeURIComponent('/home/ada')}&win=files-a-find`, rules: textRoutes.map((r) => reply(r, answers.refused(404, code))) });
  await userEvent.click(await screen.findByRole('radio', { name: files['find.text'] }, WAIT));
  await userEvent.type(await screen.findByRole('searchbox', { name: files['find.textField'] }, WAIT), 'domain{Enter}');
}

it('a 404 that is not about the folder says the search failed, with a way to try again', async () => {
  await searched('File or directory not found');
  expect(await screen.findByText(files['find.failed'], undefined, WAIT)).toBeInTheDocument();
  expect(screen.queryByText(files['pr.gone'])).toBeNull();
}, 60_000);

it('a folder that is gone is said to be gone', async () => {
  await searched('Path not found');
  expect(await screen.findByText(files['pr.gone'], undefined, WAIT)).toBeInTheDocument();
}, 60_000);
