// A new person's first computer has the status `claiming` for a while, a copy `copying`: Files says it is starting, as every other
// page does, never that it can't tell whether the computer is running.
import { expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import { containersRoute, fixtureWorld, reply } from '@core';
import page from './page';
import strings from './strings.en.json';

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
it.each(['claiming', 'copying'])('a computer whose status is %s reads as starting', async (status) => {
  const row = { ...atlas, status, created_at: new Date().toISOString() };
  await renderPage(page, { rules: [reply(containersRoute, { status: 200, body: { data: { computers: [row], pagination: { totalPages: 1 } } } })] });
  expect(await screen.findByText(strings['st.starting'].replace('{{name}}', 'atlas'), undefined, { timeout: 8000 })).toBeInTheDocument();
  expect(screen.queryByText(strings['st.attention'].replace('{{name}}', 'atlas'))).toBeNull();
});
