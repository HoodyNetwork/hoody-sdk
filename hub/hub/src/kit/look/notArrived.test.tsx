// A file that is loaded later and does not arrive never takes the place down that asked for it: the details of an error stand in
// the place itself. (A picture is an image file: the browser leaves it out by itself.)
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { errorInfo } from '@core';
import { expect, it, vi } from 'vitest';
import { ErrorDetails } from '../states/ErrorDetails';
import words from '../states/strings.en.json';

vi.mock('../overlays/Dialog', () => { throw new Error('Failed to fetch dynamically imported module'); });

it('the details of an error', async () => {
  render(<><ErrorDetails mode="button" error={errorInfo(new Error('x'))} /><p>The rest of the page</p></>);
  await userEvent.click(screen.getByRole('button', { name: words['err.details'] }));
  expect(await screen.findByRole('button', { name: words['err.copy'] })).toBeVisible();
  expect(screen.getByText('The rest of the page')).toBeVisible();
});
